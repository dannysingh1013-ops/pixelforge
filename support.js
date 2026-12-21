// ============ FAQ ACCORDION ============
document.querySelectorAll('.faq-item').forEach(item=>{
  const q=item.querySelector('.faq-q');
  const answer=item.querySelector('.faq-a');
  q.addEventListener('click',()=>{
    const open=item.classList.contains('open');
    document.querySelectorAll('.faq-item').forEach(i=>{
      i.classList.remove('open');
      i.querySelector('.faq-q').setAttribute('aria-expanded','false');
      i.querySelector('.faq-a').hidden=true;
    });
    if(!open){
      item.classList.add('open');
      q.setAttribute('aria-expanded','true');
      answer.hidden=false;
    }
  });
});
/* Contact form — delivered via Web3Forms (free form backend; browser-only API).
   Get your free access key at https://web3forms.com (enter your email, you'll
   receive a UUID) and paste it as ACCESS_KEY below. Until then the form falls
   back to a mailto compose so it always works. */
(function(){
  var form=document.getElementById('contact-form');
  if(!form) return;
  var note=document.getElementById('cf-note');
  var btn=form.querySelector('button[type="submit"]');
  var ACCESS_KEY='REPLACE_WITH_YOUR_WEB3FORMS_UUID_KEY';
  var UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var name=document.getElementById('cf-name').value.trim();
    var email=document.getElementById('cf-email').value.trim();
    var msg=document.getElementById('cf-msg').value.trim();
    var bot=form.querySelector('[name="botcheck"]');
    if(bot && bot.value){return;} /* honeypot — silently drop bots */
    if(!name){mark('cf-name');return;}
    if(!email||!/.+@.+\..+/.test(email)){mark('cf-email');return;}
    if(!msg){mark('cf-msg');return;}
    /* If no real Web3Forms key is configured yet, fall back to mailto so the form still works */
    if(!UUID_RE.test(ACCESS_KEY)){
      var subject=encodeURIComponent('[PixelForge] Message from '+name);
      var body=encodeURIComponent('Name: '+name+'\nEmail: '+email+'\n\n'+msg);
      var a=document.createElement('a');
      a.href='mailto:danielsinghnegi@gmail.com?subject='+subject+'&body='+body;
      document.body.appendChild(a);a.click();a.remove();
      note.textContent='✓ Opening your email app — hit send there and we\'ll reply within a day.';
      note.classList.add('ok');
      return;
    }
    btn.disabled=true;btn.textContent='Sending…';
    note.classList.remove('ok');
    fetch('https://api.web3forms.com/submit',{
      method:'POST',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({
        access_key:ACCESS_KEY,
        subject:'[PixelForge] New message from '+name,
        name:name,
        email:email,
        message:msg
      })
    }).then(function(r){return r.json();}).then(function(data){
      if(data && data.success){
        note.textContent='✓ Message sent! We\'ll get back to you within a day.';
        note.classList.add('ok');
        form.reset();
      }else{
        note.textContent='⚠ Couldn\'t send ('+(data&&data.message?data.message:'unknown error')+'). Please email danielsinghnegi@gmail.com directly.';
      }
    }).catch(function(){
      note.textContent='⚠ Network error — please try again, or email danielsinghnegi@gmail.com.';
    }).finally(function(){btn.disabled=false;btn.textContent='Send message →';});
  });
  function mark(id){var el=document.getElementById(id);el.classList.add('invalid');el.addEventListener('input',function(){el.classList.remove('invalid');},{once:true});}
})();
