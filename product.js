
(() => {
  'use strict';

  const API = (window.OWNS_CONFIG?.API_BASE_URL || '').replace(/\/$/, '');

  let selectedPrice = 24;
  let selectedName = '1 day';
  let quantity = 1;
  let pendingCheckout = false;

  const $ = (id) => document.getElementById(id);

  const productCopy = document.querySelector('.product-copy');
  const priceValue = $('priceValue');
  const quantityValue = $('quantity');
  const buyNow = $('buyNow');
  const addCart = $('addCart');
  const minus = $('minus');
  const plus = $('plus');

  if (!productCopy) return;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  function getToken() {
    return window.OWNS_ACCOUNT?.getToken?.() || '';
  }

  function showNotice(message, type = 'info') {
    noticeBox.textContent = message;
    noticeBox.className = `owns-checkout-notice ${type}`;
    noticeBox.hidden = false;
  }

  const styles = document.createElement('style');
  styles.textContent = `
    .owns-checkout-panel {
      margin-top: 25px;
      padding: 24px;
      border: 1px solid rgba(160,100,255,.3);
      border-radius: 18px;
      background: rgba(18,15,29,.95);
      display: none;
    }

    .owns-checkout-panel.open {
      display: block;
      animation: ownsCheckoutIn .3s ease;
    }

    @keyframes ownsCheckoutIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .owns-checkout-panel h2 {
      margin: 0 0 10px;
      color: #fff;
      font-size: 23px;
    }

    .owns-checkout-panel p {
      color: #aaa;
      line-height: 1.7;
    }

    .owns-checkout-panel label {
      display: block;
      margin: 16px 0 7px;
      color: #ddd;
      font-size: 13px;
    }

    .owns-checkout-panel input {
      width: 100%;
      box-sizing: border-box;
      padding: 13px;
      border-radius: 10px;
      border: 1px solid rgba(255,255,255,.13);
      background: #100e18;
      color: white;
      outline: none;
    }

    .owns-checkout-panel input:focus {
      border-color: #a46bff;
    }

    .owns-bank-details {
      margin: 18px 0;
      padding: 16px;
      border-radius: 12px;
      background: rgba(145,85,255,.09);
      border: 1px solid rgba(145,85,255,.2);
    }

    .owns-bank-details div {
      margin: 9px 0;
      color: #ddd;
      overflow-wrap: anywhere;
    }

    .owns-bank-details strong {
      color: #fff;
    }

    .owns-checkout-total {
      margin: 18px 0;
      font-size: 19px;
      color: white;
    }

    .owns-checkout-submit {
      width: 100%;
      margin-top: 18px;
      padding: 14px;
      border: 0;
      border-radius: 10px;
      background: linear-gradient(110deg,#8750ed,#bd75ff);
      color: white;
      font-weight: 700;
      cursor: pointer;
    }

    .owns-checkout-submit:disabled {
      opacity: .55;
      cursor: not-allowed;
    }

    .owns-checkout-notice {
      margin-top: 15px;
      padding: 13px;
      border-radius: 10px;
      line-height: 1.6;
      font-size: 14px;
    }

    .owns-checkout-notice[hidden] {
      display: none;
    }

    .owns-checkout-notice.info {
      background: rgba(125,90,255,.12);
      color: #d7c5ff;
    }

    .owns-checkout-notice.success {
      background: rgba(40,190,120,.12);
      color: #83e6b3;
    }

    .owns-checkout-notice.error {
      background: rgba(255,65,90,.12);
      color: #ff9aa8;
    }
  `;
  document.head.appendChild(styles);

  const checkoutPanel = document.createElement('section');
  checkoutPanel.className = 'owns-checkout-panel';
  checkoutPanel.id = 'ownsCheckout';

  checkoutPanel.innerHTML = `
    <h2>Complete your order</h2>
    <p>Enter your details and upload your bank transfer receipt.</p>

    <div class="owns-bank-details">
      <div>Bank: <strong id="ownsBankName"></strong></div>
      <div>Account name: <strong id="ownsBankAccount"></strong></div>
      <div>IBAN: <strong id="ownsBankIban"></strong></div>
    </div>

    <form id="ownsOrderForm">
      <label for="ownsFullName">Full name</label>
      <input
        id="ownsFullName"
        name="full_name"
        type="text"
        maxlength="100"
        autocomplete="name"
        placeholder="Enter your full name"
        required
      >

      <label for="ownsReceipt">Transfer receipt</label>
      <input
        id="ownsReceipt"
        name="receipt"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.pdf"
        required
      >

      <div class="owns-checkout-total">
        Total: <strong id="ownsTotal"></strong>
      </div>

      <button class="owns-checkout-submit" id="ownsSubmit" type="submit">
        Submit order
      </button>
    </form>
  `;

  const noticeBox = document.createElement('div');
  noticeBox.className = 'owns-checkout-notice';
  noticeBox.hidden = true;

  productCopy.appendChild(noticeBox);
  productCopy.appendChild(checkoutPanel);

  const bankName = $('ownsBankName');
  const bankAccount = $('ownsBankAccount');
  const bankIban = $('ownsBankIban');

  bankName.textContent = window.OWNS_CONFIG?.BANK_NAME || 'Not configured';
  bankAccount.textContent = window.OWNS_CONFIG?.BANK_ACCOUNT_NAME || 'Not configured';
  bankIban.textContent = window.OWNS_CONFIG?.BANK_IBAN || 'Not configured';

  function updateTotal() {
    if (priceValue) {
      priceValue.textContent = `${selectedPrice * quantity} SAR`;
    }

    if (quantityValue) {
      quantityValue.textContent = quantity;
    }

    const total = $('ownsTotal');
    if (total) {
      total.textContent = `${selectedPrice * quantity} SAR`;
    }
  }

  function selectPlan(button) {
    if (!button || button.classList.contains('unavailable')) return;

    document.querySelectorAll('.plan[data-price]').forEach((plan) => {
      plan.classList.remove('selected');
    });

    button.classList.add('selected');

    selectedPrice = Number(button.dataset.price);
    selectedName = button.dataset.name || '1 day';

    updateTotal();
  }

  document.querySelectorAll('.plan[data-price]').forEach((button) => {
    button.addEventListener('click', () => selectPlan(button));
  });

  if (minus) {
    minus.addEventListener('click', () => {
      quantity = Math.max(1, quantity - 1);
      updateTotal();
    });
  }

  if (plus) {
    plus.addEventListener('click', () => {
      quantity = Math.min(20, quantity + 1);
      updateTotal();
    });
  }

  function openLogin() {
    pendingCheckout = true;

    if (window.OWNS_ACCOUNT?.open) {
      window.OWNS_ACCOUNT.open('login');
    } else {
      showNotice('Account system is not available. Please refresh the page.', 'error');
    }
  }

  function renderCheckout() {
    const user = window.OWNS_ACCOUNT?.getUser?.();

    if (!user || !getToken()) {
      openLogin();
      return;
    }

    pendingCheckout = false;
    noticeBox.hidden = true;

    checkoutPanel.classList.add('open');
    updateTotal();

    checkoutPanel.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
  }

  if (buyNow) {
    buyNow.addEventListener('click', renderCheckout);
  }

  if (addCart) {
    addCart.addEventListener('click', renderCheckout);
  }

  const orderForm = $('ownsOrderForm');

  orderForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const token = getToken();

    if (!token) {
      checkoutPanel.classList.remove('open');
      openLogin();
      return;
    }

    // Keep a reference before awaiting the API request.
    const currentForm = event.currentTarget;
    const formData = new FormData(currentForm);
    const submitButton = $('ownsSubmit');

    formData.append('plan_name', selectedName);
    formData.append('quantity', String(quantity));

    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
    noticeBox.hidden = true;

    try {
      const response = await fetch(`${API}/api/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || 'Could not submit your order.');
      }

      currentForm.reset();

      showNotice(
        result.message || 'Your order has been submitted successfully. You can track it from My Orders.',
        'success'
      );

      pendingCheckout = false;

    } catch (error) {
      showNotice(error.message || 'Something went wrong. Please try again.', 'error');
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit order';
    }
  });

  window.addEventListener('owns:authchange', (event) => {
    const user = event.detail?.user;

    if (user && pendingCheckout) {
      renderCheckout();
    }

    if (!user) {
      pendingCheckout = false;
      checkoutPanel.classList.remove('open');
    }
  });

  updateTotal();

  // Keep the existing reveal and page transition effects.
  const revealElements = document.querySelectorAll(
    '.product-copy, .hero-visual, .details, .detail-grid article'
  );

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    revealElements.forEach((element) => {
      element.classList.add('reveal');
      observer.observe(element);
    });
  } else {
    revealElements.forEach((element) => element.classList.add('visible'));
  }

  document.querySelectorAll('a[href]').forEach((link) => {
    const url = new URL(link.href, window.location.href);

    if (
      url.origin === window.location.origin &&
      !url.hash &&
      !link.hasAttribute('target')
    ) {
      link.addEventListener('click', (event) => {
        if (
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey
        ) return;

        event.preventDefault();
        document.body.classList.add('page-leaving');

        setTimeout(() => {
          window.location.href = link.href;
        }, 180);
      });
    }
  });
})();
