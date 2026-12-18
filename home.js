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
