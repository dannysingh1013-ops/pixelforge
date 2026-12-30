const el=selector=>document.querySelector(selector);
const retry=el('button');
const checkout=new URLSearchParams(location.search).has('checkout');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function show(title,message,label,run){
  el('h1').textContent=title;
  el('p').textContent=message;
  retry.hidden=!label;
  retry.textContent=label||'';
  retry.onclick=run||null;
}
async function read(receipt=false){
  const response=await fetch('/api/pixelpress',receipt?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'receipt'})
  }:{cache:'no-store'});
  const data=await response.json();
  if(response.status===401 || data.signedIn===false) return {signedIn:false};
  if(!response.ok || !data.enabled) throw Error();
  return data;
}
function receipt(data){
  history.replaceState(null,'','/pixelpress-success');
  el('#icon').textContent='✓';
  el('#icon').className='ok';
  const test=data.mode==='test';
  show(test?'Test payment successful':'Payment successful',
    'PixelPress Pro is active. '+(test?'No real charge was made. ':'')+'Your plan includes 5,000 images per month.');
  for(const [key,value] of Object.entries({
    Plan:data.period==='monthly'?'Pro monthly':'Pro yearly',
    Amount:'₹'+(data.amount/100).toLocaleString('en-IN'),
    'Transaction ID':data.payment,Subscription:data.subscription,
    'Current period ends':new Date(data.ends*1000).toLocaleDateString('en-IN')
  })){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=key;dd.textContent=value;el('dl').append(dt,dd);
  }
  if('BroadcastChannel' in window){
    const channel=new BroadcastChannel('press-billing');
    channel.postMessage('verified');channel.close();
  }
}
async function check(open=false,wait=false){
  show('Checking payment','Verifying your subscription with Razorpay…');
  try{
    for(let i=0;i<(wait?16:1);i++){
      if(i) await sleep(3000);
      const data=await read();
      if(!data.signedIn) return show('Sign in required','Use the Google account you checked out with.','Sign in',()=>location.assign('/login?from=pixelpress'));
      if(data.active){
        const result=await read(true);
        if(result.payment && result.active && result.subscription===data.subscription) return receipt(result);
        wait=true;
      }else if(!data.status){
        return show('No active subscription','Return to pricing to choose a plan.','View plans',()=>location.assign('/compress#web-pro'));
      }else if(!wait && data.checkout){
        if(open) return await launch(data);
        return show('Payment incomplete','Your subscription has not been activated.','Retry checkout',()=>check(true));
      }
      show('Verifying payment','Waiting for Razorpay to confirm your payment. Please don’t pay again.');
    }
    show('Confirmation pending','Check again before making another payment.','Check payment',()=>check(false,true));
  }catch{
    show('Unable to verify payment','Check your connection and try again before making another payment.','Check payment',()=>check());
  }
}
async function launch(data){
  if(!window.Razorpay) await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
  let finished=false,failed=false;
  const gateway=new window.Razorpay({
    key:data.key,subscription_id:data.subscription,name:'PixelPress',
    description:data.period==='monthly'?'Pro · ₹299 monthly':'Pro · ₹2,499 yearly',
    retry:{enabled:false},
    // Callback starts verification only. No client-supplied ID grants access.
    handler(){finished=true;check(false,true);},
    modal:{ondismiss(){
      if(!finished) show(failed?'Payment failed':'Checkout closed','Check the payment status before retrying.','Check and retry',()=>check(true));
    }}
  });
  gateway.on('payment.failed',()=>{
    if(finished) return;
    failed=true;
    show('Payment failed','Check your payment method and try again.','Check and retry',()=>check(true));
  });
  show('Razorpay checkout',data.mode==='test'?'Test mode · No real charge':'Complete payment securely with Razorpay.');
  gateway.open();
}
check(checkout);
