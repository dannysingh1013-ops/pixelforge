const fromPricing = new URLSearchParams(location.search).get('from') === 'pricing';
const fromPress = new URLSearchParams(location.search).get('from') === 'pixelpress';
if (fromPress) {
  document.querySelector('#sign-in-title').textContent = 'Sign in to PixelPress';
  document.querySelector('.intro').textContent = 'Manage your image allowance and billing.';
  const back = document.querySelector('.secondary');
  back.href = '/compress#web-pro';
  back.textContent = 'Back to PixelPress';
}
if (fromPricing) {
  document.querySelector('#sign-in-title').textContent = 'Sign in to PixelForge';
  document.querySelector('.intro').textContent = 'Continue to your plan and Razorpay test checkout.';
  const back = document.querySelector('.secondary');
  back.href = '/pricing';
  back.textContent = 'Back to plans';
}
const googleSlot = document.getElementById('google-sign-in');
const demo = document.getElementById('demo-sign-in');
const status = document.getElementById('auth-status');
let submitting = false;

function returnToSite(user) {
  try {
    localStorage.setItem('pf_user', JSON.stringify(user));
  } catch {
    // The site can still recover the account from its session cookie.
  }
  location.replace(fromPress ? '/compress#web-pro' : fromPricing ? '/pricing?resume=1' : '/pricing');
}

async function signIn(credential) {
  if (!credential || submitting) return;
  submitting = true;
  demo.disabled = true;
  status.textContent = 'Signing in…';

  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential })
    });
    const data = await response.json();
    if (!response.ok || !data.success || !data.user) {
      status.textContent = data.message || 'Sign-in failed. Please try again.';
      return;
    }
    const session = await fetch('/api/usage', {cache:'no-store'}).then(r => r.json());
    if (!session.authenticated) {
      status.textContent = 'Allow site cookies and try signing in again.';
      return;
    }
    returnToSite(data.user);
  } catch {
    status.textContent = 'Could not reach the sign-in service. Please try again.';
  } finally {
    submitting = false;
    demo.disabled = false;
  }
}

function renderGoogleSignIn(clientId) {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  const showError = () => { status.textContent = 'Google sign-in could not load. Refresh to try again.'; };
  script.addEventListener('error', showError, { once: true });
  script.addEventListener('load', () => {
    const googleIdentity = window.google?.accounts?.id;
    if (!googleIdentity) {
      showError();
      return;
    }

    googleIdentity.initialize({
      client_id: clientId,
      callback: response => signIn(response.credential)
    });
    let lastWidth;
    const resize = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      if (!width || width === lastWidth) return;
      lastWidth = width;
      googleSlot.replaceChildren();
      googleIdentity.renderButton(googleSlot, { width: String(width), size: 'large', shape: 'rectangular', text: 'continue_with' });
    });
    resize.observe(googleSlot);
    status.textContent = '';
  }, { once: true });
  document.head.append(script);
}

async function initSignIn() {
  try {
    const response = await fetch('/api/usage', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error('Could not load sign-in');
    if (data.authenticated && data.user) {
      returnToSite(data.user);
    } else if (data.googleClientId) {
      renderGoogleSignIn(data.googleClientId);
    } else if (data.localDemo === true) {
      demo.hidden = false;
      demo.addEventListener('click', () => signIn('demo-local'));
      status.textContent = 'Local preview uses a temporary demo account.';
    } else {
      status.textContent = 'Account sign-in is currently unavailable.';
    }
  } catch {
    status.textContent = 'Could not load sign-in. Refresh to try again.';
  }
}

initSignIn();
