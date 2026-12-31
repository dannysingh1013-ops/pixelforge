// ============ RENDER DOWNLOAD CARDS ============
const ICONS = {
  win: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.9-1.801"/></svg>',
  mac: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>'
};

function renderDownloads() {
  const grid = document.getElementById('dl-grid');
  if (!grid) return;
  grid.innerHTML = PF_CONFIG.downloads.map(d => `
    <article class="dl-card">
      <div class="dl-head">
        <div class="dl-icon ${d.icon}">${ICONS[d.icon] || ''}</div>
        <div class="dl-title-wrap">
          <div class="dl-platform">${d.platform}</div>
          <span class="dl-version">v${d.version || PF_CONFIG.version}</span>
        </div>
        <span class="dl-badge">${d.badge}</span>
      </div>
      <p class="dl-desc">${d.desc}</p>
      ${d.note ? `<div class="dl-warn">${d.note}</div>` : ''}
      <div class="dl-req">
        <h5>System requirements</h5>
        <ul>${d.req.map(r => `<li>${r}</li>`).join('')}</ul>
      </div>
      <div class="dl-meta">
        <span>📦 ${d.size}</span>
        <span>${PF_CONFIG.releasePending ? 'Awaiting release' : 'SHA-256 ✓'}</span>
      </div>
      <a href="${d.url}" class="dl-btn" rel="noopener">${PF_CONFIG.releasePending ? 'v' + PF_CONFIG.version + ' — coming soon' : '↓ ' + d.cta}</a>
    </article>
  `).join('');
}

// ============ SHA-256 COPY TO CLIPBOARD ============
function fallbackCopy(text, el, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) {}
  document.body.removeChild(ta);
}

// Event delegation so handlers work no matter when the rows are rendered
document.querySelector('.sha-panel').addEventListener('click', e => {
  const btn = e.target.closest('.sha-copy');
  if (!btn) return;
  const hash = btn.closest('.sha-row').dataset.hash;
  const done = () => {
    btn.textContent = 'Copied ✓';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(hash).then(done).catch(() => fallbackCopy(hash, btn, done));
  } else {
    fallbackCopy(hash, btn, done);
  }
});

function renderChecksums() {
  const rows = document.getElementById('sha-rows');
  if (!rows) return;
  if (PF_CONFIG.releasePending) {
    rows.textContent = 'Verified checksums will be available when v' + PF_CONFIG.version + ' installers are published.';
    const status = document.querySelector('.sha-head .ok');
    if (status) status.textContent = 'Awaiting release';
    return;
  }
  rows.innerHTML = PF_CONFIG.downloads.map(d => `
    <div class="sha-row" data-hash="${d.sha256}">
      <div class="sha-file">${d.file}</div>
      <div class="sha-hash">${d.sha256}</div>
      <button type="button" class="sha-copy" aria-label="Copy checksum for ${d.file}">Copy</button>
    </div>
  `).join('');
}

// ============ LIVE CHECKSUMS FROM GITHUB RELEASES ============
// Pulls the current release's asset sizes + SHA-256 digests from the GitHub
// Releases API so the checksum panel (and download sizes) never go stale.
// Falls back to the static PF_CONFIG values above if the fetch fails.
function formatSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MiB` : `${mb.toFixed(1)} MiB`;
}

async function refreshChecksumsFromGitHub() {
  if (PF_CONFIG.releasePending) return;
  try {
    const repo = PF_CONFIG.downloads[0].url.split('/releases/')[0].replace('https://github.com/', '');
    const tag = PF_CONFIG.releaseTag;
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
      headers: { 'Accept': 'application/vnd.github+json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return;
    const rel = await res.json();
    const assets = new Map((rel.assets || []).map(a => [a.name, a]));
    let changed = false;
    for (const d of PF_CONFIG.downloads) {
      const a = assets.get(d.file);
      if (!a) continue;
      const digest = (a.digest || '').replace(/^sha256:/, '');
      if (digest) { d.sha256 = digest; changed = true; }
      if (a.size) { d.size = formatSize(a.size); changed = true; }
    }
    if (!changed) return;
    renderChecksums();
    renderDownloads();
    const ok = document.querySelector('.sha-head .ok');
    if (ok) ok.textContent = 'Release checksums';
  } catch (e) { /* keep static values */ }
}

renderChecksums();
if (!['127.0.0.1','localhost'].includes(location.hostname)) refreshChecksumsFromGitHub();
renderDownloads();
