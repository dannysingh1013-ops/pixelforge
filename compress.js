import {accountReady, proAccount, countExport} from './press-account.js';
const picker = document.querySelector('#files');
const drop = document.querySelector('#drop');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
let revision = 0;
let refreshTimer;
let refreshing = false;
const comparisons = new Map();
function release(row) {
  row.dispose?.();
  for (const url of new Set([row.source, row.target])) if (url) URL.revokeObjectURL(url);
  comparisons.delete(row);
  row.remove();
}
const format = document.querySelector('#format');
let busy = false;
const mobile = matchMedia('(max-width: 600px)');
const plans = document.querySelector('#plan-details');
function fitPlans() { plans.open = !mobile.matches; }
mobile.addEventListener('change', fitPlans);
fitPlans();
const message = document.querySelector('#plan-message');
const introduction = message.textContent;
const pageTitle = document.title;
function syncRoute() {
  const pricing = location.hash === '#web-pro';
  document.title = pricing ? 'PixelPress · Plans and Pricing' : pageTitle;
  if (!pricing) message.textContent = introduction;
}
window.addEventListener('hashchange', syncRoute);
syncRoute();

const freeLimit = 2;
const quotaKey = 'pixelpress-monthly-images';
function month() {
  const now = new Date();
  return now.getFullYear() + '-' + (now.getMonth() + 1);
}
let volatileUsage = '';
let storageBlocked = false;
function usage() {
  if (!storageBlocked) {
    try { volatileUsage = localStorage.getItem(quotaKey) || ''; }
    catch { storageBlocked = true; }
  }
  const [period, count] = volatileUsage.split('|');
  return period === month() ? Number(count) || 0 : 0;
}
function charge() {
  volatileUsage = month() + '|' + (usage() + 1);
  if (!storageBlocked) {
    try { localStorage.setItem(quotaKey, volatileUsage); }
    catch { storageBlocked = true; }
  }
  showAllowance();
}
function showPricing(remaining) {
  message.textContent = remaining > 0
    ? `This batch is too large. You have ${remaining} free image${remaining === 1 ? '' : 's'} left this month. Try a smaller batch.`
    : 'You’ve used both free images this month. Your allowance resets on the first of next month. Your completed downloads are still available.';
  location.hash = 'web-pro';
  document.querySelector('#web-pro').scrollIntoView();
  document.querySelector('.sb-hero__title').focus({ preventScroll: true });
}
window.addEventListener('storage', showAllowance);
window.addEventListener('focus', showAllowance);
const control = id => document.getElementById(id);
function syncSettings() {
  const png = format.value === 'original' || format.value === 'png';
  control('png-controls').hidden = !png;
  control('png-preset').querySelector('[value="0"]').disabled = !png;
  const paletteActive = control('optimize').checked && control('png-preset').value !== '0';
  for (const id of ['palette','dither','alpha']) control(id).disabled = !paletteActive;
  control('jpeg-control').hidden = !['original','jpeg'].includes(format.value);
  control('export-quality').disabled = ['png','webp-target'].includes(format.value);
  control('png-preset').disabled = format.value === 'webp-target';
  control('matte').hidden = format.value !== 'jpeg' && !control('flatten').checked;
  for (const [id, suffix] of [['export-quality','%'],['palette',''],['dither','']]) {
    document.querySelector('output[for="' + id + '"]').value = control(id).value + suffix;
  }
}
control('png-preset').onchange = () => {
  const preset = control('png-preset').value;
  if (preset !== '0') {
    control('optimize').checked = true;
    control('export-quality').value = {256:94,128:85,64:65,32:45}[preset];
    control('palette').value = preset;
    control('dither').value = {256:0.8,128:0.5,64:0.3,32:0}[preset];
  }
  syncSettings();
};
control('settings').oninput = syncSettings;
document.addEventListener('press-account',showAllowance);
function showAllowance() {
  const pro=proAccount();
  if(pro) {
    syncSettings();
    control('allowance').textContent='Pro · '+(pro.limit-pro.used)+' images left this month';
    return;
  }
  syncSettings();
  control('allowance').textContent = Math.max(0, freeLimit - usage()) + ' of 2 free images left this month' + (storageBlocked ? ' · Browser storage unavailable. Usage is only tracked in this tab.' : '');
}
format.addEventListener('change', () => {
  if (control('png-preset').value === '0' && ['jpeg', 'webp'].includes(format.value)) {
    control('png-preset').value = '128';
    control('png-preset').onchange();
  }
  showAllowance();
});
showAllowance();

