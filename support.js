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
(function(){
  var form=document.getElementById('contact-form');
  if(!form) return;
  var note=document.getElementById('cf-note');
  var btn=form.querySelector('button[type="submit"]');
  let direct=false;
  const fallback=note.textContent;
  fetch('/api/contact').then(r=>r.ok?r.json():null).then(config=>{
    if (!config?.enabled) return;
    direct=true;
    btn.textContent='Send message';
    note.textContent='Resend will deliver your name, email and message to support.';
  }).catch(()=>{});
  form.addEventListener('submit',async function(e){
    e.preventDefault();
    var name=document.getElementById('cf-name').value.trim();
    var email=document.getElementById('cf-email').value.trim();
    var msg=document.getElementById('cf-msg').value.trim();
    var bot=form.querySelector('[name="botcheck"]');
    if(bot && bot.value){return;} /* honeypot — silently drop bots */
    if(!name){mark('cf-name');return;}
    if(!email || !form.elements.email.validity.valid || !/.+@.+\..+/.test(email)){mark('cf-email');return;}
    if(!msg){mark('cf-msg');return;}
    if(!direct){
      var subject=encodeURIComponent('[PixelForge] Message from '+name);
      var body=encodeURIComponent('Name: '+name+'\nEmail: '+email+'\n\n'+msg);
      var a=document.createElement('a');
      a.href='mailto:danielsinghnegi@gmail.com?subject='+subject+'&body='+body;
      document.body.appendChild(a);a.click();a.remove();
      note.textContent='✓ Opening your email app — hit send there and we\'ll reply within a day.';
      note.classList.add('ok');
      return;
    }
    btn.disabled=true;
    note.classList.remove('ok');
    note.textContent='Sending…';
    try {
      const r=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,email,message:msg,botcheck:bot?.value})});
      const data=await r.json();
      note.textContent=data.message;
      if(r.ok){ form.reset(); note.classList.add('ok'); }
    } catch {
      note.textContent='Delivery could not be confirmed. Please email support directly.';
    } finally { btn.disabled=false; }
  });
  function mark(id){
    const el=document.getElementById(id);
    el.classList.add('invalid');
    el.setAttribute('aria-invalid','true');
    note.classList.remove('ok');
    note.textContent={'cf-name':'Enter your name.', 'cf-email':'Enter a valid email address.', 'cf-msg':'Enter your message.'}[id];
    el.focus();
    el.addEventListener('input',()=>{
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
      note.textContent=direct?'Resend delivers your message to support.':fallback;
    },{once:true});
  }

})();

function openSupportTopic() {
  const topic = document.getElementById(location.hash.slice(1));
  if (!topic?.matches('.faq-item')) return;
  if (!topic.classList.contains('open')) topic.querySelector('button').click();
  topic.scrollIntoView({block:'center'});
}
window.addEventListener('hashchange', openSupportTopic);
openSupportTopic();
