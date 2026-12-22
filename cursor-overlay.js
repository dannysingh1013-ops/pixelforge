if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
  try {
    const {default:TubesCursor} = await import('/media/tubes-library.js');
    const app = TubesCursor(canvas, {tubes:{count:6,minRadius:0.002,maxRadius:0.018,colors:['#5e72e4','#8965e0','#f5365c'],lights:{intensity:200,colors:['#21d4fd','#b721ff','#f4d03f','#11cdef']}}});
    const randomColors = count => Array.from({length:count}, () => '#' + Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0'));
    const changeColors = () => {
      app.tubes.setColors(randomColors(3));
      app.tubes.setLightsColors(randomColors(4));
    };
    document.addEventListener('click', changeColors, {capture:true, passive:true});
    window.addEventListener('pagehide', () => {
      document.removeEventListener('click', changeColors, true);
      app.dispose();layer.remove();
    }, {once:true});
    window.addEventListener('pageshow', event => {if(event.persisted) location.reload();});
  } catch (error) {layer.remove();console.warn('Cursor preview unavailable',error);}
}
