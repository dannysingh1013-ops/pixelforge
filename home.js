const resolution = document.querySelector('#resolution');
function showDimensions() {
  const w = resolution.valueAsNumber;
  const size = scale => (w * scale) + ' × ' + (w * scale * 9 / 16);
  document.querySelector('#dimensions').textContent =
    size(1) + ' px  →  2× ' + size(2) + ' px  ·  4× ' + size(4) + ' px';
}
if (resolution) {
  resolution.addEventListener('input', showDimensions);
  showDimensions();
}

// Aiarty reference diagrams. The lightweight player does not run expressions.
if (window.lottie) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.product').forEach(card => {
    const i = Array.from(card.parentElement.children).indexOf(card);
    const holder = document.createElement('div');
    holder.className = 'pf-diagram';
    holder.setAttribute('aria-hidden', 'true');
    card.append(holder);
    const labels = [
      [['Restore Details',50,62],['4K',71,70],['Super Resolution',23,77],['Frame Interpolation',73,82],['720p',20,88],['Noise Removal',50,94]],
      [['Denoise',9,71],['Deblur',28,72],['Upscale',47,70],['More Detail',72,70],['Super Resolution',73,89]],
      [['Refine Edge',21,94],['E-commerce',11,79],['Creation',20,65],['Semi-transparency',50,62],['Photography',80,65],['Alpha Matting',50,79],['Effects',74,84],['Design',90,79],['Brushes',79,94]]
    ];
    const custom = {
      'image-optimizer':['Lossless PNG','WebP','Batch Export','Preserve Alpha','JPEG','Quality Check'],
      studio:['PBR Maps','Sprites','Palette','Channels','Textures','Studio','Alpha','GPU','Validate'],
      artshrink:['Budget','Quality','Scale','Duplicates','Texture Memory']
    }[card.dataset.tool];
    for (const [index,[label,x,y]] of labels[i].entries()) {
      const text = custom?.[index] || label;
      const tag = document.createElement('span');
      tag.className = 'pf-key';
      tag.setAttribute('aria-hidden','true');
      tag.textContent = text;
      tag.style.left = x + '%';
      tag.style.top = y + '%';
      card.append(tag);
    }
    const animation = lottie.loadAnimation({
      container:holder, renderer:'svg', loop:true, autoplay:false,
      rendererSettings:{preserveAspectRatio:'none'},
      path:'/media/diagrams/' + ['vde','chaofen','koutu'][i] + '.json'
    });
    animation.setSubframe(false);
    let visible = false;
    function sync() {
      if (reduce.matches) animation.goToAndStop(60,true);
      else if (visible && !document.hidden) animation.play();
      else animation.pause();
    }
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    animation.addEventListener('DOMLoaded', sync);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(card);
  });
}
