(() => {
  const presets = [...document.querySelectorAll('.pg-preset-btn')];
  const cards = [...document.querySelectorAll('.choose-palette')];
  function reflect(selected) {
    presets.forEach((button,i) => {
      const active = selected === button;
      button.setAttribute('aria-pressed', String(active));
      cards[i].closest('.profile-card').classList.toggle('chosen', active);
    });
  }
  reflect(presets[0]);
  presets.forEach(button => button.addEventListener('click', () => reflect(button)));
  cards.forEach(button => button.addEventListener('click', () => {
    const preset = presets.find(p => p.dataset.preset === button.dataset.choice);
    preset.click();
    preset.focus({preventScroll:true});
    document.querySelector('.playground-wrap').scrollIntoView({
      block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  }));

  // Decorative pixel landscapes, independent of the image processing pipeline.
  document.querySelectorAll('.palette-art').forEach((canvas,i) => {
    const ctx = canvas.getContext('2d');
    const hue = [167,211,263,322][i];
    const color = (s,l) => 'hsl(' + hue + ' ' + s + '% ' + l + '%)';
    const step = [2,4,5,8][i];
    for(let y=0;y<100;y+=step){
      ctx.fillStyle=color(64,14+y*0.6);
      ctx.fillRect(0,y,240,step);
    }
    ctx.fillStyle=color(95,87);
    for(let j=0;j<32;j++)ctx.fillRect((j*47)%240,(j*13)%40,1.5,1.5);
    for(let y=-16;y<=16;y+=2){
      const w=Math.round(Math.sqrt(256-y*y));
      ctx.fillRect(164-w,36+y,2*w,2);
    }
    for(let layer=0;layer<3;layer++){
      for(let x=0;x<240;x+=step){
        const ridge=49+layer*19+Math.sin(x/25+layer)*12+Math.cos(x/11-layer)*7+Math.sin(x/4)*2;
        ctx.fillStyle=color(50,32-layer*11);
        ctx.fillRect(x,Math.floor(ridge/step)*step,step,100);
      }
    }
  });
  const reveal = new IntersectionObserver(entries => {
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('pg-enter');
      reveal.unobserve(entry.target);
    }
  });
  document.querySelectorAll('.profile-card,.playground-wrap,.cx-card').forEach(el=>reveal.observe(el));
})();
