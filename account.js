
(() => {
  'use strict';

  const API = (window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');
  const KEY = 'owns_token';
  let token = localStorage.getItem(KEY) || '';
  let user = null;
  let mode = 'login';

  const style = document.createElement('style');
  style.textContent = `
    .owns-account-area{margin-left:auto;position:relative;display:flex;align-items:center}
    .owns-account-btn{border:1px solid #a987f5;background:linear-gradient(120deg,#a47af5,#7049c6);color:white;padding:10px 16px;border-radius:10px;font-weight:700;cursor:pointer;font-size:12px}
    .owns-avatar{width:42px;height:42px;border-radius:50%;border:2px solid #a987f5;background:linear-gradient(135deg,#a47af5,#51328f);color:white;font-weight:700;font-size:17px;cursor:pointer}
    .owns-dropdown{position:absolute;top:54px;right:0;width:190px;background:#15121e;border:1px solid #ffffff24;border-radius:13px;padding:8px;z-index:100;box-shadow:0 15px 40px #0009}
    .owns-dropdown button{display:block;width:100%;padding:12px;border:0;background:transparent;color:#eee;text-align:left;border-radius:8px;cursor:pointer;font-size:13px}
    .owns-dropdown button:hover{background:#ffffff12}
    .owns-modal{position:fixed;inset:0;background:#050409e8;backdrop-filter:blur(9px);z-index:9999;display:none;align-items:center;justify-content:center;padding:18px}
    .owns-modal.open{display:flex}
    .owns-box{position:relative;width:min(440px,100%);max-height:90vh;overflow:auto;background:#12101a;border:1px solid #a987f555;border-radius:18px;padding:28px;color:#f7f4ff;box-shadow:0 25px 90px #000b}
    .owns-box h2{margin:0 0 8px;font-size:24px}
    .owns-muted{color:#a49caf;font-size:13px;margin:0 0 20px}
    .owns-close{position:absolute;right:13px;top:12px;border:1px solid #ffffff22;background:#ffffff0a;color:white;border-radius:50%;width:32px;height:32px;cursor:pointer;font-size:19px}
    .owns-tabs{display:flex;gap:8px;margin:18px 0}
    .owns-tabs button,.owns-submit{flex:1;border:1px solid #ffffff22;border-radius:9px;padding:11px;background:#ffffff09;color:white;cursor:pointer}
    .owns-tabs button.active,.owns-submit{background:linear-gradient(110deg,#a77aff,#7548d8);border-color:#a77aff}
    .owns-field{display:block;margin:13px 0;color:#ddd;font-size:13px}
    .owns-field input{display:block;width:100%;margin-top:7px;padding:13px;border:1px solid #494154;border-radius:9px;background:#090910;color:white;outline:none}
    .owns-field input:focus{border-color:#a987f5}
    .owns-submit{width:100%;font-weight:700;margin-top:10px}
    .owns-message{font-size:12px;margin-top:13px;color:#c9b7ff;overflow-wrap:anywhere}
    .owns-message.error{color:#ff8799}
    .owns-order{padding:14px 0;border-bottom:1px solid #ffffff18;font-size:13px}
    .owns-order p{margin:6px 0;color:#aaa4b5}
    .owns-order a{color:#c4a7ff}
    .owns-empty{padding:20px 0;color:#aaa4b5;font-size:13px}
    @media(max-width:600px){.owns-account-btn{padding:8px 10px;font-size:10px}.owns-avatar{width:36px;height:36px}.owns-box{padding:23px 18px}}
  `;
  document.head.append(style);

  const area = document.createElement('div');
  area.className = 'owns-account-area';

  const header = document.querySelector('.nav, .nav-inner');
  if (header) header.append(area);

  const modal = document.createElement('div');
  modal.className = 'owns-modal';
  modal.innerHTML = `
    <section class="owns-box">
      <button class="owns-close" type="button" aria-label="Close">×</button>
      <div id="ownsModalContent"></div>
    </section>
  `;
  document.body.append(modal);

  const content = modal.querySelector('#ownsModalContent');
  const closeButton = modal.querySelector('.owns-close');

  function showModal() {
    modal.classList.add('open');
  }

  function closeModal() {
    modal.classList.remove('open');
  }

  closeButton.addEventListener('click', closeModal);
  modal.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  async function request(path, options = {}) {
    if (!API) throw new Error('API address is missing in config.js');

    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(API + path, {
      ...options,
      headers,
      credentials: 'omit',
      cache: 'no-store'
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  function setMessage(message, isError = false) {
    const box = content.querySelector('.owns-message');
    if (!box) return;
    box.textContent = message;
    box.classList.toggle('error', isError);
  }

  function renderButton() {
    area.innerHTML = '';

    if (!user) {
      const button = document.createElement('button');
      button.className = 'owns-account-btn';
      button.textContent = 'Login / Sign Up';
      button.onclick = () => openAuth('login');
      area.append(button);
      return;
    }

    const avatar = document.createElement('button');
    avatar.className = 'owns-avatar';
    avatar.type = 'button';
    avatar.title = user.username;
    avatar.textContent = (user.username || 'U').charAt(0).toUpperCase();

    const dropdown = document.createElement('div');
    dropdown.className = 'owns-dropdown';
    dropdown.hidden = true;
    dropdown.innerHTML = `
      <button type="button" data-action="orders">My Orders</button>
      <button type="button" data-action="logout">Sign Out</button>
    `;

    avatar.onclick = () => {
      dropdown.hidden = !dropdown.hidden;
    };

    dropdown.querySelector('[data-action="orders"]').onclick = () => {
      dropdown.hidden = true;
      showOrders();
    };

    dropdown.querySelector('[data-action="logout"]').onclick = logout;

    area.append(avatar, dropdown);
  }

  function openAuth(nextMode = 'login') {
    mode = nextMode;
    renderAuth();
    showModal();
  }

  function renderAuth() {
    content.innerHTML = `
      <h2>OWNS Account</h2>
      <p class="owns-muted">Sign in or create your account to manage your orders.</p>
      <div class="owns-tabs">
        <button type="button" id="ownsLoginTab" class="${mode === 'login' ? 'active' : ''}">Login</button>
        <button type="button" id="ownsRegisterTab" class="${mode === 'register' ? 'active' : ''}">Sign Up</button>
      </div>
      <form id="ownsAuthForm">
        <label class="owns-field">Username
          <input name="username" minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" autocomplete="username" required>
        </label>
        <label class="owns-field">Password
          <input name="password" type="password" minlength="8" maxlength="72" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required>
        </label>
        ${mode === 'register' ? `
          <label class="owns-field">Confirm Password
            <input name="confirm" type="password" minlength="8" maxlength="72" autocomplete="new-password" required>
          </label>
        ` : ''}
        <button class="owns-submit" type="submit">${mode === 'login' ? 'Login' : 'Create Account'}</button>
      </form>
      <div class="owns-message" aria-live="polite"></div>
    `;

    content.querySelector('#ownsLoginTab').onclick = () => openAuth('login');
    content.querySelector('#ownsRegisterTab').onclick = () => openAuth('register');

    content.querySelector('#ownsAuthForm').onsubmit = async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const button = form.querySelector('.owns-submit');
      const username = form.elements.username.value.trim();
      const password = form.elements.password.value;

      if (mode === 'register' && password !== form.elements.confirm.value) {
        setMessage('Passwords do not match.', true);
        return;
      }

      button.disabled = true;
      button.textContent = 'Please wait...';

      try {
        const result = await request(
          mode === 'register' ? '/api/auth/register' : '/api/auth/login',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
          }
        );

        token = result.token;
        user = result.user;
        localStorage.setItem(KEY, token);

        renderButton();
        window.dispatchEvent(new CustomEvent('owns:authchange', {
          detail: { token, user }
        }));

        closeModal();
      } catch (error) {
        setMessage(error.message, true);
        button.disabled = false;
        button.textContent = mode === 'login' ? 'Login' : 'Create Account';
      }
    };
  }

  async function showOrders() {
    showModal();
    content.innerHTML = `
      <h2>My Orders</h2>
      <p class="owns-muted">Your OWNS purchases and order status.</p>
      <div class="owns-empty">Loading orders...</div>
    `;

    try {
      const data = await request('/api/me/orders');
      content.innerHTML = `
        <h2>My Orders</h2>
        <p class="owns-muted">Your OWNS purchases and order status.</p>
        <div id="ownsOrdersList"></div>
      `;

      const list = content.querySelector('#ownsOrdersList');

      if (!data.orders?.length) {
        list.innerHTML = '<div class="owns-empty">You have no orders yet.</div>';
        return;
      }

      for (const order of data.orders) {
        const item = document.createElement('article');
        item.className = 'owns-order';

        const status = {
          pending: 'Waiting for payment review',
          approved: 'Approved',
          rejected: 'Rejected'
        }[order.status] || order.status;

        const title = document.createElement('strong');
        title.textContent = `Rob Run · ${order.plan_name}`;

        const details = document.createElement('p');
        details.textContent =
          `${order.amount} SAR · ${new Date(order.created_at).toLocaleString()}`;

        const state = document.createElement('p');
        state.textContent = `Status: ${status}`;

        item.append(title, details, state);

        if (order.status === 'approved') {
          const license = document.createElement('p');
          license.textContent = `License: ${order.license_key || '—'}`;
          item.append(license);

          if (order.download_url) {
            const link = document.createElement('a');
            link.href = order.download_url;
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = 'Download Launcher';
            item.append(link);
          }

          if (order.youtube_url) {
            const guide = document.createElement('a');
            guide.href = order.youtube_url;
            guide.target = '_blank';
            guide.rel = 'noopener';
            guide.textContent = 'Watch guide';
            item.append(guide);
          }

          if (order.expires_at) {
            const expiry = document.createElement('p');
            expiry.textContent =
              `Expires: ${new Date(order.expires_at).toLocaleString()}`;
            item.append(expiry);
          }
        }

        list.append(item);
      }
    } catch (error) {
      content.innerHTML = `
        <h2>My Orders</h2>
        <p class="owns-message error">${error.message}</p>
      `;
    }
  }

  function logout() {
    token = '';
    user = null;
    localStorage.removeItem(KEY);
    renderButton();
    closeModal();

    window.dispatchEvent(new CustomEvent('owns:authchange', {
      detail: { token: '', user: null }
    }));
  }

  async function init() {
    if (!token) {
      renderButton();
      return;
    }

    try {
      const result = await request('/api/me');
      user = result.user;
    } catch {
      token = '';
      user = null;
      localStorage.removeItem(KEY);
    }

    renderButton();
  }

  window.OWNS_ACCOUNT = {
    open: openAuth,
    openOrders: showOrders,
    getToken: () => token,
    getUser: () => user
  };

  window.addEventListener('owns:open-auth', () => openAuth('login'));

  init();
})();
