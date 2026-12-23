const picker = document.querySelector('#files');
const drop = document.querySelector('#drop');
const results = document.querySelector('#results');
const status = document.querySelector('#status');
const urls = [];
const format = document.querySelector('#format');
let busy = false;
const mobile = matchMedia('(max-width: 600px)');
const plans = document.querySelector('#plan-details');
function fitPlans() { plans.open = !mobile.matches; }
mobile.addEventListener('change', fitPlans);
fitPlans();
function showAllowance() {
  const converting = format.value !== 'original';
  document.querySelector('#matte').hidden = format.value !== 'jpeg';
  const limit = converting ? 3 : 20;
  const used = Number(sessionStorage.getItem(converting ? 'pf-web-free-webp' : 'pf-web-free-original')) || 0;
  document.querySelector('#allowance').textContent = (limit - used) + ' of ' + limit +
    (converting ? ' conversions' : ' compressions') + ' left in this tab';
}
format.addEventListener('change', showAllowance);
showAllowance();

function localUrl(blob) {
  const url = URL.createObjectURL(blob);
  urls.push(url);
  return url;
}

async function validate(file) {
  if (file.size > 5000000) throw new Error('Choose a file of 5 MB or less.');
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

async function compress(file) {
  const inputType = await validate(file);
  const outputType = format.value === 'original' ? inputType : 'image/' + format.value;
  const converting = outputType !== inputType;
  const source = localUrl(file);
  const image = new Image();
  image.src = source;
  await image.decode();
  if (image.naturalWidth * image.naturalHeight > 24e6) throw new Error('Choose an image under 24 megapixels.');
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  let encoded;
  try {
    const context = canvas.getContext('2d');
    if (outputType === 'image/jpeg') {
      context.fillStyle = document.querySelector('#matte-color').value;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0);
    encoded = await new Promise(resolve => canvas.toBlob(resolve, outputType, 0.82));
  } finally {
    canvas.width = canvas.height = 0;
  }
  if (!encoded || encoded.type !== outputType) throw new Error('This browser cannot export the selected format.');
  const smaller = encoded.size < file.size;
  const output = smaller || converting ? encoded : file;
  const target = output === file ? source : localUrl(output);
  const row = document.querySelector('#result').content.cloneNode(true);
  row.querySelector('h2').textContent = file.name;
  const bytes = size => size.toLocaleString() + ' bytes';
  row.querySelector('.sizes').textContent = smaller
    ? bytes(file.size) + ' → ' + bytes(output.size) + ' · ' + (100 * (1 - output.size / file.size)).toFixed(1) + '% smaller'
    : converting ? bytes(file.size) + ' → ' + bytes(output.size) + ' · ' + format.value.toUpperCase() + ' export' : 'Original kept at ' + bytes(file.size) + ' because it is already smaller or equal.';
  const images = row.querySelectorAll('img');
  images[0].src = source;
  images[1].src = target;
  const toggle = row.querySelector('.switch-view');
  const pair = row.querySelector('.pair');
  toggle.onclick = () => {
    const panes = pair.querySelectorAll('figure div');
    const showingExport = pair.classList.contains('export-view');
    const current = panes[Number(showingExport)];
    const next = panes[Number(!showingExport)];
    const {scrollTop, scrollLeft} = current;
    pair.classList.toggle('export-view');
    next.scrollTo(scrollLeft, scrollTop);
    toggle.textContent = showingExport ? 'Show compressed' : 'Show original';
  };
  row.querySelector('select').onchange = event => {
    for (const preview of images) preview.style.width = Number(event.target.value) * 100 + '%';
  };
  const link = row.querySelector('.save');
  link.href = target;
  link.download = converting ? file.name.replace(/\.[^.]+$/, '') + '.' + (format.value === 'jpeg' ? 'jpg' : format.value) : file.name;
  results.append(row);
}

async function processBatch(files) {
  if (busy || !files.length) return;
  const converting = format.value !== 'original';
  const limit = converting ? 3 : 20;
  const key = converting ? 'pf-web-free-webp' : 'pf-web-free-original';
  let used = Number(sessionStorage.getItem(key)) || 0;
  if (files.length > limit - used) {
    status.textContent = 'Remaining this session: ' + (limit - used) + (converting ? ' conversions.' : ' compressions.');
    return;
  }
  busy = true;
  picker.disabled = true;
  format.disabled = true;
  document.querySelector('#matte-color').disabled = true;
  let completed = 0;
  try {
    const previousRows = Array.from(results.children);
    const previousUrls = urls.splice(0);
    for (const [index, file] of files.entries()) {
      status.textContent = 'Compressing image ' + (index + 1) + ' of ' + files.length;
      try {
        await compress(file);
        completed++;
        if (completed === 1) {
          previousRows.forEach(node => node.remove());
          previousUrls.forEach(url => URL.revokeObjectURL(url));
        }
        sessionStorage.setItem(key, String(++used));
        showAllowance();
      } catch (error) {
        const note = document.createElement('p');
        note.textContent = file.name + ' — ' + error.message;
        results.append(note);
      }
    }
    if (!completed) urls.push(...previousUrls);
    status.textContent = completed + ' of ' + files.length + ' images ready.';
  } finally {
    busy = false;
    picker.disabled = false;
    format.disabled = false;
    document.querySelector('#matte-color').disabled = false;
  }
}

picker.onchange = () => {
  const files = Array.from(picker.files);
  picker.value = '';
  processBatch(files);
};
drop.ondragover = event => { event.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = event => {
  event.preventDefault();
  drop.classList.remove('over');
  processBatch(Array.from(event.dataTransfer.files));
};
