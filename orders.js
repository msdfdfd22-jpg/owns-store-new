(() => {
  'use strict';

  const API = String(window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');
  const TOKEN_KEY = 'owns_token';
  const list = document.getElementById('ordersList');
  const loginBox = document.getElementById('loginBox');
  const notice = document.getElementById('ordersNotice');
  const refreshButton = document.getElementById('refreshOrders');
  const notificationButton = document.getElementById('enableNotifications');
  let activeController = null;
  let firstLoadComplete = false;
  let previousStatuses = new Map();

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

  function safeUrl(value) {
    try {
      const url = new URL(String(value || ''));
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
  }

  function money(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? `${amount.toLocaleString()} SAR` : '—';
  }

  function setNotice(message, type = 'success') {
    if (!notice) return;
    notice.textContent = message;
    notice.classList.add('show');
    notice.classList.toggle('error', type === 'error');
  }

  function clearNotice() {
    if (!notice) return;
    notice.textContent = '';
    notice.classList.remove('show', 'error');
  }

  function showLogin(message) {
    if (loginBox) {
      loginBox.innerHTML = `
        <div class="login-box">
          <p>${escapeHtml(message)}</p>
          <a class="action" href="index.html">Sign in from the home page</a>
        </div>`;
    }
    if (list) list.innerHTML = '';
  }

  function statusFor(order) {
    const status = String(order.status || 'pending').toLowerCase();
    if (status === 'approved' && order.expires_at) {
      const expiry = new Date(order.expires_at);
      if (!Number.isNaN(expiry.getTime()) && expiry.getTime() <= Date.now()) {
        return { key: 'expired', label: 'Expired', className: 'rejected' };
      }
    }
    if (status === 'approved') return { key: status, label: 'Approved', className: 'approved' };
    if (status === 'rejected') return { key: status, label: 'Rejected', className: 'rejected' };
    return { key: 'pending', label: 'Pending review', className: '' };
  }

  function renderOrder(order) {
    const status = statusFor(order);
    const downloadUrl = safeUrl(order.download_url);
    const youtubeUrl = safeUrl(order.youtube_url);
    const isApproved = String(order.status || '').toLowerCase() === 'approved';
    const delivery = isApproved ? `
      <section class="delivery" aria-label="Product delivery">
        <h3>Your delivery is ready</h3>
        ${order.license_key ? `<p><b>License key:</b> <code>${escapeHtml(order.license_key)}</code></p>` : ''}
        ${downloadUrl ? `<p><a href="${escapeHtml(downloadUrl)}" target="_blank" rel="noopener noreferrer" download>Download your product ↗</a></p>` : '<p>The download link is not available yet. Contact support.</p>'}
        ${youtubeUrl ? `<p><a href="${escapeHtml(youtubeUrl)}" target="_blank" rel="noopener noreferrer">Setup instructions ↗</a></p>` : ''}
        ${order.expires_at ? `<p><small>Access until: ${escapeHtml(formatDate(order.expires_at))}</small></p>` : ''}
      </section>` : '';

    return `
      <article class="order-card" data-order-id="${escapeHtml(order.id)}">
        <div class="order-head">
          <h2>${escapeHtml(order.plan_name || 'Product order')}</h2>
          <span class="badge ${status.className}">${status.label}</span>
        </div>
        <div class="order-meta">
          <span>Order: ${escapeHtml(order.id || '—')}</span>
          <span>Quantity: ${escapeHtml(order.quantity ?? '—')}</span>
          <span>Total: ${escapeHtml(money(order.amount))}</span>
          <span>Placed: ${escapeHtml(formatDate(order.created_at))}</span>
        </div>
        ${delivery}
      </article>`;
  }

  function announceNewApprovals(orders) {
    if (!firstLoadComplete) {
      previousStatuses = new Map(orders.map(order => [String(order.id), statusFor(order).key]));
      firstLoadComplete = true;
      return;
    }

    const newlyApproved = orders.filter(order => {
      const key = String(order.id);
      const oldStatus = previousStatuses.get(key);
      return oldStatus === 'pending' && statusFor(order).key === 'approved';
    });
    previousStatuses = new Map(orders.map(order => [String(order.id), statusFor(order).key]));

    if (newlyApproved.length && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('OWNS: your order is ready', {
        body: 'Open My Orders to download your product.'
      });
    }
  }

  async function loadOrders() {
    if (!list || activeController) return;
    activeController = new AbortController();
    const wakeMessage = window.setTimeout(() => {
      if (list) list.innerHTML = '<div class="empty">The Render service is starting. Your order data will appear as soon as it responds…</div>' + list.innerHTML.replace(/<div class="empty">[\s\S]*?<\/div>/, '');
    }, 8_000);
    const timeout = window.setTimeout(() => activeController?.abort(), 60_000);
    const token = localStorage.getItem(TOKEN_KEY) || '';

    if (!API) {
      showLogin('The account service is not configured. Please try again later.');
      setNotice('Could not connect to the account service.', 'error');
      window.clearTimeout(wakeMessage);
      window.clearTimeout(timeout);
      activeController = null;
      return;
    }
    if (!token) {
      showLogin('Sign in to see orders linked to your OWNS account.');
      window.clearTimeout(wakeMessage);
      window.clearTimeout(timeout);
      activeController = null;
      return;
    }

    if (!firstLoadComplete) list.innerHTML = '<div class="empty">Loading your orders…</div>';
    if (refreshButton) refreshButton.disabled = true;
    clearNotice();

    try {
      const response = await fetch(`${API}/api/me/orders`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'omit',
        cache: 'no-store',
        signal: activeController.signal
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        showLogin('Your session has expired. Sign in again to view your orders.');
        return;
      }
      if (!response.ok) throw new Error(data.error || `Could not load orders (${response.status}).`);
      if (!Array.isArray(data.orders)) throw new Error('The order service returned an unexpected response.');

      if (loginBox) loginBox.innerHTML = '';
      const orders = data.orders;
      announceNewApprovals(orders);
      if (!orders.length) {
        list.innerHTML = '<div class="empty">No orders are linked to this account yet.</div>';
      } else {
        list.innerHTML = orders.map(renderOrder).join('');
      }
    } catch (error) {
      console.error('OWNS orders load error:', error);
      const message = error.name === 'AbortError'
        ? 'Loading took too long. Check your connection, then refresh.'
        : (error.message || 'Could not load orders. Please refresh.');
      list.innerHTML = `<div class="empty">${escapeHtml(message)}</div>`;
      setNotice(message, 'error');
    } finally {
      window.clearTimeout(wakeMessage);
      window.clearTimeout(timeout);
      activeController = null;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  refreshButton?.addEventListener('click', loadOrders);
  notificationButton?.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      setNotice('This browser does not support notifications. Keep My Orders open and use Refresh orders.', 'error');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setNotice('Notifications enabled while this page is open.');
    } else {
      setNotice('Notifications were not enabled. You can still refresh your orders here.', 'error');
    }
  });

  loadOrders();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') loadOrders();
  }, 30_000);
})();
