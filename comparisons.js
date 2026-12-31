(() => {
  const root = document.querySelector('#comparisons');
  const find = selector => root.querySelector(selector);
  const samples = [
    [5,'Video','Video upscaling','Super-resolution-10','640 × 360 → 1920 × 1080 • 194.08 s','Look at the edges of the headset as it moves. Compare the original clip with the 3× output.'],

    [6,'Video','4K video export','FFmpeg · Non-AI','3840 × 2160 • 123.59 s','Inspect the shoreline and trees after a full-resolution VP9 export. Web previews use 540p or 720p.'],
    [2,'Game art','Background removal','BiRefNet Lite','3840 × 2160 • 39.64 s','Follow the ridge against the checkerboard. The transparent sky lets you add a new backdrop behind the terrain.'],
    [0,'Game art','Normal map','PBR Author','600 × 600 • RGB → Normal','Use the normal map to light a flat emblem in a game engine. Look for the raised edges around the lettering.'],
    [1,'Game art','Sprite edges','Alpha Bleed Fixer','600 × 600 • Edge crop','Colour extends under transparent pixels to help prevent dark seams when scaling a sprite. Both views reveal hidden RGB. Every alpha value stayed the same.'],
    [3,'Textures','Rock detail','Forge Detail 4×','128 × 128 crop → 512 × 512 • 11.44 s','Check the fine grain in the stone. Preview the result at the distance a player would see it.'],
    [4,'Textures','Stylised surfaces','Forge Smooth 4×','128 × 128 crop → 512 × 512 • 6.29 s','Compare this with Rock detail. The same crop becomes broader shapes with cleaner outlines.'],
    [8,'Textures','Texture patches','Forge Detail 2×','128 × 128 crop → 256 × 256 • 7.69 s','Look at the dark ridges beside the pale stone to judge how much grain the smaller upscale keeps.'],
    [7,'Images','Large backgrounds','AnimeVideo v3 2×','4K → 8K • 351.24 s','Compare matching crops from the full photo and the 8K result. See how the illustration model changes the treeline.'],
    [9,'Images','Extreme enlargement','Forge Detail 8×','32 × 32 crop → 256 × 256 • 24.81 s','With just 32 pixels per side, the model generates new surface detail. Check it against your art direction.'],
    [10,'Images','Noise removal','SwinIR','128 × 128 crop • 10.37 s','Notice how denoising softens fine rock grain too. Check this trade-off before processing a whole texture set.']
  ];
  const select = find('select'), play = find('.cx-play'), slider = find('input');
  const media = find('.cx-media'), view = find('.cx-view');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const autoAllowed = () => !motion.matches && !navigator.connection?.saveData;
  let current = 0, video = null, revision = 0, visible = false;
  let enabled = autoAllowed(), sweeping = enabled;
  let animations = [];
  const bar = find('.cx-bar');
  const sweep = find('.cx-sweep');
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
  function position(percent) {
    view.style.setProperty('--split', percent.toFixed(2) + '%');
    slider.value = Math.round(percent);
  }
  function haltSweep() {
    if (!animations.length) return;
    const x = bar.getBoundingClientRect().left - view.getBoundingClientRect().left + view.clientWidth / 2;
    const width = view.clientWidth;
    animations.forEach(animation => animation.cancel());
    animations = [];
    if (width) position(100 * x / width);
  }
  function updateSweep() {
    haltSweep();
    sweep.textContent = sweeping ? 'Pause slider' : 'Auto slide';
    sweep.setAttribute('aria-pressed', String(sweeping));
    if (!sweeping || !visible || document.hidden || !media.children.length) return;

    // Browser timelines move the masks and handle together, without updating
    // layout or form values on every animation frame.
    const options = {duration:4200, iterations:Infinity, direction:'alternate', easing:'ease-in-out'};
    const animate = (element, keyframes) => {
      const animation = element.animate(keyframes, options);
      const target = Math.max(0,Math.min(1,(slider.value-11)/78));
      animation.currentTime = Math.acos(1 - 2 * target) / Math.PI * options.duration;
      animations.push(animation);
    };
    animate(bar, { transform:['translateX(-39%)','translateX(39%)'] });
    if (!video) animate(media.firstElementChild, { clipPath:['inset(0 89% 0 0)','inset(0 11% 0 0)'] });
    animate(media.lastElementChild, { clipPath:['inset(0 0 0 11%)','inset(0 0 0 89%)'] });
  }
  function stopVideo() {
    revision++;
    video?.pause();
    play.textContent = 'Play video';
    play.setAttribute('aria-pressed','false');
  }
  async function updateVideo() {
    if (!enabled || !visible || document.hidden || !video) return stopVideo();
    const token = ++revision;
    play.textContent = 'Pause video';
    play.setAttribute('aria-pressed','true');
    try {
      await video.play();
    } catch {
      if (token !== revision) return;
      enabled = false;
      stopVideo();
    }
  }
  function refresh() {
    updateSweep();
    updateVideo();
  }
  function show(i) {
    haltSweep();
    stopVideo();
    current = (i + samples.length) % samples.length;
    const [id, group, name, model, data, note] = samples[current];
    const movie = group === 'Video';
    select.selectedIndex = current;
    groups.forEach((button,key) => button.setAttribute('aria-pressed',String(key === group)));
    find('h3').textContent = model;
    find('.cx-note').textContent = note;
    find('.cx-data').textContent = data + (data.endsWith(' s') ? ' CPU' : '');
    play.hidden = !movie;
    position(50);
    const base = '/media/comparisons/' + (id === 5 ? 'headset' : 'pair' + id);
    media.dataset.sample = id;
    video = null;
    const panels = ['Before','After'].map((label, side) => {
      const img = new Image();
      img.decoding = 'async';
      img.alt = label + ' · ' + name;
      img.src = base + '-' + side + '.webp';
      return img;
    });
    media.replaceChildren(...panels);
    if (movie) mountMovie(base, name, panels);
    refresh();
  }
  // One encoded frame contains both views, so buffering and looping cannot
  // put one side ahead of the other. Keep the poster until a frame is ready.
  function mountMovie(base, name, posters) {
    const movie = document.createElement('video');
    video = movie;
    movie.muted = movie.loop = movie.playsInline = true;
    movie.preload = 'none';
    movie.setAttribute('aria-label', name + ' before and after');
    const width = matchMedia('(max-width: 720px)').matches ? 960 : 1280;
    const original = document.createElement('canvas');
    original.width = Math.min(width, Math.round(view.clientWidth * devicePixelRatio));
    original.height = Math.round(original.width * 9 / 16);
    original.setAttribute('aria-label', 'Original frame');
    const context = original.getContext('2d', {alpha:false});
    const result = document.createElement('div');
    result.className = 'cx-output';
    result.append(movie, posters[1]);
    media.replaceChildren(posters[0], result);
    function draw() {
      if (video !== movie || movie.readyState < 2) return;
      context.drawImage(movie, 0, 0, width, width * 9 / 16, 0, 0, original.width, original.height);
      if (!original.isConnected) {
        posters[0].replaceWith(original);
        posters[1].remove();
      }
    }
    if (movie.requestVideoFrameCallback) {
      movie.requestVideoFrameCallback(function next() {
        if (video !== movie) return;
        draw();
        movie.requestVideoFrameCallback(next);
      });
    } else {
      movie.onplaying = () => {
        const tick = () => {
          if (video !== movie || movie.paused) return;
          draw();
          requestAnimationFrame(tick);
        };
        tick();
      };
    }
    movie.src = base + '-' + width + '.mp4';
  }
  function manual() {
    sweeping = false;
    updateSweep();
  }
  slider.onpointerdown = manual;
  slider.onkeydown = manual;
  slider.oninput = () => {
    const value = Number(slider.value);
    manual();
    position(value);
  };
  select.onchange = () => show(select.selectedIndex);
  find('.cx-nav button:first-child').onclick = () => show(current-1);
  find('.cx-nav button:last-child').onclick = () => show(current+1);
  play.onclick = () => { enabled = !enabled; updateVideo(); };
  sweep.onclick = () => { sweeping = !sweeping; updateSweep(); };
  motion.addEventListener('change', () => { enabled = sweeping = autoAllowed(); refresh(); });
  document.addEventListener('visibilitychange', refresh);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= 0.25;
    if (visible && !media.children.length) show(current);
    else refresh();
  }, {threshold:0.25}).observe(view);
})();