async function validate(file) {
  const mb=proAccount()?50:5;
  if (file.size > mb*1000000) throw new Error('Choose a file of '+mb+' MB or less.');
  const data = new DataView(await file.arrayBuffer());
  if (data.byteLength >= 20 && data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250) {
    // Animated WebP carries a VP8X animation flag before its frame data.
    if (data.getUint32(12) === 0x56503858 && data.byteLength > 20 && (data.getUint8(20) & 2)) {
      throw new Error('Choose a still WebP image.');
    }
    return 'image/webp';
  }
  if (data.byteLength >= 3 && data.getUint16(0) === 0xffd8 && data.getUint8(2) === 0xff) return 'image/jpeg';
  if (data.byteLength < 24 || data.getUint32(0) !== 0x89504e47 || data.getUint32(4) !== 0x0d0a1a0a) {
    throw new Error('Choose a still PNG, JPEG or WebP image.');
  }
  for (let i = 8; i + 12 <= data.byteLength; i += 12 + data.getUint32(i)) {
    const type = data.getUint32(i + 4);
    if (type === 0x6163544c) throw new Error('Animated PNGs are unsupported.');
    if (type === 0x49444154) break;
  }
  return 'image/png';
}

let cancelEncoding;
async function encodeWithWorker(context, width, height, type, options) {
  const pixels = context.getImageData(0, 0, width, height).data.buffer;
  const worker = new Worker('/media/pixelpress-' + type + '.js', {type:'module'});
  try {
    const output = await new Promise((resolve, reject) => {
      cancelEncoding = () => reject(new Error('Settings changed.'));
      worker.onmessage = ({data}) => data.error ? reject(new Error(data.error)) : resolve(data.output);
      worker.onerror = () => reject(new Error('Image encoding failed. Try a different preset.'));
      worker.postMessage({pixels, width, height, ...options}, [pixels]);
    });
    return new Blob([output], {type:'image/' + type});
  } finally { cancelEncoding = undefined; worker.terminate(); }
}

function displaySize(bytes) {
  if (bytes < 1000) return bytes + ' B';
  return bytes < 1e6 ? (bytes / 1000).toFixed(2) + ' KB' : (bytes / 1e6).toFixed(2) + ' MB';
}

function enableComparison(row, image) {
  const panes = [...row.querySelectorAll('.pane')];
  const tools = row.querySelector('.magnify');
  const [minus, plus, fit] = tools.querySelectorAll('button');
  let scale;
  function zoom(value) {
    scale = value;
    const ratio = value ?? Math.min(panes[0].clientWidth / image.naturalWidth, panes[0].clientHeight / image.naturalHeight);
    for (const pane of panes) pane.firstElementChild.style.width = image.naturalWidth * ratio + 'px';
    tools.querySelector('output').textContent = Math.round(ratio * 100) + '%';
    return ratio;
  }
  function step(factor) {
    zoom(Math.max(0.01, Math.min(16, zoom(scale) * factor)));
  }
  minus.onclick = () => step(0.8);
  plus.onclick = () => step(1.25);
  fit.onclick = () => zoom(null);
  for (const pane of panes) {
    const other = panes.find(item => item !== pane);
    pane.onscroll = () => other.scrollTo(pane.scrollLeft, pane.scrollTop);
    pane.ondblclick = () => zoom(1);
    pane.addEventListener('wheel', event => {
      event.preventDefault();
      step(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    }, {passive: false});
    pane.onpointerdown = event => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      pane.setPointerCapture(event.pointerId);
      const x = pane.scrollLeft + event.clientX;
      const y = pane.scrollTop + event.clientY;
      pane.onpointermove = move => pane.scrollTo(x - move.clientX, y - move.clientY);
    };
    pane.onlostpointercapture = () => { pane.onpointermove = null; };
  }
  tools.hidden = false;
  zoom(null);
  const observer = new ResizeObserver(() => { if (scale == null) zoom(null); });
  observer.observe(panes[0]);
  row.dispose = () => observer.disconnect();
}

