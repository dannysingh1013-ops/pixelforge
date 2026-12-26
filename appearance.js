(() => {
  const root = document.documentElement;
  const key = 'pf-theme';
  try { root.classList.toggle('pf-light', localStorage.getItem(key) === 'light'); } catch {}
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'pf-appearance';
    const slot = document.querySelector('.pf-bar, .topbar, .title-toolbar, body > header');
    if (slot) slot.append(button);
    else document.body.append(button);
    const meta = document.querySelector('meta[name="theme-color"]');
    const dark = meta?.content;
    function render() {
      const light = root.classList.contains('pf-light');
      button.title = light ? 'Switch to dark mode' : 'Switch to light mode';
      button.setAttribute('aria-label', button.title);
      if (meta) meta.content = light ? '#ffffff' : dark;
      button.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        (light ? '<path d="M21 13A9 9 0 0 1 11 3a7 7 0 0 0 10 10Z"/>' :
          '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>') + '</svg>';
    }
    button.onclick = () => {
      const light = root.classList.toggle('pf-light');
      window.dispatchEvent(new Event("pf-theme-change"));
      try { localStorage.setItem(key, light ? 'light' : 'dark'); } catch {}
      render();
    };
    render();
  });
})();
