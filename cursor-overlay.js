function startTrails(canvas) {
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
    while (points.length && now - points[0].time > 450) points.shift();
    frame = 0;
    if (points.length < 2) return;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      for (const p of points) {
        const age = Math.max(0, now - p.time);
        const angle = i * Math.PI / 3 + age / 65;
        const radius = Math.min(14, age / 10);
        ctx.lineTo(p.x + radius * Math.cos(angle), p.y + radius * Math.sin(angle));
      }
      ctx.strokeStyle = 'hsl(' + (hue + i * 17) + ' 95% 70%)';
      ctx.globalAlpha = Math.min(1, (450 - now + points.at(-1).time) / 250);
      ctx.lineWidth = 1.4;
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

let lightweight = new URLSearchParams(location.search).get('effects') === 'lite';
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let cleanupCursor = () => {};
let cursorGeneration = 0;
let pageActive = true;
async function syncCursor() {
  const generation = ++cursorGeneration;
  cleanupCursor();
  cleanupCursor = () => {};
  if ((motionPreference.matches && !effectsEnabled) || !pageActive) return;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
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
    if (lightweight) return fallback();
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return fallback();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    const software = /swiftshader|llvmpipe|software/i.test(gpu);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (software) return fallback();
    const {default:TubesCursor} = await import('/media/tubes-library.js');
    if (generation !== cursorGeneration) return;
    const app = TubesCursor(canvas, {tubes:{count:6,minRadius:0.002,maxRadius:0.018,colors:['#5e72e4','#8965e0','#f5365c'],lights:{intensity:200,colors:['#21d4fd','#b721ff','#f4d03f','#11cdef']}}});
    const randomColors = count => Array.from({length:count}, () => '#' + Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0'));
    const changeColors = () => {
      app.tubes.setColors(randomColors(3));
      app.tubes.setLightsColors(randomColors(4));
    };
    document.addEventListener('click', changeColors, {capture:true, passive:true});
    cleanupCursor = () => {
      document.removeEventListener('click', changeColors, true);
      app.dispose();layer.remove();style.remove();
    };
  } catch (error) {
    if (generation === cursorGeneration) fallback();
  }
}
window.addEventListener('pf-slow-renderer', () => {
  lightweight = true;
  syncCursor();
}, { once: true });
let effectsEnabled = false;
try { effectsEnabled = sessionStorage.getItem('pf-effects') === 'on'; } catch {}
const effectsButton = document.createElement('button');
effectsButton.type = 'button';
effectsButton.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:20;border:1px solid #9672de;border-radius:24px;background:#171224;color:white;padding:11px 16px;font:500 14px system-ui;cursor:pointer';
document.body.append(effectsButton);
function updateEffects() {
  effectsButton.hidden = !motionPreference.matches;
  effectsButton.textContent = effectsEnabled ? 'Disable effects' : 'Enable effects';
  document.documentElement.toggleAttribute('data-pf-motion', effectsEnabled);
  window.dispatchEvent(new Event('pf-motion-change'));
  syncCursor();
}
effectsButton.addEventListener('click', () => {
  effectsEnabled = !effectsEnabled;
  try { sessionStorage.setItem('pf-effects', effectsEnabled ? 'on' : 'off'); } catch {}
  updateEffects();
});
motionPreference.addEventListener('change', () => {
  effectsEnabled = false;
  try { sessionStorage.removeItem('pf-effects'); } catch {}
  updateEffects();
});
window.addEventListener('pagehide', () => { pageActive = false; syncCursor(); });
window.addEventListener('pageshow', event => { if(event.persisted) { pageActive = true; syncCursor(); } });
updateEffects();
