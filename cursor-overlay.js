const threadCount = 16;
const trailMs = 220;

function startTrails(canvas) {
  // The 2D fallback is transparent. Screen blending an empty full-screen
  // canvas forces an extra compositing pass over every video frame.
  const layer = canvas.parentElement;
  layer.style.mixBlendMode = 'normal';
  layer.hidden = true;
  const ctx = canvas.getContext('2d');
  const points = [];
  let frame, hue = 260;
  function resize() {
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
  }
  function draw(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    while (points.length && now - points[0].time > trailMs) points.shift();
    frame = 0;
    layer.hidden = points.length < 2;
    if (layer.hidden) return;
    for (let i = 0; i < threadCount; i++) {
      ctx.beginPath();
      for (const p of points) {
        const age = Math.max(0, now - p.time);
        const angle = i * 2 * Math.PI / threadCount + age / 65;
        const radius = Math.min(14, age / 10);
        ctx.lineTo(p.x + radius * Math.cos(angle), p.y + radius * Math.sin(angle));
      }
      ctx.strokeStyle = 'hsl(' + (hue + i * 17) + ' 95% 70%)';
      ctx.globalAlpha = Math.min(1, (trailMs - now + points.at(-1).time) / 110);
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    frame = requestAnimationFrame(draw);
  }
  function move(e) {
    points.push({x:e.clientX, y:e.clientY, time:performance.now()});
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function recolor() { hue = (hue + 137) % 360; }
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('pointermove', move, {passive:true});
  document.addEventListener('click', recolor, true);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
    document.removeEventListener('pointermove', move);
    document.removeEventListener('click', recolor, true);
  };
}

let cleanupCursor = () => {};
let cursorGeneration = 0;
let pageActive = true;
async function syncCursor() {
  const generation = ++cursorGeneration;
  cleanupCursor();
  cleanupCursor = () => {};
  if (!pageActive || document.documentElement.classList.contains('pf-light')) return;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'pf-cursor';
  // Bloom renders a black backdrop; screen blending preserves the page below.
  layer.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;mix-blend-mode:screen;background:transparent;';
  const style = document.createElement('style');
  style.textContent = 'body{isolation:isolate}.studio{position:relative;z-index:auto!important;isolation:auto!important}.studio>*{position:relative;z-index:1}body>main,body>section,body>footer,body>header:not(.studio){position:relative;z-index:1}';
  document.head.append(style);
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  layer.append(canvas);
  document.body.append(layer);
  cleanupCursor = () => { layer.remove(); style.remove(); };
  function fallback() {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    const stop = startTrails(replacement);
    cleanupCursor = () => { stop(); layer.remove(); style.remove(); };
  }
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return fallback();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    const software = /swiftshader|llvmpipe|software/i.test(gpu);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (software) return fallback();
    const {default:TubesCursor} = await import('/media/tubes-library.js');
    if (generation !== cursorGeneration) return;
    const app = TubesCursor(canvas, {tubes:{count:threadCount,minRadius:0.0015,maxRadius:0.011,minTubularSegments:17,maxTubularSegments:51,lerp:0.65,noise:0.03,colors:['#5e72e4','#8965e0','#f5365c'],lights:{intensity:200,colors:['#21d4fd','#b721ff','#f4d03f','#11cdef']}}});
    // Budget the bloom surface independently from the native-resolution video.
    function sizeTrail() {
      const ratio = Math.min(2, Math.sqrt(3000000 / (innerWidth * innerHeight)));
      app.three.minPixelRatio = app.three.maxPixelRatio = ratio;
      app.three.resize();
    }
    sizeTrail();
    window.addEventListener('resize', sizeTrail);
    const randomColors = count => Array.from({length:count}, () => '#' + Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0'));
    const changeColors = () => {
      app.tubes.setColors(randomColors(3));
      app.tubes.setLightsColors(randomColors(4));
    };
    document.addEventListener('click', changeColors, {capture:true, passive:true});
    cleanupCursor = () => {
      window.removeEventListener('resize', sizeTrail);
      document.removeEventListener('click', changeColors, true);
      app.dispose();layer.remove();style.remove();
    };
  } catch (error) {
    if (generation === cursorGeneration) fallback();
  }
}
window.addEventListener('pf-theme-change', syncCursor);
window.addEventListener('pagehide', () => { pageActive = false; syncCursor(); });
window.addEventListener('pageshow', event => { if(event.persisted) { pageActive = true; syncCursor(); } });
syncCursor();
