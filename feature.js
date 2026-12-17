const compare = document.querySelector('.compare');
if (compare) {
  const slider = compare.querySelector('input');
  const split = () => compare.style.setProperty('--split', slider.value + '%');
  slider.addEventListener('input', split);
  split();
}

function selectOption(button) {
  for (const option of button.parentElement.children) {
    option.setAttribute('aria-pressed', String(option === button));
  }
}
for (const button of document.querySelectorAll('.scales button')) {
  button.onclick = () => {
    selectOption(button);
    const scale = Number(button.dataset.scale);
    const file = '/media/features/up' + scale + '.png';
    compare.querySelector('.result').src = file;
    compare.querySelector('span + span').textContent = scale + '× · ' + scale * 288 + ' px';
    document.querySelector('.sample a').href = file;
  };
}
for (const button of document.querySelectorAll('.tool-list button')) {
  button.onclick = () => {
    selectOption(button);
    const figure = document.querySelector('.tool-layout figure');
    const image = figure.querySelector('img');
    image.src = figure.querySelector('a').href = button.dataset.image;
    image.alt = button.textContent + ' workspace';
    figure.querySelector('h3').textContent = button.textContent;
    figure.querySelector('p').textContent = button.dataset.copy;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      figure.animate([{opacity:.45, transform:'translateY(6px)'},{opacity:1, transform:'none'}], {duration:260});
    }
  };
}
