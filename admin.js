
(() => {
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

  function toast(s) {
    $('toast').textContent = s;
    $('toast').classList.add('show');
    setTimeout(() => $('toast').classList.remove('show'), 2800);
  }

  async function api(path, opts = {}) {
    if (!API) throw Error('عنوان API غير مضبوط في config.js');

    const h = {
      ...(opts.headers || {}),
      Authorization: 'Bearer ' + token
    };

    if (opts.body && !(opts.body instanceof FormData)) {
      h['Content-Type'] = 'application/json';
    }

    const r = await fetch(API + path, {
      ...opts,
      headers: h,
      cache: 'no-store'
    });

    const d = await r.json().catch(() => ({}));

    if (!r.ok) throw Error(d.error || 'تعذر تنفيذ الطلب');

    return d;
  }

  function showGate() {
    $('gate').hidden = false;
    $('dashboard').hidden = true;
    $('logout').hidden = true;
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
  }

  async function login() {
    if (!API) {
      toast('أضف رابط API في config.js أولاً');
      return;
    }

    const username = $('username')?.value.trim();
    const password = $('password')?.value;

    if (!username || !password) {
      toast('أدخل اسم المستخدم وكلمة المرور');
      return;
    }

    const btn = $('login');
    btn.disabled = true;

    try {
      const response = await fetch(API + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
        cache: 'no-store'
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw Error(data.error || 'تعذر تسجيل الدخول');
      }

      token = data.token;
      sessionStorage.setItem('owns_token', token);

      const me = await api('/api/me');

      if (me.user.role !== 'admin') {
        token = '';
        sessionStorage.removeItem('owns_token');
        throw Error('هذا الحساب ليس لديه صلاحية الإدارة');
      }

      await api('/api/admin/orders');
      showDashboard(me.user);
      toast('تم تسجيل الدخول بنجاح');
    } catch (e) {
      toast(e.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function init() {
    if (!token) {
      showGate();
      return;
    }

    try {
      const me = await api('/api/me');

      if (me.user.role !== 'admin') {
        throw Error('لا تملك صلاحية الإدارة');
      }

      await api('/api/admin/orders');
      showDashboard(me.user);
    } catch (e) {
      token = '';
      sessionStorage.removeItem('owns_token');
      showGate();
      toast(e.message);
    }
  }

  async function load() {
    const d = await api('/api/admin/orders');
    orders = d.orders || [];

    const pending = orders.filter(o => o.status === 'pending').length;

    $('pendingCount').textContent = pending;
    $('doneCount').textContent = orders.length - pending;
    $('live').textContent = '● مباشر';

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

  function openModal(id) {
    $('orderId').value = id;
    $('approveForm').reset();
    $('modal').hidden = false;
  }

  function closeModal() {
    $('modal').hidden = true;
  }

  $('login').onclick = login;

  $('password')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') login();
  });

  $('username')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') login();
  });

  $('refresh').onclick = () => load().catch(e => toast(e.message));

  $('logout').onclick = () => {
    token = '';
    sessionStorage.removeItem('owns_token');
    showGate();
  };

  $('closeModal').onclick = closeModal;
  $('cancelModal').onclick = closeModal;

  $('modal').addEventListener('click', e => {
    if (e.target === $('modal')) closeModal();
  });

  $('orders').addEventListener('click', async e => {
    const receipt = e.target.closest('[data-receipt]');

    if (receipt) {
      e.preventDefault();

      try {
        const response = await fetch(
          API + '/api/admin/orders/' +
          encodeURIComponent(receipt.dataset.receipt) +
          '/receipt',
          {
            headers: { Authorization: 'Bearer ' + token },
            cache: 'no-store'
          }
        );

        if (!response.ok) throw Error('تعذر فتح الإيصال');

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);

        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (err) {
        toast(err.message);
      }

      return;
    }

    const a = e.target.closest('[data-approve]');
    const r = e.target.closest('[data-reject]');

    if (a) openModal(a.dataset.approve);

    if (r && confirm('متأكد من رفض هذا الطلب؟')) {
      r.disabled = true;

      try {
        await api('/api/admin/orders/' + r.dataset.reject + '/reject', {
          method: 'POST',
          body: '{}'
        });

        toast('تم رفض الطلب');
        await load();
      } catch (err) {
        toast(err.message);
        r.disabled = false;
      }
    }
  });

  $('approveForm').onsubmit = async e => {
    e.preventDefault();

    const id = $('orderId').value;
    const btn = e.submitter;

    btn.disabled = true;

    try {
      await api('/api/admin/orders/' + id + '/approve', {
        method: 'POST',
        body: JSON.stringify({
          license_key: $('license').value,
          download_url: $('download').value,
          youtube_url: $('youtube').value
        })
      });

      closeModal();
      toast('تم قبول الطلب وتسليم بياناته لصاحبه');
      await load();
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
  };

  init();

  setInterval(() => {
    if (token && !document.hidden) {
      load().catch(() => {
        $('live').textContent = '● انقطع الاتصال';
        $('live').style.color = '#e99a69';
      });
    }
  }, 5000);
})();
