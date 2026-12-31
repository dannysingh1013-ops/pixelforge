(() => {
  const root = document.querySelector('#comparisons');
  const find = selector => root.querySelector(selector);
  const samples = [
    [2,'Game art','Background removal','BiRefNet Lite','3840 × 2160 • 39.64 s','Follow the ridge against the checkerboard. The transparent sky lets you add a new backdrop behind the terrain.'],
    [0,'Game art','Normal map','PBR Author','600 × 600 • RGB → Normal','Use the normal map to light a flat emblem in a game engine. Look for the raised edges around the lettering.'],
    [1,'Game art','Sprite edges','Alpha Bleed Fixer','600 × 600 • Edge crop','Colour extends under transparent pixels to help prevent dark seams when scaling a sprite. Both views reveal hidden RGB. Every alpha value stayed the same.'],
    [5,'Video','Video upscaling','Super-resolution-10','320 × 180 crop → 960 × 540 • 12.24 s','Watch the ripples as the water moves. Compare the edges in the source clip with the 3× upscale.'],
    [6,'Video','4K video export','FFmpeg · Non-AI','3840 × 2160 • 123.59 s','Inspect the shoreline and trees after a full-resolution VP9 export. Both previews play at 720p.'],
    [3,'Textures','Rock detail','Forge Detail 4×','128 × 128 crop → 512 × 512 • 11.44 s','Check the fine grain in the stone. Preview the result at the distance a player would see it.'],
    [4,'Textures','Stylised surfaces','Forge Smooth 4×','128 × 128 crop → 512 × 512 • 6.29 s','Compare this with Rock detail. The same crop becomes broader shapes with cleaner outlines.'],
    [8,'Textures','Texture patches','Forge Detail 2×','128 × 128 crop → 256 × 256 • 7.69 s','Look at the dark ridges beside the pale stone to judge how much grain the smaller upscale keeps.'],
    [7,'Images','Large backgrounds','AnimeVideo v3 2×','4K → 8K • 351.24 s','Compare matching crops from the full photo and the 8K result. See how the illustration model changes the treeline.'],
    [9,'Images','Extreme enlargement','Forge Detail 8×','32 × 32 crop → 256 × 256 • 24.81 s','With just 32 pixels per side, the model generates new surface detail. Check it against your art direction.'],
    [10,'Images','Noise removal','SwinIR','128 × 128 crop • 10.37 s','Notice how denoising softens fine rock grain too. Check this trade-off before processing a whole texture set.']
  ];
  const select = find('select'), play = find('.cx-play'), slider = find('input');
  const media = find('.cx-media'), view = find('.cx-view');
  let current = 0, clips = [], revision = 0;
  const groups = new Map();
  samples.forEach(([,group,name], i) => {
    if (!groups.has(group)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = group;
      button.onclick = () => show(i);
      find('.cx-groups').append(button);
      groups.set(group, button);
    }
    select.add(new Option(name, i));
  });
  function stop() {
    revision++;
    clips.forEach(v => v.pause());
    play.textContent = '▶ Play comparison';
    play.setAttribute('aria-pressed','false');
  }
  function split() {
    view.style.setProperty('--split', slider.value + '%');
    slider.setAttribute('aria-valuetext', slider.value + '% before, ' + (100-slider.value) + '% after');
  }
  function show(i) {
    stop();
    current = (i + samples.length) % samples.length;
    const [id, group, name, model, data, note] = samples[current];
    const movie = group === 'Video';
    select.selectedIndex = current;
    groups.forEach((button,key) => button.setAttribute('aria-pressed',String(key === group)));
    find('h3').textContent = model;
    find('.cx-note').textContent = note;
    find('.cx-data').textContent = data + (data.endsWith(' s') ? ' CPU' : '');
    play.hidden = !movie;
    slider.value = 50;
    split();
    const elements = [0,1].map(side => {
      const url = '/media/comparisons/pair' + id + '-' + side;
      const el = document.createElement(movie ? 'video' : 'img');
      const description = name + (side ? ' after processing' : ' before processing');
      if (movie) {
        el.setAttribute('aria-label',description);
        el.muted = el.loop = el.playsInline = true;
        el.preload = 'none';
        el.poster = url + '.webp';
        el.src = url + '.mp4';
      } else {
        el.decoding = 'async';
        el.alt = description;
        el.src = url + '.webp';
      }
      return el;
    });
    clips = movie ? elements : [];
    media.dataset.sample = id;
    media.replaceChildren(...elements);
    if (movie) {
      elements[0].ontimeupdate = () => {
        const [source, output] = elements;
        if (!source.paused && !output.paused && !output.seeking && Math.abs(source.currentTime - output.currentTime) > 0.12) {
          output.currentTime = source.currentTime;
        }
      };
    }
  }
  slider.oninput = split;
  select.onchange = () => show(select.selectedIndex);
  find('.cx-nav button:first-child').onclick = () => show(current-1);
  find('.cx-nav button:last-child').onclick = () => show(current+1);
  play.onclick = async () => {
    if (play.getAttribute('aria-pressed') === 'true') return stop();
    const token = ++revision;
    play.textContent = 'Ⅱ Pause comparison';
    play.setAttribute('aria-pressed','true');
    try {
      await Promise.all(clips.map(v => v.play()));
      if (token === revision) clips[1].currentTime = clips[0].currentTime;
    } catch {
      if (token !== revision) return;
      stop();
      play.textContent = 'Retry playback';
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop();
    else if (!media.children.length) show(current);
  }, {rootMargin:'100px'}).observe(root);
})();
