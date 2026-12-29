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

// Give scrolling priority over the secondary card animations.
let pageScrolling = false;
let heroInFocus = !!document.querySelector('.pf-loom');
let scrollIdleTimer;
const scrollSubscribers = new Set();
function updateScrollState(scrolling) {
  if (pageScrolling === scrolling) return;
  pageScrolling = scrolling;
  scrollSubscribers.forEach(sync => sync());
}
function onPageScroll() {
  updateScrollState(true);
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => updateScrollState(false), 180);
}
window.addEventListener('scroll', onPageScroll, { passive: true });

// Feature reference diagrams. The lightweight player does not run expressions.
if (window.lottie) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.product:not(.product-with-video)').forEach(card => {
    const i = Array.from(card.parentElement.children).indexOf(card);
    const holder = document.createElement('div');
    holder.className = 'pf-diagram';
    holder.setAttribute('aria-hidden', 'true');
    card.append(holder);
    const labels = [
      [['Lossless PNG',50,62],['WebP',71,70],['Batch Export',23,77],['Preserve Alpha',73,82],['JPEG',20,88],['Quality Check',50,94]],
      [['Denoise',9,71],['Deblur',28,72],['Upscale',47,70],['More Detail',72,70],['Super Resolution',73,89]],
      [['PBR Maps',21,94],['Sprites',11,79],['Palette',20,65],['Channels',50,62],['Textures',80,65],['Studio',50,79],['Alpha',74,84],['GPU',90,79],['Validate',79,94]]
    ];
    for (const [text,x,y] of labels[i]) {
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
      else if (visible && !document.hidden && !heroInFocus && !pageScrolling) animation.play();
      else animation.pause();
    }
    document.addEventListener('visibilitychange', sync);
    scrollSubscribers.add(sync);
    reduce.addEventListener('change', sync);
    animation.addEventListener('DOMLoaded', sync);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(card);
  });
}

// Animate visible previews while motion is enabled.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const loom = document.querySelector('.pf-loom');
if (loom) mountLoom(loom);

function mountLoom(container) {
  const stage = container.querySelector('.pf-loom-stage');
  const toggle = container.querySelector('.pf-loom-toggle');
  let visible = false;
  let paused = false;
  let fraction = 0;
  const video = document.createElement('video');
  video.muted = video.loop = video.playsInline = true;
  video.disablePictureInPicture = true;
  video.poster = '/media/temporal-loom.webp?v=native1';
  const sources = [
    '/media/temporal-loom.mp4?v=native1',
    '/media/temporal-loom-hd.mp4?v=native1',
    '/media/temporal-loom-4k.mp4?v=native1',
  ];
  let loading = false;
  let tier = 0;
  let sample;

  // Only request the wide 4K encode on displays with efficient video decoding.
  async function load() {
    loading = true;
    const width = stage.clientWidth * devicePixelRatio;
    const constrained = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
    if (!constrained && width > 1280) tier = 1;
    if (!constrained && width >= 2400) {
      try {
        const info = await navigator.mediaCapabilities?.decodingInfo({
          type: 'file',
          video: { contentType: 'video/mp4; codecs="avc1.640033"',
            width: 3840, height: 1728, bitrate: 15000000, framerate: 24 }
        });
        if (info?.supported && info.smooth && info.powerEfficient) tier = 2;
      } catch { /* Use the smaller loop when capability detection is unavailable. */ }
    }
    stage.replaceChildren(video);
    video.src = sources[tier];
    loading = false;
    sync();
  }

  function downgrade() {
    sample = null;
    video.src = sources[--tier];
    sync();
  }

  video.addEventListener('error', () => {
    if (tier > 0) return downgrade();
    toggle.hidden = true;
    video.remove();
    sync();
  });
  video.addEventListener('timeupdate', () => {
    if (!tier || video.paused || !video.getVideoPlaybackQuality) return;
    const current = video.getVideoPlaybackQuality();
    if (!sample) sample = current;
    const frames = current.totalVideoFrames - sample.totalVideoFrames;
    if (frames < 96) return;
    if (current.droppedVideoFrames - sample.droppedVideoFrames > frames * 0.08) return downgrade();
    sample = current;
  });

  function sync() {
    const active = visible && !document.hidden && !paused;
    // Avoid running three SVG animations and three videos alongside the hero.
    const prioritizeHero = active && fraction >= 0.6 && !video.error;
    if (heroInFocus !== prioritizeHero) {
      heroInFocus = prioritizeHero;
      scrollSubscribers.forEach(update => update());
    }
    if (!active) {
      sample = null;
      video.pause();
      return;
    }
    if (loading || video.error) return;
    if (!video.src) return load();
    toggle.hidden = false;
    video.play().catch(error => {
      if (error.name !== 'AbortError' && video.paused && visible && !document.hidden) setPaused(true);
    });
  }

  function setPaused(value) {
    paused = value;
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Play background animation' : 'Pause background animation');
    sync();
  }

  toggle.addEventListener('click', () => setPaused(!paused));
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    fraction = entry.intersectionRatio;
    sync();
  }, { threshold: [0, 0.6] }).observe(container);
}

document.querySelectorAll('.feature-preview').forEach(video => {
  let visible = false;
  function updatePlayback() {
    if (!visible || document.hidden || motionPreference.matches || heroInFocus || pageScrolling) {
      video.pause();
    } else {
      video.play().catch(() => {}); // Autoplay restrictions leave the poster visible.
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  });
  observer.observe(video);
  motionPreference.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
  scrollSubscribers.add(updatePlayback);
});

// Cinetic-style parallax tilt keeps the product surfaces feeling physical.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(pointer:fine)').matches) {
  document.querySelectorAll('.product').forEach(card => {
    card.addEventListener('pointermove', event => {
      if (pageScrolling || motionPreference.matches) return;
      const bounds = card.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      card.style.transform = `perspective(1100px) rotateX(${(-y * 2.2).toFixed(2)}deg) rotateY(${(x * 2.2).toFixed(2)}deg) translateY(-3px)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

