
(() => {
  'use strict';

  const API = (window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');

  let token = sessionStorage.getItem('owns_token') || '';
  let orders = [];

  const $ = id => document.getElementById(id);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  function toast(message) {
    const el = $('toast');
    if (!el) return;

    el.textContent = message;
    el.classList.add('show');

    setTimeout(() => el.classList.remove('show'), 3500);
  }

  async function readResponse(response) {
    const text = await response.text();

    let data = {};

    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(
        `استجابة غير صحيحة من السيرفر (${response.status}). تأكد من رابط API في config.js.`
      );
    }

    if (!response.ok) {
      throw new Error(data.error || `فشل الطلب (${response.status})`);
    }

    return data;
  }

  async function api(path, opts = {}) {
    if (!API) {
      throw new Error('عنوان API غير مضبوط في config.js');
    }

    const headers = {
      ...(opts.headers || {}),
      Authorization: `Bearer ${token}`
    };

    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(API + path, {
      ...opts,
      headers,
      credentials: 'omit',
      cache: 'no-store'
    });

    return readResponse(response);
  }

  function showGate() {
    $('gate').hidden = false;
    $('dashboard').hidden = true;
    $('logout').hidden = true;
    $('live').textContent = '● غير متصل';
    $('live').style.color = '';
  }

  function showDashboard(user) {
    $('gate').hidden = true;
    $('dashboard').hidden = false;
    $('logout').hidden = false;

    $('adminName').textContent =
      'مرحباً، ' + (user.username || 'مسؤول OWNS');

    $('live').textContent = '● متصل';
    $('live').style.color = '#76dca9';

    load().catch(e => toast(e.message));
    loadProductSettings().catch(e => toast(e.message));
  }

  async function login() {
    if (!API) {
      toast('رابط API غير مضبوط في config.js');
      return;
    }

    const username = $('username')?.value.trim() || '';
    const password = $('password')?.value || '';

    if (!username || !password) {
      toast('أدخل اسم المستخدم وكلمة المرور');
      return;
    }

    const btn = $('login');
    if (!btn) return;

    btn.disabled = true;
    btn.textContent = 'جاري تسجيل الدخول...';

    try {
      const response = await fetch(API + '/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'omit',
        cache: 'no-store',
        body: JSON.stringify({ username, password })
      });

      const data = await readResponse(response);

      if (!data.token) {
        throw new Error('السيرفر لم يرجع رمز تسجيل الدخول.');
      }

      token = data.token;
      sessionStorage.setItem('owns_token', token);

      const me = await api('/api/me');

      if (me.user?.role !== 'admin') {
        token = '';
        sessionStorage.removeItem('owns_token');
        throw new Error('هذا الحساب ليس لديه صلاحية الإدارة.');
      }

      await api('/api/admin/orders');

      showDashboard(me.user);
      $('password').value = '';

      toast('تم تسجيل الدخول بنجاح');

    } catch (error) {
      token = '';
      sessionStorage.removeItem('owns_token');

      showGate();
      toast(error.message || 'تعذر تسجيل الدخول');

    } finally {
      btn.disabled = false;
      btn.innerHTML = 'تسجيل الدخول <b>↗</b>';
    }
  }

  async function init() {
    if (!token) {
      showGate();
      return;
    }

    try {
      const me = await api('/api/me');

      if (me.user?.role !== 'admin') {
        throw new Error('لا تملك صلاحية الإدارة');
      }

      await api('/api/admin/orders');
      showDashboard(me.user);

    } catch (error) {
      token = '';
      sessionStorage.removeItem('owns_token');
      showGate();
      toast(error.message);
    }
  }

  // Orders
  async function load() {
    const data = await api('/api/admin/orders');
    orders = data.orders || [];

    const pending = orders.filter(o => o.status === 'pending').length;

    $('pendingCount').textContent = pending;
    $('doneCount').textContent = orders.length - pending;

    $('live').textContent = '● مباشر';
    $('live').style.color = '#76dca9';

    $('orders').innerHTML = orders.length
      ? orders.map(o => `
        <article class="order ${o.status === 'pending' ? 'pending' : ''}">
          <div class="order-main">
            <h3>
              طلب Rob Run
              <span class="status ${esc(o.status)}">
                ${o.status === 'pending'
                  ? 'بانتظار المراجعة'
                  : o.status === 'approved'
                    ? 'مقبول'
                    : 'مرفوض'}
              </span>
            </h3>

            <div class="meta">
              <span>الاسم: <b>${esc(o.full_name)}</b></span>
              <span>حساب OWNS: <b>${esc(o.account_username || o.discord_username || 'طلب قديم')}</b></span>
              ${o.discord_id ? `<span>Discord ID: <b dir="ltr">${esc(o.discord_id)}</b></span>` : ''}
              <span>الباقة: <b>${esc(o.plan_name)}</b></span>
              <span>المبلغ: <b>${esc(o.amount)} ر.س</b></span>
              <span>الكمية: <b>${esc(o.quantity)}</b></span>
              <span>التاريخ: ${new Date(o.created_at).toLocaleString('ar-SA')}</span>
              <span>
                <a class="receipt" href="#" data-receipt="${esc(o.id)}">
                  عرض إيصال التحويل ↗
                </a>
              </span>
            </div>
          </div>

          <div class="order-actions">
            ${o.status === 'pending' ? `
              <button class="primary approve" data-approve="${esc(o.id)}">
                قبول وتسليم
              </button>
              <button class="ghost reject" data-reject="${esc(o.id)}">
                رفض
              </button>
            ` : ''}
          </div>
        </article>
      `).join('')
      : '<div class="empty">لا توجد طلبات حتى الآن.</div>';
  }

  // Product settings
  async function loadProductSettings() {
    const data = await api('/api/admin/product-settings');

    const status = $('productStatus');

    if (status && data.status) {
      status.value = data.status;
    }

    const current = $('currentProductStatus');

    if (current && data.status) {
      current.textContent = statusLabel(data.status);
      current.dataset.status = data.status;
    }

    if ($('updateHistory') && Array.isArray(data.updates)) {
      renderUpdates(data.updates);
    }
  }

  function statusLabel(status) {
    return {
      online: 'Online · متصل',
      unstable: 'Unstable · غير مستقر',
      offline: 'Offline · متوقف'
    }[status] || status;
  }

  async function saveProductStatus() {
    const select = $('productStatus');
    const btn = $('saveProductStatus');

    if (!select || !btn) return;

    const status = select.value;

    if (!['online', 'unstable', 'offline'].includes(status)) {
      toast('اختر حالة صحيحة للمنتج');
      return;
    }

    btn.disabled = true;

    try {
      await api('/api/admin/product-status', {
        method: 'POST',
        body: JSON.stringify({ status })
      });

      if ($('currentProductStatus')) {
        $('currentProductStatus').textContent = statusLabel(status);
        $('currentProductStatus').dataset.status = status;
      }

      toast('تم تحديث حالة Rob Run');

    } catch (error) {
      toast(error.message);

    } finally {
      btn.disabled = false;
    }
  }

  // Product updates
  function renderUpdates(updates) {
    const container = $('updateHistory');
    if (!container) return;

    container.innerHTML = updates.length
      ? updates.map(update => `
        <article class="update-entry">
          <h3>${esc(update.title || 'تحديث Rob Run')}</h3>
          <p>${esc(update.description || '')}</p>
          <small>
            ${update.created_at
              ? new Date(update.created_at).toLocaleString('ar-SA')
              : ''}
          </small>
        </article>
      `).join('')
      : '<div class="empty">لا توجد تحديثات منشورة.</div>';
  }

  async function publishUpdate() {
    const title = $('updateTitle')?.value.trim() || '';
    const description = $('updateDescription')?.value.trim() || '';
    const btn = $('publishUpdate');

    if (!btn) return;

    if (!description) {
      toast('اكتب وصف التحديث أولاً');
      return;
    }

    if (title.length > 100 || description.length > 2000) {
      toast('العنوان أو الوصف أطول من الحد المسموح');
      return;
    }

    btn.disabled = true;

    try {
      const result = await api('/api/admin/updates', {
        method: 'POST',
        body: JSON.stringify({ title, description })
      });

      $('updateTitle').value = '';
      $('updateDescription').value = '';

      toast(result.discord_sent === false
        ? 'تم حفظ التحديث، لكن تعذر نشره في Discord'
        : 'تم نشر التحديث بنجاح');

      await loadProductSettings();

    } catch (error) {
      toast(error.message);

    } finally {
      btn.disabled = false;
    }
  }

  // Approval modal
  function openModal(id) {
    $('orderId').value = id;
    $('approveForm').reset();
    $('modal').hidden = false;
  }

  function closeModal() {
    $('modal').hidden = true;
  }

  // Login events
  $('login')?.addEventListener('click', login);

  $('password')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') login();
  });

  $('username')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') login();
  });

  // Refresh
  $('refresh')?.addEventListener('click', () => {
    load().catch(e => toast(e.message));
    loadProductSettings().catch(e => toast(e.message));
  });

  // Logout
  $('logout')?.addEventListener('click', () => {
    token = '';
    sessionStorage.removeItem('owns_token');
    showGate();
    $('username').value = '';
    $('password').value = '';
  });

  $('saveProductStatus')?.addEventListener('click', saveProductStatus);
  $('publishUpdate')?.addEventListener('click', publishUpdate);

  $('closeModal')?.addEventListener('click', closeModal);
  $('cancelModal')?.addEventListener('click', closeModal);

  $('modal')?.addEventListener('click', event => {
    if (event.target === $('modal')) closeModal();
  });

  // Order actions
  $('orders')?.addEventListener('click', async event => {
    const receipt = event.target.closest('[data-receipt]');

    if (receipt) {
      event.preventDefault();

      try {
        const response = await fetch(
          API + '/api/admin/orders/' +
          encodeURIComponent(receipt.dataset.receipt) +
          '/receipt',
          {
            headers: {
              Authorization: 'Bearer ' + token
            },
            credentials: 'omit',
            cache: 'no-store'
          }
        );

        if (!response.ok) {
          throw new Error('تعذر فتح الإيصال');
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const opened = window.open(url, '_blank');

        if (!opened) {
          URL.revokeObjectURL(url);
          throw new Error('اسمح بالنوافذ المنبثقة لفتح الإيصال');
        }

        setTimeout(() => URL.revokeObjectURL(url), 60000);

      } catch (error) {
        toast(error.message);
      }

      return;
    }

    const approve = event.target.closest('[data-approve]');
    const reject = event.target.closest('[data-reject]');

    if (approve) {
      openModal(approve.dataset.approve);
    }

    if (reject && confirm('متأكد من رفض هذا الطلب؟')) {
      reject.disabled = true;

      try {
        await api(
          '/api/admin/orders/' +
          encodeURIComponent(reject.dataset.reject) +
          '/reject',
          {
            method: 'POST',
            body: '{}'
          }
        );

        toast('تم رفض الطلب');
        await load();

      } catch (error) {
        toast(error.message);
        reject.disabled = false;
      }
    }
  });

  // Approve order
  $('approveForm')?.addEventListener('submit', async event => {
    event.preventDefault();

    const id = $('orderId').value;
    const btn = event.submitter ||
      $('approveForm').querySelector('[type="submit"]');

    if (btn) btn.disabled = true;

    try {
      await api(
        '/api/admin/orders/' + encodeURIComponent(id) + '/approve',
        {
          method: 'POST',
          body: JSON.stringify({
            license_key: $('license').value,
            download_url: $('download').value,
            youtube_url: $('youtube').value
          })
        }
      );

      closeModal();
      toast('تم قبول الطلب وتسليم بياناته لصاحبه');
      await load();

    } catch (error) {
      toast(error.message);

    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Start
  init();

  // Automatic refresh
  setInterval(() => {
    if (token && !document.hidden) {
      load().catch(() => {
        $('live').textContent = '● انقطع الاتصال';
        $('live').style.color = '#e99a69';
      });

      loadProductSettings().catch(() => {});
    }
  }, 5000);

})();
