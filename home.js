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

// Aiarty reference diagrams. The lightweight player does not run expressions.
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
      else if (visible && !document.hidden && !pageScrolling) animation.play();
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
  const motionBlocked = () => motionPreference.matches && !document.documentElement.hasAttribute('data-pf-motion');
  let visible = false;
  let paused = false;
  let loading = false;
  let engine, video;

  function useVideo() {
    // The same scene, rendered offline for software GPUs and browsers without WebGL2.
    engine?.dispose();
    engine = null;
    video = document.createElement('video');
    video.muted = video.loop = video.playsInline = true;
    video.poster = '/media/temporal-loom.webp';
    video.src = '/media/temporal-loom.mp4';
    video.addEventListener('error', () => {
      toggle.hidden = true;
      video.remove();
    });
    stage.replaceChildren(video);
  }

  async function load() {
    loading = true;
    try {
      if (new URLSearchParams(location.search).get('effects') === 'lite') {
        useVideo();
        loading = false;
        return sync();
      }
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', { alpha: false, powerPreference: 'high-performance' });
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
      if (!gl?.getExtension('EXT_color_buffer_float') || /swiftshader|llvmpipe|software/i.test(gpu)) {
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        useVideo();
      } else {
        const { LoomEngine } = await import('/media/temporal-loom.js');
        engine = new LoomEngine(stage, { canvas, quality: 'low' });
        // Match the poster immediately, then send a wave through the lit lattice.
        engine.seek(4, 8);
        engine.surge();
        // Fall back only after sustained stalls in a visible, playing scene.
        let last = 0, stalls = 0;
        function observeFrames(now) {
          if (!engine) return;
          const playing = visible && !document.hidden && !paused && !motionBlocked();
          stalls = playing && last && now - last > 250 ? stalls + 1 : 0;
          last = playing ? now : 0;
          if (stalls >= 5) {
            window.dispatchEvent(new Event('pf-slow-renderer'));
            useVideo();
            sync();
            return;
          }
          requestAnimationFrame(observeFrames);
        }
        requestAnimationFrame(observeFrames);
        canvas.addEventListener('webglcontextlost', () => {
          if (!engine) return;
          useVideo();
          sync();
        }, { once: true });
      }
    } catch (error) {
      console.warn('Using the rendered Temporal Loom loop.', error);
      useVideo();
    }
    loading = false;
    sync();
  }

  function sync() {
    const active = visible && !document.hidden && !motionBlocked() && !paused;
    if (!engine && !video && !loading && active) return load();
    toggle.hidden = motionBlocked() || (!engine && !video) || !!video?.error;
    if (!active) {
      engine?.stop();
      video?.pause();
      return;
    }
    if (engine) {
      engine.scrollFrameLimit = pageScrolling;
      engine.start();
    }
    video?.play().catch(() => {
      if (video.paused && visible && !document.hidden && !motionBlocked()) setPaused(true);
    });
  }

  function setPaused(value) {
    paused = value;
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Play background animation' : 'Pause background animation');
    sync();
  }

  toggle.addEventListener('click', () => setPaused(!paused));
  window.addEventListener('pf-motion-change', sync);
  scrollSubscribers.add(sync);
  motionPreference.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(container);
}

document.querySelectorAll('.feature-preview').forEach(video => {
  let visible = false;
  function updatePlayback() {
    if (!visible || document.hidden || motionPreference.matches || pageScrolling) {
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