async function targetWebP(canvas, originalBytes, version) {
  // Try high quality first, stopping as soon as the 70% savings goal is met.
  let smallest;
  for (const quality of [1, .98, .95, .92, .88, .82, .74, .65, .55]) {
    if (revision !== version) throw new Error('Settings changed.');
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob?.type !== 'image/webp') throw new Error('WebP export is unavailable in this browser.');
    if (!smallest || blob.size < smallest.size) smallest = blob;
    if (blob.size <= originalBytes * .30) break;
  }
  return smallest;
}

async function compress(file, row, version = revision) {
  const inputType = row.inputType ??= await validate(file);
  const targeting = format.value === 'webp-target';
  const outputType = targeting ? 'image/webp' : format.value === 'original' ? inputType : 'image/' + format.value;
  const converting = outputType !== inputType;
  const source = row.source ??= URL.createObjectURL(file);
  const image = row.originalImage ??= new Image();
  if (!image.src) image.src = source;
  row.querySelector('h2').textContent = file.name;
  row.querySelector('.sizes').textContent = 'Preparing comparison…';
  row.querySelector('img').src = source;
  row.querySelector(".original-size").textContent = displaySize(file.size);
  if (!row.isConnected) results.append(row);
  await image.decode();
  if (version !== revision || !row.isConnected) return;
  if (image.naturalWidth * image.naturalHeight > 24e6) throw new Error('Choose an image under 24 megapixels.');
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  let encoded;
  try {
    const context = canvas.getContext('2d');
    if (outputType === 'image/jpeg' || control('flatten').checked) {
      context.fillStyle = document.querySelector('#matte-color').value;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);
    const colors = control('optimize').checked && Number(control('png-preset').value) && Number(control('palette').value);
    if (outputType === 'image/png' && colors) {
      if (canvas.width * canvas.height > 4e6) throw new Error('For PNGs over 4 megapixels, choose Lossless in Compression settings.');
      const options = {colors, sourceBytes: file.size, dither: Number(control('dither').value), preserveAlpha: control('alpha').checked};
      const cacheKey = JSON.stringify([options, control('flatten').checked && control('matte-color').value]);
      const cache = row.pngCache ??= new Map();
      encoded = cache.get(cacheKey);
      if (!encoded) {
        encoded = await encodeWithWorker(context, canvas.width, canvas.height, 'png', options);
        if (encoded.size <= 4e6) {
          if (cache.size >= 3) cache.delete(cache.keys().next().value);
          cache.set(cacheKey, encoded);
        }
      }
    } else if (targeting) {
      encoded = await targetWebP(canvas, file.size, version);
    } else if (outputType === 'image/jpeg') {
      encoded = await encodeWithWorker(context, canvas.width, canvas.height, 'jpeg', {quality: Number(control('export-quality').value), progressive: control('progressive').checked});
    } else {
      const quality = document.querySelector('#export-quality');
      if (outputType !== 'image/png' && (!quality.value || !quality.validity.valid)) throw new Error('Choose a quality from 1 to 100.');
      encoded = await new Promise(resolve => canvas.toBlob(resolve, outputType, Number(quality.value) / 100));
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
  if (!encoded || encoded.type !== outputType) throw new Error('This browser cannot export the selected format.');
  const smaller = encoded.size < file.size;
  const output = smaller || converting || control('strip').checked || control('flatten').checked || (outputType === 'image/jpeg' && control('progressive').checked) ? encoded : file;
  if (version !== revision || !row.isConnected) return;
  const target = output === file ? source : URL.createObjectURL(output);
  const probe = new Image();
  probe.src = target;
  try { await probe.decode(); } catch (error) {
    if (target !== source) URL.revokeObjectURL(target);
    throw error;
  }
  if (version !== revision || !row.isConnected) {
    if (target !== source) URL.revokeObjectURL(target);
    return;
  }
  if (row.target && row.target !== source) URL.revokeObjectURL(row.target);
  row.target = target;
  row.outputBlob = output;
  const sameSize = row.outputSize === output.size;
  row.outputSize = output.size;
  const exported = row.querySelectorAll('img')[1];
  exported.src = target;

  exported.hidden = false;
  const change = (output.size - file.size) / file.size * 100;
  row.querySelector('.output-size').textContent = displaySize(output.size) + '  ' + (change > 0 ? '+' : '') + change.toFixed(1) + '%';
  row.querySelector('.sizes').textContent = image.naturalWidth + ' × ' + image.naturalHeight + ' px · ' +
    (output === file ? 'Original kept at its smaller or equal size' : (change <= 0 ? 'Saved ' : 'Added ') + displaySize(Math.abs(file.size - output.size)));
  if (targeting && output.size > file.size * .30) row.querySelector('.sizes').textContent += ' · Below the 70% savings target at the quality limit';
  if (outputType === 'image/png' && control('optimize').checked && ['64','32'].includes(control('png-preset').value)) {
    const goal = control('png-preset').value === '32' ? 80 : 70;
    row.querySelector('.sizes').textContent += ' · PNG target ' + goal + '% (' + (100 * (1 - output.size / file.size) >= goal ? 'met' : 'quality limit reached') + ')';
  }
  if (sameSize) row.querySelector('.sizes').textContent += ' · Same byte count as the previous export';
  row.querySelector('.output-size').title = output.size.toLocaleString() + ' bytes';
  if (!row.dispose) enableComparison(row, image);
  const close = row.querySelector('.close');
  close.hidden = false;
  close.onclick = () => {
    release(row);
    updateTotals();
    picker.focus();
  };
  const link = row.querySelector('.save');
  link.hidden = false;
  link.href = target;
  link.download = converting ? file.name.replace(/\.[^.]+$/, '') + '.' + (outputType === 'image/jpeg' ? 'jpg' : outputType.slice(6)) : file.name;
  return output.size;
}

async function processBatch(files) {
  if (busy || !files.length) return;
  if (navigator.locks) {
    return navigator.locks.request(quotaKey, () => runBatch(files));
  }
  return runBatch(files);
}

async function runBatch(files) {
  await accountReady;
  const pro=proAccount();
  if(pro && files.length>Math.min(100,pro.limit-pro.used)){
    status.textContent='Choose up to '+Math.min(100,pro.limit-pro.used)+' images with your current allowance.';
    return;
  }
  const remaining = pro ? pro.limit-pro.used : freeLimit - usage();
  if (files.length > remaining) return showPricing(remaining);
  clearTimeout(refreshTimer);
  revision++;
  busy = true;
  control('settings').disabled = true;
  picker.disabled = true;
  format.disabled = true;
  document.querySelector('#matte-color').disabled = true;
  const progress = control('batch-progress');
  progress.max = files.length;
  progress.value = 0;
  progress.hidden = false;
  control('zip-all').hidden = true;
  let completed = 0;

  try {
    const previousRows = Array.from(results.children);

    for (const [index, file] of files.entries()) {
      status.textContent = 'Compressing image ' + (index + 1) + ' of ' + files.length;
      const row = document.querySelector('#result').content.firstElementChild.cloneNode(true);
      try {
        await compress(file, row);
        if (!row.isConnected) continue;
        if (pro) {
          row.querySelector('.save').hidden=true;
          await countExport();
          row.querySelector('.save').hidden=false;
          showAllowance();
          if (!row.isConnected) continue;
        }
        completed++;
        if (completed === 1) {
          previousRows.forEach(release);
        }
        comparisons.set(row, {file});
        if (!pro) charge();
      } catch (error) {
        release(row);
        const note = document.createElement('p');
        note.textContent = file.name + ' — ' + error.message;
        results.append(note);
      } finally {
        progress.value = index + 1;
      }
    }
    status.textContent = completed + ' of ' + files.length + ' images ready.';
  } finally {
    progress.hidden = true;
    busy = false;
    updateTotals();
    control('settings').disabled = false;
    picker.disabled = false;
    format.disabled = false;
    document.querySelector('#matte-color').disabled = false;
  }
}

function updateTotals() {
  let completed = 0, originalBytes = 0, outputBytes = 0;
  for (const [row, {file}] of comparisons) {
    if (row.querySelector('.save').hidden) continue;
    completed++;
    originalBytes += file.size;
    outputBytes += row.outputSize;
  }
  control('zip-all').hidden = busy || completed < 2;
  control('totals').hidden = !completed;
  if (completed) {
      const delta = originalBytes - outputBytes;
      control('totals').hidden = false;
      control('totals').textContent = completed + (completed === 1 ? ' file' : ' files') + ' · Original ' + displaySize(originalBytes) + ' · Output ' + displaySize(outputBytes) + ' · ' + Math.abs(100 * delta / originalBytes).toFixed(1) + (delta >= 0 ? '% saved' : '% larger');
    }
}

async function refresh() {
  if (refreshing || busy) return;
  refreshing = true;
  const version = revision;
  try {
    for (const [row, entry] of comparisons) {
      if (version !== revision) return;
      try {
        await compress(entry.file, row, version);
      } catch (error) {
        if (version === revision) {
          row.querySelector('.output-size').textContent = 'Unavailable';
          row.querySelector('.sizes').textContent = error.message;
          row.querySelectorAll('img')[1].hidden = true;
        }
      }
    }
    if (version === revision) {
      updateTotals();
      status.textContent = [...comparisons.keys()].filter(row => !row.querySelector('.save').hidden).length + ' of ' + comparisons.size + ' images ready.';
    }
  } finally {
    refreshing = false;
    if (version !== revision && !busy) {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, 80);
    }
  }
}

function queueRefresh() {
  if (!comparisons.size || busy) return;
  revision++;
  cancelEncoding?.();
  status.textContent = 'Updating comparison…';
  for (const row of comparisons.keys()) {
    row.querySelector('.save').hidden = true;
    row.querySelector('.output-size').textContent = 'Updating…';
  }
  control('totals').hidden = true;
  control('zip-all').hidden = true;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, 80);
}
control('settings').addEventListener('input', queueRefresh);
control('settings').addEventListener('change', queueRefresh);

picker.onchange = () => {
  const files = Array.from(picker.files);
  picker.value = '';
  processBatch(files);
};
drop.ondragover = drop.ondrop = event => event.preventDefault();

const zipButton = control('zip-all');
zipButton.addEventListener('click', async () => {
  const version = revision;
  const files = [...comparisons.keys()]
    .filter(row => !row.querySelector('.save').hidden)
    .map(row => ({name: row.querySelector('.save').download, blob: row.outputBlob}));
  if (files.length < 2 || busy) return;
  zipButton.disabled = true;
  zipButton.textContent = 'Preparing ZIP…';
  try {
    const {archive} = await import('./media/pixelpress/batch-zip.js');
    const blob = await archive(files);
    if (revision !== version || zipButton.hidden) return;
    const link = document.createElement('a');
    link.download = 'PixelPress.zip';
    link.href = URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch {
    if (version === revision) status.textContent = 'Could not create the ZIP. Download each image separately.';
  } finally {
    zipButton.disabled = false;
    zipButton.textContent = 'Download all (.zip)';
  }
});
