// OWNS home interactions, product status, and page transitions.
(() => {
  const revealTargets = document.querySelectorAll('.hero-copy, .hero-art, .section-heading, .product-card, .feature, .uptime-table, .community-panel, .footer-inner');
  revealTargets.forEach((el, index) => {
    el.classList.add('reveal');
    el.style.setProperty('--reveal-delay', `${Math.min(index % 4, 3) * 85}ms`);
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: 0.12 });
    revealTargets.forEach(el => observer.observe(el));
  } else revealTargets.forEach(el => el.classList.add('is-visible'));

  const config = window.OWNS_CONFIG || {};
  const apiBase = String(config.API_BASE_URL || '').replace(/\/$/, '');
  const statusLabels = {
    online: 'Online',
    unstable: 'Unstable',
    offline: 'Offline'
  };
  const statusColors = {
    online: { bar: '#16b957', glow: '0 0 8px #16b95755' },
    unstable: { bar: '#ffc36a', glow: '0 0 8px #ffc36a55' },
    offline: { bar: '#ff596d', glow: '0 0 8px #ff596d55' },
    unavailable: { bar: '#8c8795', glow: '0 0 8px #8c879555' }
  };

  const statusStyle = document.createElement('style');
  statusStyle.textContent = `
    .availability[data-status="online"] { color: #8bd7aa; }
    .availability[data-status="online"] i { background: #65d99a; box-shadow: 0 0 13px #65d99a; }
    .availability[data-status="unstable"] { color: #ffc36a; }
    .availability[data-status="unstable"] i { background: #ffc36a; box-shadow: 0 0 13px #ffc36a; }
    .availability[data-status="offline"] { color: #ff7889; }
    .availability[data-status="offline"] i { background: #ff7889; box-shadow: 0 0 13px #ff7889; }
    .availability[data-status="unavailable"] { color: #b8b2c5; }
    .availability[data-status="unavailable"] i { background: #b8b2c5; box-shadow: 0 0 13px #b8b2c5; }
    .uptime-bars[data-status="online"] i { background: #16b957; box-shadow: 0 0 8px #16b95755; }
    .uptime-bars[data-status="unstable"] i { background: #ffc36a; box-shadow: 0 0 8px #ffc36a55; }
    .uptime-bars[data-status="offline"] i { background: #ff596d; box-shadow: 0 0 8px #ff596d55; }
    .uptime-bars[data-status="unavailable"] i { background: #8c8795; box-shadow: 0 0 8px #8c879555; }
    .uptime-bars i { transition: background .2s ease, box-shadow .2s ease; }
  `;
  document.head.append(statusStyle);

  function showStatus(element, value, unavailable = false) {
    if (!element) return;
    const status = String(value || '').toLowerCase();
    const label = unavailable ? 'Status unavailable' : (statusLabels[status] || 'Unknown');
    const stateKey = unavailable ? 'unavailable' : (statusLabels[status] ? status : 'unavailable');
    element.dataset.status = stateKey;
    document.querySelectorAll('.uptime-bars').forEach(bars => {
      bars.dataset.status = stateKey;
      bars.setAttribute('aria-label', `Current product status: ${label}. Historical uptime data is not available.`);
      bars.title = 'These bars show the current status color; they are not daily history.';
      const colors = statusColors[stateKey];
      bars.querySelectorAll('i').forEach(bar => {
        bar.style.setProperty('background-color', colors.bar, 'important');
        bar.style.setProperty('box-shadow', colors.glow, 'important');
      });
    });
    element.replaceChildren();
    const dot = document.createElement('i');
    const text = document.createTextNode(` ${label}`);
    element.append(dot, text);
  }

  let productStatusLoading = false;

  async function loadProductStatus() {
    if (productStatusLoading) return;
    const homeStatus = document.getElementById('homeProductStatus');
    const sectionStatus = document.getElementById('statusSectionProductStatus');
    const updatedAt = document.getElementById('statusLastUpdated');
    if (!homeStatus && !sectionStatus) return;

    if (!apiBase) {
      showStatus(homeStatus, '', true);
      showStatus(sectionStatus, '', true);
      if (updatedAt) updatedAt.textContent = 'Status service is not configured.';
      return;
    }

    productStatusLoading = true;
    const controller = new AbortController();
    const wakeMessage = window.setTimeout(() => {
      if (updatedAt) updatedAt.textContent = 'Checking status… Render may be starting the API.';
    }, 8_000);
    const timeout = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch(`${apiBase}/api/product`, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.product) {
        throw new Error(data.error || `Status request failed (${response.status}).`);
      }

      showStatus(homeStatus, data.product.status);
      showStatus(sectionStatus, data.product.status);
      if (updatedAt) {
        const date = new Date(data.product.updated_at);
        updatedAt.textContent = Number.isNaN(date.getTime())
          ? 'Status is up to date.'
          : `Last updated ${date.toLocaleString()}`;
      }
    } catch (error) {
      console.error('OWNS product status error:', error);
      showStatus(homeStatus, '', true);
      showStatus(sectionStatus, '', true);
      if (updatedAt) {
        updatedAt.textContent = error.name === 'AbortError'
          ? 'Status request timed out. Please refresh the page.'
          : 'Could not load status. Please refresh the page.';
      }
    } finally {
      productStatusLoading = false;
      window.clearTimeout(wakeMessage);
      window.clearTimeout(timeout);
    }
  }

  loadProductStatus();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') loadProductStatus();
  }, 30_000);

  document.querySelectorAll('a[href]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || link.target === '_blank') return;
    link.addEventListener('click', event => {
      const target = new URL(link.href, location.href);
      if (target.origin !== location.origin) return;
      event.preventDefault();
      document.body.classList.add('page-leaving');
      window.setTimeout(() => { location.href = link.href; }, 220);
    });
  });
})();
