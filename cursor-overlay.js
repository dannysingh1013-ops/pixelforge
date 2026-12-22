const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let cleanupCursor = () => {};
let cursorGeneration = 0;
let pageActive = true;
async function syncCursor() {
  const generation = ++cursorGeneration;
  cleanupCursor();
  cleanupCursor = () => {};
  if (motionPreference.matches || !pageActive) return;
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
  try {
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
  } catch (error) {layer.remove();style.remove();console.warn('Cursor unavailable',error);}
}
motionPreference.addEventListener('change', syncCursor);
window.addEventListener('pagehide', () => { pageActive = false; syncCursor(); });
window.addEventListener('pageshow', event => { if(event.persisted) { pageActive = true; syncCursor(); } });
syncCursor();
