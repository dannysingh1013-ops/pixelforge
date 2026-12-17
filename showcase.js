const catalogue = await fetch('/media/showcase.json').then(response => response.json());
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function button(text, label, action) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.setAttribute('aria-label', label);
  el.addEventListener('click', action);
  return el;
}

function photo(src, alt) {
  const img = new Image();
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = alt;
  img.src = src;
  return img;
}

function compare(section, pairs) {
  const viewport = document.createElement('div');
  viewport.className = 'pf-frame';
  viewport.innerHTML = `<img alt="Before"><img alt="After">
    <span class="pf-split"></span><input type="range" min="0" max="100" value="50" aria-label="Before and after divider">
    <span class="pf-label">Before</span><span class="pf-label">After</span>`;
  const slider = viewport.querySelector('input');
  const [before, after] = viewport.querySelectorAll('img');
  const update = () => viewport.style.setProperty('--split', slider.value + '%');
  slider.oninput = update;
  const tray = document.createElement('div');
  tray.className = 'pf-tray';
  let index = 0;
  function select(i) {
    index = (i + pairs.length) % pairs.length;
    const pair = pairs[index];
    before.src = pair[0];
    after.src = pair[1];
    slider.value = 50;
    update();
    tabs.forEach((tab, j) => tab.setAttribute('aria-pressed', j === index));
    tray.scrollLeft = tabs[index].offsetLeft - (tray.clientWidth - tabs[index].offsetWidth) / 2;
  }
  const tabs = pairs.map(([a,b,thumb],i) => {
    const tab = button('', 'Show comparison ' + (i+1), () => select(i));
    tab.append(photo(thumb || b, ''));
    tray.append(tab);
    return tab;
  });
  const controls = document.createElement('div');
  controls.className = 'pf-controls';
  controls.append(button('‹','Previous comparison',()=>select(index-1)), tray,
    button('›','Next comparison',()=>select(index+1)));
  section.append(viewport, controls);
  select(0);
}

function collections(id, groups, display) {
  const section = document.getElementById(id);
  if (!section) return;
  if (section.dataset.collection) {
    const key = section.dataset.collection;
    const album = id === 'images' ? key : key === 'store' ? 'storeFilms' : 'downloadFilm';
    section.querySelector('.pf-choices').remove();
    section.dataset.gallery = album;
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      display(section,catalogue[album],false);
      observer.disconnect();
    }, {rootMargin:'300px'}).observe(section);
    return;
  }
  const bar = section.querySelector('.pf-choices');
  const entries = Object.entries(groups);
  let selected;
  function activate(key, user) {
    if (selected === key) return;
    selected = key;
    section.dataset.gallery = key;
    for (const tab of bar.children) tab.setAttribute('aria-pressed', tab.dataset.key === key);
    display(section, catalogue[key], user);
  }
  for (const [key, label] of entries) {
    const tab = button(label, label, () => activate(key, true));
    tab.dataset.key = key;
    bar.append(tab);
  }
  bar.firstChild.setAttribute('aria-pressed', 'true');
  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    if (!selected) activate(entries[0][0], false);
    observer.disconnect();
  }, {rootMargin:'300px'}).observe(section);
}

function pictures(section, items) {
  const stage = section.querySelector('.pf-stage');
  stage.replaceChildren();
  if (Array.isArray(items[0])) compare(stage,items);
  else {
    const grid = document.createElement('div');
    grid.className = 'pf-reels';
    items.forEach((url,i) => grid.append(photo(url, 'Matting sample ' + (i+1))));
    stage.append(grid);
  }
}
collections('images', {
  images:'Overview', enhance:'Upscaling', remove:'Noise reduction', effect:'Restoration',
  color:'Color'
}, pictures);
collections('matting', {cutouts:'Backgrounds', matte:'Fine edges', portraits:'Gallery'}, pictures);

const video = document.querySelector('#videos video');
if (video) {
  video.muted = true;
  let visible = false;
  let resume = !reducedMotion.matches && !navigator.connection?.saveData;
  function syncPlayback() {
    if (visible && !document.hidden) {
      if (resume && video.src) video.play().catch(() => {});
    } else if (!video.paused) {
      resume = true;
      video.pause();
    }
  }
  video.addEventListener('pause', () => {
    if (visible && !document.hidden && !video.ended && video.paused) resume = false;
  });
  document.addEventListener('visibilitychange', syncPlayback);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
    syncPlayback();
  }, {threshold:[0,0.2]}).observe(video);
  collections('videos', {
    homeFilms:'Overview', movies:'Motion', enhanceFilms:'Retouching'
  }, (section, clips, user) => {
    const controls = section.querySelector('.pf-controls');
    const counter = document.createElement('span');
    counter.setAttribute('aria-live','polite');
    let index;
    function play(i, requested) {
      index = (i + clips.length) % clips.length;
      counter.textContent = 'Clip ' + (index+1) + ' of ' + clips.length;
      video.preload = navigator.connection?.saveData ? 'none' : 'metadata';
      video.src = clips[index];
      if (requested) resume = true;
      syncPlayback();
    }
    video.onended = () => play(index+1,true);
    controls.replaceChildren(button('‹','Previous clip',()=>play(index-1,true)),counter,
      button('›','Next clip',()=>play(index+1,true)));
    controls.hidden = clips.length === 1;
    play(0,user);
  });
}
