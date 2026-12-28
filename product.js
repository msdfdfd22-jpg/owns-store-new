
 // OWNS checkout client — OWNS username/password accounts.
(() => {
  const API = (window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');

  let selectedPrice = 24;
  let selectedName = '1 day';
  let quantity = 1;
  let token = sessionStorage.getItem('owns_token') || '';

  const $ = id => document.getElementById(id);
  const priceValue = $('priceValue');

  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const notice = (message, type = 'info') => {
    let box = $('ownsNotice');

    if (!box) {
      box = document.createElement('div');
      box.id = 'ownsNotice';
      box.className = 'owns-notice';
      document.querySelector('.product-copy').append(box);
    }

    box.textContent = message;
    box.dataset.type = type;
    box.hidden = false;
  };

  const api = async (path, options = {}) => {
    if (!API) {
      throw new Error('The OWNS API address has not been configured yet.');
    }

    const headers = { ...(options.headers || {}) };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(API + path, {
      ...options,
      headers,
      credentials: 'omit',
      cache: 'no-store'
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Request failed.');
    }

    return data;
  };

  const style = document.createElement('style');

  style.textContent = `
    .owns-notice {
      margin:14px 0;
      padding:13px 16px;
      border:1px solid #5b42a5;
      border-radius:12px;
      background:#171326;
      color:#eee;
      font-size:14px
    }

    .owns-notice[data-type=error] {
      border-color:#a84358;
      background:#28141b
    }

    .owns-panel {
      margin:18px 0;
      padding:20px;
      border:1px solid #393044;
      border-radius:16px;
      background:#100f18;
      color:#f7f4ff
    }

    .owns-panel h3 {
      margin:0 0 14px
    }

    .owns-panel input,
    .owns-panel button {
      font:inherit
    }

    .owns-panel input[type=text],
    .owns-panel input[type=password],
    .owns-panel input[type=file] {
      display:block;
      width:100%;
      box-sizing:border-box;
      margin:8px 0 14px;
      padding:12px;
      border:1px solid #494154;
      border-radius:10px;
      background:#090910;
      color:#fff
    }

    .owns-panel input:focus {
      outline:none;
      border-color:#9564ed
    }

    .owns-panel button {
      padding:12px 18px;
      border:0;
      border-radius:10px;
      background:#8656e8;
      color:white;
      cursor:pointer
    }

    .owns-panel button:disabled {
      opacity:.6;
      cursor:not-allowed
    }

    .owns-panel .order {
      padding:12px 0;
      border-top:1px solid #30283d
    }

    .owns-panel small {
      color:#b8afc8
    }

    .owns-panel .owns-auth-tabs {
      display:flex;
      gap:10px;
      margin:15px 0
    }

    .owns-panel .owns-auth-tabs button {
      flex:1;
      background:#211b2d;
      border:1px solid #494154
    }

    .owns-panel .owns-auth-tabs button.active {
      background:#8656e8;
      border-color:#8656e8
    }

    .owns-panel label {
      display:block;
      margin:12px 0;
      font-size:14px
    }

    .owns-panel a {
      color:#b99aff;
      overflow-wrap:anywhere
    }

    .owns-hidden {
      display:none!important
    }
  `;

  document.head.append(style);

  const panel = document.createElement('section');
  panel.id = 'ownsAccount';
  panel.className = 'owns-panel';

  document.querySelector('.product-copy').append(panel);

  // Login and registration screen
  function renderSignedOut(mode = 'login') {
    token = '';
    window.OWNS_USER = null;

    panel.innerHTML = `
      <h3>OWNS Account</h3>

      <p>Create an account or sign in to purchase and track your orders.</p>

      <div class="owns-auth-tabs">
        <button type="button" id="ownsLoginTab"
          class="${mode === 'login' ? 'active' : ''}">
          Sign In
        </button>

        <button type="button" id="ownsRegisterTab"
          class="${mode === 'register' ? 'active' : ''}">
          Create Account
        </button>
      </div>

      <form id="ownsAuthForm">

        <label>
          Username
          <input
            id="ownsUsername"
            type="text"
            minlength="3"
            maxlength="24"
            pattern="[A-Za-z0-9_]{3,24}"
            autocomplete="username"
            placeholder="Your username"
            required
          >
        </label>

        <label>
          Password
          <input
            id="ownsPassword"
            type="password"
            minlength="8"
            maxlength="72"
            autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"
            placeholder="Your password"
            required
          >
        </label>

        ${mode === 'register' ? `
          <label>
            Confirm Password
            <input
              id="ownsConfirmPassword"
              type="password"
              minlength="8"
              maxlength="72"
              autocomplete="new-password"
              placeholder="Confirm your password"
              required
            >
          </label>
        ` : ''}

        <button id="ownsAuthSubmit" type="submit">
          ${mode === 'login' ? 'Sign In' : 'Create Account'}
        </button>

      </form>

      <small>
        No email or phone number required.
      </small>
    `;

    $('ownsLoginTab').onclick = () => renderSignedOut('login');
    $('ownsRegisterTab').onclick = () => renderSignedOut('register');

    $('ownsAuthForm').onsubmit = async e => {
      e.preventDefault();

      if (!API) {
        notice('Configure API_BASE_URL in config.js first.', 'error');
        return;
      }

      const username = $('ownsUsername').value.trim();
      const password = $('ownsPassword').value;
      const isRegister = mode === 'register';

      if (isRegister && password !== $('ownsConfirmPassword').value) {
        notice('Passwords do not match.', 'error');
        return;
      }

      const button = $('ownsAuthSubmit');
      button.disabled = true;
      button.textContent = 'Please wait…';

      try {
        const result = await api(
          isRegister ? '/api/auth/register' : '/api/auth/login',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
          }
        );

        token = result.token;
        sessionStorage.setItem('owns_token', token);
        window.OWNS_USER = result.user;

        renderCheckout();

        notice(
          isRegister
            ? 'Your OWNS account has been created successfully.'
            : 'Welcome back! You are now signed in.',
          'success'
        );

      } catch (error) {
        notice(error.message, 'error');
        button.disabled = false;
        button.textContent = isRegister ? 'Create Account' : 'Sign In';
      }
    };
  }

  // Load customer orders
  async function loadOrders() {
    let list = $('ownsOrders');

    if (!list) {
      list = document.createElement('div');
      list.id = 'ownsOrders';

      const logout = $('ownsLogout');
      panel.insertBefore(list, logout || null);
    }

    list.innerHTML = '<p>Loading orders…</p>';

    const data = await api('/api/me/orders');

    list.innerHTML = '';

    if (!data.orders.length) {
      list.innerHTML = '<p>No orders yet. Choose a plan above to get started.</p>';
    }

    for (const o of data.orders) {
      const item = document.createElement('div');
      item.className = 'order';

      const status = {
        pending: 'Waiting for payment review',
        approved: 'Approved',
        rejected: 'Rejected'
      }[o.status] || o.status;

      item.innerHTML = `
        <b>Rob Run · ${escapeHtml(o.plan_name)}</b>
        <br>
        <small>
          ${escapeHtml(o.amount)} SAR ·
          ${new Date(o.created_at).toLocaleString()}
        </small>
        <p>Status: <b>${escapeHtml(status)}</b></p>
      `;

      if (o.status === 'approved') {
        const key = document.createElement('p');
        key.textContent = `License: ${o.license_key || '—'}`;
        item.append(key);

        if (o.download_url) {
          const a = document.createElement('a');
          a.href = o.download_url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = 'Download Launcher';
          item.append(a);
        }

        if (o.youtube_url) {
          const a = document.createElement('a');
          a.href = o.youtube_url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = ' · Watch guide';
          item.append(a);
        }

        if (o.expires_at) {
          const p = document.createElement('p');
          p.textContent =
            `Subscription expires: ${new Date(o.expires_at).toLocaleString()}`;
          item.append(p);
        }
      }

      list.append(item);
    }

    $('ownsLogout').onclick = () => {
      token = '';
      sessionStorage.removeItem('owns_token');
      renderSignedOut();
      notice('Signed out successfully.');
    };
  }

  // Checkout screen
  function renderCheckout() {
    panel.innerHTML = `
      <h3>Complete your order</h3>

      <p>
        Signed in as
        <b>${escapeHtml(window.OWNS_USER?.username || 'OWNS user')}</b>
      </p>

      <div class="order">
        <b>Bank transfer details</b>

        <p>${escapeHtml(window.OWNS_CONFIG?.BANK_NAME || 'Bank details not configured')}</p>

        <p>
          Account name:
          ${escapeHtml(window.OWNS_CONFIG?.BANK_ACCOUNT_NAME || 'Not configured')}
        </p>

        <p>
          IBAN:
          <b>${escapeHtml(window.OWNS_CONFIG?.BANK_IBAN || 'Not configured')}</b>
        </p>
      </div>

      <form id="ownsOrderForm">

        <label>
          Full name
          <input
            name="full_name"
            type="text"
            minlength="3"
            maxlength="100"
            required
            placeholder="Your full name"
          >
        </label>

        <label>
          Bank transfer receipt
          <input
            name="receipt"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            required
          >
        </label>

        <small>
          Transfer the exact amount shown, then upload the receipt.
          Orders are activated only after manual payment review.
        </small>

        <p>
          <b id="ownsTotal">${selectedPrice * quantity} SAR</b>
        </p>

        <button type="submit">Submit order</button>

      </form>

      <h3>My Orders</h3>

      <div id="ownsOrders"></div>

      <button id="ownsLogout" type="button">Sign out</button>
    `;

    $('ownsLogout').onclick = () => {
      token = '';
      sessionStorage.removeItem('owns_token');
      renderSignedOut();
    };

    $('ownsOrderForm').onsubmit = async e => {
      e.preventDefault();

      const button = e.submitter;
      button.disabled = true;
      button.textContent = 'Submitting…';

      try {
        const fd = new FormData(e.currentTarget);

        fd.append('plan_name', selectedName);
        fd.append('quantity', String(quantity));

        await api('/api/orders', {
          method: 'POST',
          body: fd
        });

        notice(
          'Your order was submitted. Track its status below.',
          'success'
        );

        e.currentTarget.reset();

        await loadOrders();

      } catch (error) {
        notice(error.message, 'error');
        button.disabled = false;
        button.textContent = 'Submit order';
      }
    };

    loadOrders().catch(error => notice(error.message, 'error'));
  }

  // Initialize account
  async function init() {
    if (!token) {
      renderSignedOut();
      return;
    }

    try {
      const me = await api('/api/me');

      window.OWNS_USER = me.user;
      renderCheckout();

    } catch {
      token = '';
      sessionStorage.removeItem('owns_token');
      renderSignedOut();
      notice('Your session expired. Sign in again.', 'error');
    }
  }

  // Product plan selection
  document.querySelectorAll('.plan:not(.unavailable)').forEach(plan => {
    plan.addEventListener('click', () => {
      document.querySelectorAll('.plan').forEach(p => {
        p.classList.remove('selected');
      });

      plan.classList.add('selected');

      selectedPrice = Number(plan.dataset.price);
      selectedName = plan.dataset.name;

      priceValue.textContent = selectedPrice + ' SAR';

      const total = $('ownsTotal');

      if (total) {
        total.textContent = (selectedPrice * quantity) + ' SAR';
      }
    });
  });

  // Quantity controls
  const quantityText = $('quantity');

  $('minus').addEventListener('click', () => {
    quantity = Math.max(1, quantity - 1);
    quantityText.textContent = quantity;

    const total = $('ownsTotal');

    if (total) {
      total.textContent = (selectedPrice * quantity) + ' SAR';
    }
  });

  $('plus').addEventListener('click', () => {
    quantity = Math.min(99, quantity + 1);
    quantityText.textContent = quantity;

    const total = $('ownsTotal');

    if (total) {
      total.textContent = (selectedPrice * quantity) + ' SAR';
    }
  });

  // Buy buttons
  $('buyNow').addEventListener('click', () => {
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });

    if (!token) {
      notice('Sign in or create an OWNS account to continue.');
    } else {
      renderCheckout();
    }
  });

  $('addCart').addEventListener('click', () => {
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });

    if (!token) {
      notice('Sign in or create an OWNS account to continue.');
    } else {
      renderCheckout();
    }
  });

  init();

  // Refresh order status
  window.setInterval(() => {
    if (
      token &&
      document.visibilityState === 'visible' &&
      $('ownsOrders')
    ) {
      loadOrders().catch(() => {});
    }
  }, 15000);
})();

// Smooth entrance/reveal and same-site page transitions.
const revealTargets = document.querySelectorAll(
  '.product-copy,.hero-visual,.gallery-wrap,.details,footer'
);

revealTargets.forEach((el, i) => {
  el.classList.add('product-reveal');
  el.style.setProperty('--delay', `${i * 90}ms`);
});

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('shown');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: .12 });

  revealTargets.forEach(el => observer.observe(el));
} else {
  revealTargets.forEach(el => el.classList.add('shown'));
}

document.querySelectorAll('a[href]').forEach(link => {
  const href = link.getAttribute('href');

  if (
    !href ||
    href.startsWith('#') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:') ||
    link.target === '_blank'
  ) return;

  link.addEventListener('click', event => {
    const target = new URL(link.href, location.href);

    if (target.origin !== location.origin) return;

    event.preventDefault();
    document.body.classList.add('page-leaving');

    window.setTimeout(() => {
      location.href = link.href;
    }, 220);
  });
});
