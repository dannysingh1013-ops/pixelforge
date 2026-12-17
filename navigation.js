(() => {
  const nav = document.querySelector('.pf-nav');
  const toggle = nav.querySelector('.pf-toggle');
  const pages = nav.querySelector('.pf-pages');
  const more = nav.querySelector('.pf-more');
  const mobile = matchMedia('(max-width:1180px)');
  function open(state) {
    pages.classList.toggle('visible', state);
    toggle.setAttribute('aria-expanded', String(state));
    toggle.textContent = state ? '×' : '☰';
  }
  function layout() {
    open(false);
    if (mobile.matches) toggle.after(pages);
    else nav.querySelector('.pf-offer').before(pages);
    nav.querySelector(mobile.matches ? '.pf-mobile' : '.pf-offer').append(more);
  }
  for (const link of nav.querySelectorAll('a')) {
    if (link.pathname === location.pathname && !link.hash) link.setAttribute('aria-current','page');
  }
  layout();
  mobile.addEventListener('change', layout);
  toggle.onclick = () => open(!pages.classList.contains('visible'));
  document.addEventListener('click', e => {
    if (!nav.contains(e.target) || e.target.closest('a')) open(false);
  });
  nav.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      open(false);
      if (mobile.matches) toggle.focus();
      else nav.querySelector('.pf-brand').focus();
    }
  });
})();
