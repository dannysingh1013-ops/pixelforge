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

// Keep visible cards moving while scrolling between rows.
let pageScrolling = false;
let heroInFocus = !!document.querySelector('.pf-loom');
let scrollIdleTimer;
let syncHero;
const cardSubscribers = new Set();
function updateScrollState(scrolling) {
  if (pageScrolling === scrolling) return;
  pageScrolling = scrolling;
  syncHero?.();
}
function onPageScroll() {
  updateScrollState(true);
  clearTimeout(scrollIdleTimer);
  scrollIdleTimer = setTimeout(() => updateScrollState(false), 180);
}
window.addEventListener('scroll', onPageScroll, { passive: true });

// Animate visible previews while motion is enabled.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const loom = document.querySelector('.pf-loom');
if (loom) mountLoom(loom);

function mountLoom(container) {
  const stage = container.querySelector('.pf-loom-stage');
  const toggle = container.querySelector('.pf-loom-toggle');
  const studio = container.closest('.studio');
  // Align the static fade with the page gradient as fonts and breakpoints change.
  function alignFade() {
    const background = getComputedStyle(studio);
    const offset = studio.getBoundingClientRect().top - stage.getBoundingClientRect().top;
    stage.style.setProperty('--loom-background', background.backgroundImage + ',linear-gradient(' +
      background.backgroundColor + ',' + background.backgroundColor + ')');
    stage.style.setProperty('--loom-height', studio.clientHeight + 'px');
    stage.style.setProperty('--loom-offset', offset + 'px');
  }
  const layout = new ResizeObserver(alignFade);
  layout.observe(studio);
  layout.observe(stage);
  window.addEventListener('pf-theme-change', alignFade);
  alignFade();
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
    // Wide banners only show the centre of the original 3840 × 1728 frame.
    const wide = stage.clientWidth >= stage.clientHeight * 4;
    if (wide) sources[2] = '/media/temporal-loom-wide.mp4';
    const constrained = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
    if (!constrained && width > 1280) tier = 1;
    if (!constrained && width >= 2400) {
      try {
        const info = await navigator.mediaCapabilities?.decodingInfo({
          type: 'file',
          video: { contentType: wide ? 'video/mp4; codecs="avc1.640032"' : 'video/mp4; codecs="avc1.640033"',
            width: 3840, height: wide ? 960 : 1728, bitrate: wide ? 12000000 : 15000000, framerate: 24 }
        });
        if (info?.supported && info.smooth && info.powerEfficient) tier = 2;
      } catch { /* Use the smaller loop when capability detection is unavailable. */ }
    }
    stage.replaceChildren(video);
    video.preload = visible && !document.hidden && !paused ? "auto" : "none";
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
    // Keep the selected resolution. Avoid restarting the loop at a blurry
    // lower tier during a short burst of scrolling or startup work.
    const loss = (current.droppedVideoFrames - sample.droppedVideoFrames) / frames;
    if (loss > 0.08) video.playbackRate = Math.max(0.8, video.playbackRate - 0.1);
    else if (loss < 0.01) video.playbackRate = Math.min(1, video.playbackRate + 0.05);
    sample = current;
  });

  function sync() {
    const active = visible && !document.hidden && !paused && (!pageScrolling || fraction >= 0.6);
    // Keep visible card previews paused while the hero occupies the viewport.
    const prioritizeHero = active && fraction >= 0.6 && !video.error;
    if (heroInFocus !== prioritizeHero) {
      heroInFocus = prioritizeHero;
      cardSubscribers.forEach(update => update());
    }
    if (!active) {
      sample = null;
      video.pause();
      return;
    }
    if (loading || video.error || !video.paused) return;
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

  // Keep the poster visible until a reduced-motion or data-saving visitor opts in.
  if (motionPreference.matches || navigator.connection?.saveData) {
    toggle.hidden = false;
    setPaused(true);
  }
  motionPreference.addEventListener('change', event => {
    if (event.matches) setPaused(true);
  });
  toggle.addEventListener('click', () => setPaused(!paused));
  syncHero = sync;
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
    if (!visible || document.hidden || motionPreference.matches || heroInFocus) {
      video.pause();
    } else if (video.paused) {
      video.play().catch(() => {}); // Autoplay restrictions leave the poster visible.
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= 0.25;
    updatePlayback();
  }, {threshold: 0.25});
  observer.observe(video);
  motionPreference.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
  cardSubscribers.add(updatePlayback);
});

// Cinetic-style parallax tilt keeps the product surfaces feeling physical.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(pointer:fine)').matches) {
  document.querySelectorAll('.product').forEach(card => {
    let frame = 0, pointer;
    card.addEventListener('pointermove', event => {
      pointer = event;
      if (!pageScrolling && !frame) frame = requestAnimationFrame(tilt);
    });
    function tilt() {
      frame = 0;
      if (pageScrolling || motionPreference.matches) return;
      const bounds = card.getBoundingClientRect();
      const x = (pointer.clientX - bounds.left) / bounds.width - 0.5;
      const y = (pointer.clientY - bounds.top) / bounds.height - 0.5;
      card.style.transform = `perspective(1100px) rotateX(${(-y * 2.2).toFixed(2)}deg) rotateY(${(x * 2.2).toFixed(2)}deg) translateY(-3px)`;
    }
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      card.style.transform = '';
    });
  });
}

