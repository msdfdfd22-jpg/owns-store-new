// OWNS home interactions and page transitions.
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
