
(() => {
  'use strict';

  const API = (window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');

  let selectedPrice = 24;
  let selectedName = '1 day';
  let quantity = 1;
  let token = localStorage.getItem('owns_token') || '';
  let currentUser = null;
  let panel = null;
  let productInfoPanel = null;

  const $ = id => document.getElementById(id);

  const escapeHtml = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));

  function getToken() {
    return window.OWNS_ACCOUNT?.getToken?.() ||
      localStorage.getItem('owns_token') || '';
  }

  function notice(message, type = 'info') {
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
  }

  const styles = document.createElement('style');

  styles.textContent = `
    .owns-notice {
      margin: 14px 0;
      padding: 13px 16px;
      border: 1px solid #5b42a5;
      border-radius: 12px;
      background: #171326;
      color: #eee;
      font-size: 14px;
    }

    .owns-notice[data-type="error"] {
      border-color: #a84358;
      background: #28141b;
    }

    .owns-notice[data-type="success"] {
      border-color: #368b62;
      background: #12251c;
    }

    .owns-panel {
      margin: 20px 0;
      padding: 22px;
      border: 1px solid #393044;
      border-radius: 16px;
      background: #100f18;
      color: #f7f4ff;
    }

    .owns-panel h3 {
      margin: 0 0 15px;
    }

    .owns-panel input,
    .owns-panel button {
      font: inherit;
    }

    .owns-panel input[type="text"],
    .owns-panel input[type="file"] {
      display: block;
      box-sizing: border-box;
      width: 100%;
      margin: 8px 0 14px;
      padding: 12px;
      border: 1px solid #494154;
      border-radius: 10px;
      background: #090910;
      color: white;
    }

    .owns-panel input:focus {
      outline: none;
      border-color: #9564ed;
    }

    .owns-panel button {
      padding: 12px 18px;
      border: 0;
      border-radius: 10px;
      background: #8656e8;
      color: white;
      cursor: pointer;
    }

    .owns-panel button:disabled {
      opacity: .6;
      cursor: not-allowed;
    }

    .owns-panel label {
      display: block;
      margin: 14px 0;
      font-size: 14px;
    }

    .owns-panel small {
      color: #b8afc8;
    }

    .owns-panel .order {
      padding: 13px 0;
      border-top: 1px solid #30283d;
    }

    .owns-panel a {
      color: #b99aff;
      overflow-wrap: anywhere;
    }

    .owns-panel .owns-total {
      font-size: 19px;
      font-weight: bold;
      margin: 16px 0;
    }

    .owns-product-info {
      margin: 20px 0;
      padding: 20px;
      border: 1px solid #393044;
      border-radius: 16px;
      background: #100f18;
      color: #f7f4ff;
    }

    .owns-product-info h3 {
      margin: 0 0 16px;
    }

    .owns-product-status {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 18px;
    }

    .owns-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      border-radius: 30px;
      font-size: 13px;
      font-weight: 700;
      background: #183323;
      color: #69e49b;
      border: 1px solid #286543;
    }

    .owns-status-badge::before {
      content: '';
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
    }

    .owns-status-badge.unstable {
      background: #332817;
      color: #ffc36a;
      border-color: #765324;
    }

    .owns-status-badge.offline {
      background: #321a20;
      color: #ff7889;
      border-color: #783342;
    }

    .owns-product-updates {
      margin-top: 18px;
    }

    .owns-product-updates h4 {
      margin: 0 0 12px;
      font-size: 15px;
    }

    .owns-update-entry {
      padding: 13px 0;
      border-top: 1px solid #30283d;
    }

    .owns-update-entry b {
      display: block;
      margin-bottom: 6px;
    }

    .owns-update-entry p {
      margin: 5px 0;
      color: #d0c8dd;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: 14px;
    }

    .owns-update-entry small {
      color: #968ba7;
    }

    .owns-no-updates {
      color: #b8afc8;
      font-size: 14px;
    }
  `;

  document.head.append(styles);

  // Public product status and updates.
  function createProductInfoPanel() {
    if (productInfoPanel) return productInfoPanel;

    const container = document.querySelector('.product-copy');

    if (!container) return null;

    productInfoPanel = document.createElement('section');
    productInfoPanel.id = 'ownsProductInfo';
    productInfoPanel.className = 'owns-product-info';
    productInfoPanel.innerHTML = `
      <h3>Rob Run Status</h3>
      <div id="ownsPublicStatus">
        <small>Loading product status...</small>
      </div>
      <div class="owns-product-updates">
        <h4>Latest Updates</h4>
        <div id="ownsPublicUpdates">
          <small>Loading updates...</small>
        </div>
      </div>
    `;

    container.append(productInfoPanel);

    return productInfoPanel;
  }

  function formatDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleString();
  }

  async function loadPublicProductInfo() {
    createProductInfoPanel();

    if (!productInfoPanel || !API) return;

    const statusBox = $('ownsPublicStatus');
    const updatesBox = $('ownsPublicUpdates');

    try {
      const response = await fetch(`${API}/api/product`, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store'
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || 'Unable to load product information.');
      }

      const status = String(data.status || 'online').toLowerCase();

      const statusInfo = {
        online: {
          label: 'Online',
          className: ''
        },
        unstable: {
          label: 'Unstable',
          className: 'unstable'
        },
        offline: {
          label: 'Offline',
          className: 'offline'
        }
      };

      const currentStatus = statusInfo[status] || statusInfo.online;

      statusBox.innerHTML = `
        <div class="owns-product-status">
          <span class="owns-status-badge ${currentStatus.className}">
            ${currentStatus.label}
          </span>
          <small>
            ${data.updated_at
              ? `Last updated: ${escapeHtml(formatDate(data.updated_at))}`
              : 'Live product status'}
          </small>
        </div>
      `;

      const updates = Array.isArray(data.updates)
        ? data.updates
        : [];

      if (!updates.length) {
        updatesBox.innerHTML = `
          <p class="owns-no-updates">No updates published yet.</p>
        `;
        return;
      }

      updatesBox.innerHTML = updates.map(update => `
        <article class="owns-update-entry">
          <b>${escapeHtml(update.title)}</b>
          <p>${escapeHtml(update.description)}</p>
          <small>${escapeHtml(formatDate(update.created_at))}</small>
        </article>
      `).join('');

    } catch (error) {
      statusBox.innerHTML = `
        <small>Product status is temporarily unavailable.</small>
      `;

      updatesBox.innerHTML = `
        <p class="owns-no-updates">
          Updates are temporarily unavailable.
        </p>
      `;
    }
  }

  // Create an empty checkout container.
  // No old login or registration form is created here.
  function createPanel() {
    if (panel) return panel;

    panel = document.createElement('section');
    panel.id = 'ownsAccount';
    panel.className = 'owns-panel';
    panel.hidden = true;

    document.querySelector('.product-copy').append(panel);

    return panel;
  }

  async function api(path, options = {}) {
    if (!API) {
      throw new Error('OWNS API address is not configured.');
    }

    token = getToken();

    const headers = {
      ...(options.headers || {})
    };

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
  }

  // Ask the shared account system to open its login screen.
  function openLogin() {
    if (window.OWNS_ACCOUNT?.open) {
      window.OWNS_ACCOUNT.open('login');
      return;
    }

    notice('Please sign in from the account button on the homepage.', 'error');
  }

  // Verify the existing homepage account.
  async function verifyAccount() {
    token = getToken();

    if (!token) {
      currentUser = null;
      return false;
    }

    try {
      const result = await api('/api/me');

      currentUser = result.user || null;

      return !!currentUser;
    } catch (error) {
      currentUser = null;

      if (error.message.toLowerCase().includes('log in')) {
        localStorage.removeItem('owns_token');
        token = '';
      }

      return false;
    }
  }

  // Display checkout and order history.
  async function renderCheckout() {
    createPanel();

    const valid = await verifyAccount();

    if (!valid) {
      panel.hidden = true;
      openLogin();
      return;
    }

    panel.hidden = false;

    panel.innerHTML = `
      <h3>Complete your order</h3>

      <p>
        Signed in as
        <b>${escapeHtml(currentUser?.username || 'OWNS user')}</b>
      </p>

      <div class="order">
        <b>Bank transfer details</b>

        <p>
          ${escapeHtml(
            window.OWNS_CONFIG?.BANK_NAME || 'Bank details not configured'
          )}
        </p>

        <p>
          Account name:
          ${escapeHtml(
            window.OWNS_CONFIG?.BANK_ACCOUNT_NAME || 'Not configured'
          )}
        </p>

        <p>
          IBAN:
          <b>${escapeHtml(
            window.OWNS_CONFIG?.BANK_IBAN || 'Not configured'
          )}</b>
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

        <p class="owns-total" id="ownsTotal">
          ${selectedPrice * quantity} SAR
        </p>

        <button type="submit">Submit order</button>

      </form>

      <h3 style="margin-top:25px">My Orders</h3>

      <div id="ownsOrders">
        <p>Loading orders...</p>
      </div>
    `;

    $('ownsOrderForm').onsubmit = submitOrder;

    await loadOrders();

    panel.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  }

  // Submit a new order.
  async function submitOrder(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');

    button.disabled = true;
    button.textContent = 'Submitting...';

    try {
      const valid = await verifyAccount();

      if (!valid) {
        throw new Error('Please sign in again.');
      }

      const formData = new FormData(form);

      formData.append('plan_name', selectedName);
      formData.append('quantity', String(quantity));

      await api('/api/orders', {
        method: 'POST',
        body: formData
      });

      notice(
        'Your order was submitted successfully.',
        'success'
      );

      form.reset();

      await loadOrders();

      button.disabled = false;
      button.textContent = 'Submit order';

    } catch (error) {
      notice(error.message, 'error');

      button.disabled = false;
      button.textContent = 'Submit order';
    }
  }

  // Load the logged-in customer's orders.
  async function loadOrders() {
    const list = $('ownsOrders');

    if (!list) return;

    try {
      const data = await api('/api/me/orders');

      list.innerHTML = '';

      if (!data.orders || !data.orders.length) {
        list.innerHTML = '<p>No orders yet.</p>';
        return;
      }

      for (const order of data.orders) {
        const item = document.createElement('div');
        item.className = 'order';

        const statusNames = {
          pending: 'Waiting for payment review',
          approved: 'Approved',
          rejected: 'Rejected'
        };

        const status = statusNames[order.status] || order.status;

        item.innerHTML = `
          <b>Rob Run · ${escapeHtml(order.plan_name)}</b>

          <br>

          <small>
            ${escapeHtml(order.amount)} SAR ·
            ${escapeHtml(new Date(order.created_at).toLocaleString())}
          </small>

          <p>
            Status:
            <b>${escapeHtml(status)}</b>
          </p>
        `;

        if (order.status === 'approved') {
          const license = document.createElement('p');

          license.textContent =
            `License: ${order.license_key || '—'}`;

          item.append(license);

          if (order.download_url) {
            const download = document.createElement('a');

            download.href = order.download_url;
            download.target = '_blank';
            download.rel = 'noopener';
            download.textContent = 'Download Launcher';

            item.append(download);
          }

          if (order.youtube_url) {
            const guide = document.createElement('a');

            guide.href = order.youtube_url;
            guide.target = '_blank';
            guide.rel = 'noopener';
            guide.textContent = ' · Watch guide';

            item.append(guide);
          }

          if (order.expires_at) {
            const expiry = document.createElement('p');

            expiry.textContent =
              `Subscription expires: ${new Date(order.expires_at).toLocaleString()}`;

            item.append(expiry);
          }
        }

        list.append(item);
      }

    } catch (error) {
      list.innerHTML = `
        <p>${escapeHtml(error.message)}</p>
      `;
    }
  }

  // Update displayed total.
  function updateTotal() {
    const total = $('ownsTotal');

    if (total) {
      total.textContent = `${selectedPrice * quantity} SAR`;
    }
  }

  // Plan selection.
  document.querySelectorAll('.plan:not(.unavailable)').forEach(plan => {
    plan.addEventListener('click', () => {
      document.querySelectorAll('.plan').forEach(item => {
        item.classList.remove('selected');
      });

      plan.classList.add('selected');

      selectedPrice = Number(plan.dataset.price);
      selectedName = plan.dataset.name;

      $('priceValue').textContent = `${selectedPrice} SAR`;

      updateTotal();
    });
  });

  // Quantity controls.
  $('minus').addEventListener('click', () => {
    quantity = Math.max(1, quantity - 1);

    $('quantity').textContent = quantity;

    updateTotal();
  });

  $('plus').addEventListener('click', () => {
    quantity = Math.min(99, quantity + 1);

    $('quantity').textContent = quantity;

    updateTotal();
  });

  // Purchase button.
  $('buyNow').addEventListener('click', async () => {
    token = getToken();

    if (!token) {
      openLogin();
      return;
    }

    await renderCheckout();
  });

  // Add to cart button.
  $('addCart').addEventListener('click', async () => {
    token = getToken();

    if (!token) {
      openLogin();
      return;
    }

    await renderCheckout();
  });

  // React to login/logout from the homepage account system.
  window.addEventListener('owns:authchange', async () => {
    token = getToken();

    if (!token) {
      currentUser = null;

      if (panel) {
        panel.hidden = true;
        panel.innerHTML = '';
      }

      return;
    }

    if (panel && !panel.hidden) {
      await renderCheckout();
    }
  });

  // Load public product status and updates immediately.
  loadPublicProductInfo();

  // Refresh orders and public product information.
  window.setInterval(() => {
    if (
      token &&
      panel &&
      !panel.hidden &&
      document.visibilityState === 'visible'
    ) {
      loadOrders();
    }

    if (document.visibilityState === 'visible') {
      loadPublicProductInfo();
    }
  }, 15000);

})();

// Smooth entrance and page transitions.
const revealTargets = document.querySelectorAll(
  '.product-copy,.hero-visual,.gallery-wrap,.details,footer'
);

revealTargets.forEach((element, index) => {
  element.classList.add('product-reveal');
  element.style.setProperty('--delay', `${index * 90}ms`);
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

  revealTargets.forEach(element => observer.observe(element));

} else {
  revealTargets.forEach(element => element.classList.add('shown'));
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
