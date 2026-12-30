import {currency} from './currency.js';

const box=document.querySelector('#press-account');
const note=box.querySelector('[role=status]');
const pro=document.querySelector('#web-pro .sb-card--pro .sb-card__cta');
const check=box.querySelector('[data-refresh]');
const cancel=box.querySelector('[data-cancel]');
const pay=box.querySelector('[data-pay]');
let account={};
let pending=false;

async function request(action,period) {
  const response=await fetch('/api/pixelpress',action?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,period})
  }:{cache:'no-store'});
  const data=await response.json();
  if(!response.ok) throw Error(data.message || 'Refresh your billing status.');
  return data;
}

function render(data) {
  account=data;
  box.querySelector('[data-receipt]').hidden=!data.active;
  if(data.signedIn && sessionStorage.getItem('press-period')){
    const saved=sessionStorage.getItem('press-period');
    sessionStorage.removeItem('press-period');
    if(['annual','monthly'].includes(saved)) document.querySelector('[data-billing="'+saved+'"]')?.click();
  }
  box.hidden=false;
  const state=data.active ? 'Pro · '+data.used+' of 5,000 images used this month'
    : data.status ? 'Subscription status: '+data.status : 'PixelPress Pro · INR billing';
  note.textContent=(data.mode==='test'?'Test mode · ':'')+state+
    (data.cancelling?' · Cancellation requested.':'')+
    (data.ends?' · Current period ends '+new Date(data.ends*1000).toLocaleDateString():'');
  pro.href='#press-account';
  pro.textContent=data.status?'Manage subscription':'Review Pro billing';
  check.hidden=!data.signedIn;
  cancel.hidden=!data.status || data.cancelling || data.status==='completed';
  pay.hidden=!!data.status && !data.checkout;
  pay.textContent=!data.signedIn?'Sign in with Google':data.checkout?'Open '+data.period+' Razorpay checkout':'Prepare checkout';
  document.querySelector('#upload-limits').textContent='PNG, JPG or WebP · Up to '+(data.active?50:5)+' MB each';
  document.dispatchEvent(new Event('press-account'));
}

async function update(action,period) {
  if(pending) return;
  pending=true;
  box.querySelectorAll('button').forEach(b=>b.disabled=true);
  try {
    const data=await request(action,period);
    if(!data.enabled){if(!box.hidden) throw Error('Billing is unavailable.');return;}
    render(data);
    if(action==='subscribe' && data.checkout) note.textContent='Checkout ready. Review your billing period, then open Razorpay below.';
  } catch(error) {
    if(!box.hidden) note.textContent=error.message;
    else if(error.message && !error.message.includes('JSON')) {
      box.hidden=false;
      note.textContent='Account status unavailable. Refresh or contact support.';
      pay.hidden=cancel.hidden=true;
    }
  } finally {
    pending=false;
    box.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
}

pay.onclick=()=>{
  if(!account.signedIn){
    sessionStorage.setItem('press-period',document.querySelector('#web-pro [data-billing-state]').dataset.billingState);
    return location.assign('/login?from=pixelpress');
  }
  if(account.checkout){
    const popup=window.open('/pixelpress-success?checkout=1','_blank');
    if(!popup){note.textContent='Allow pop-ups for PixelPress, then try again.';return;}
    popup.opener=null;
    note.textContent='Complete checkout in the new tab. Your plan will update automatically.';
    return;
  }
  if(currency!=='INR'){note.textContent='Select INR above to subscribe. Other currencies are previews.';return;}
  const period=document.querySelector('#web-pro [data-billing-state]').dataset.billingState;
  const price=period==='annual'?'₹2,499 per year for up to 5 years':'₹299 per month for up to 60 months';
  if(confirm('PixelPress Pro · '+price+'. Renews automatically unless cancelled. Continue to '+account.mode+' checkout?'))
    update('subscribe',period);
};
check.onclick=()=>update();
cancel.onclick=()=>{
  if(confirm(account.active?'Stop renewals at the end of the current billing period?':'Cancel this pending subscription?')) update('cancel');
};
export const accountReady=update();
export const proAccount=()=>account.active?account:null;
export async function countExport() {
  const data=await request('consume');
  if(!data.active) throw Error('Please refresh your subscription.');
  render(data);
}

// Re-fetch access from the server even when another tab signals success.
if('BroadcastChannel' in window){
  const channel=new BroadcastChannel('press-billing');
  channel.onmessage=()=>update();
}
window.addEventListener('focus',()=>{if(account.status && !account.active) update();});
