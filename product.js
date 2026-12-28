// OWNS checkout client. Set API_BASE_URL in config.js after deploying the bot/API.
(() => {
  const API = window.OWNS_CONFIG?.API_BASE_URL || '';
  let selectedPrice = 24, selectedName = '1 day', quantity = 1, token = sessionStorage.getItem('owns_token') || '';
  const $ = (id) => document.getElementById(id);
  const priceValue = $('priceValue');
  const notice = (message, type='info') => {
    let box = $('ownsNotice');
    if (!box) { box = document.createElement('div'); box.id='ownsNotice'; box.className='owns-notice'; document.querySelector('.product-copy').append(box); }
    box.textContent = message; box.dataset.type = type; box.hidden = false;
  };
  const api = async (path, options={}) => {
    if (!API) throw new Error('The OWNS API address has not been configured yet.');
    const headers = {...(options.headers||{})};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API.replace(/\/$/, '')}${path}`, {...options, headers, credentials:'omit'});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || 'Request failed.');
    return data;
  };
  const style = document.createElement('style');
  style.textContent = `.owns-notice{margin:14px 0;padding:13px 16px;border:1px solid #5b42a5;border-radius:12px;background:#171326;color:#eee;font-size:14px}.owns-notice[data-type=error]{border-color:#a84358;background:#28141b}.owns-panel{margin:18px 0;padding:20px;border:1px solid #393044;border-radius:16px;background:#100f18;color:#f7f4ff}.owns-panel h3{margin:0 0 14px}.owns-panel input,.owns-panel button{font:inherit}.owns-panel input[type=text],.owns-panel input[type=file]{display:block;width:100%;box-sizing:border-box;margin:8px 0 14px;padding:12px;border:1px solid #494154;border-radius:10px;background:#090910;color:#fff}.owns-panel button{padding:12px 18px;border:0;border-radius:10px;background:#8656e8;color:white;cursor:pointer}.owns-panel .order{padding:12px 0;border-top:1px solid #30283d}.owns-panel small{color:#b8afc8}.owns-hidden{display:none!important}`;
  document.head.append(style);
  const panel = document.createElement('section'); panel.id='ownsAccount'; panel.className='owns-panel';
  document.querySelector('.product-copy').append(panel);
  function renderSignedOut(){ panel.innerHTML=`<h3>OWNS Account</h3><p>Sign in with Discord to place an order and track it here.</p><button id="ownsLogin">Continue with Discord</button>`; $('ownsLogin').onclick=()=>{ if(!API){notice('Configure API_BASE_URL in config.js first.','error');return;} location.href=`${API.replace(/\/$/,'')}/api/auth/discord`; }; }
  async function loadOrders(){
    let list=$('ownsOrders');
    if(!list){list=document.createElement('div');list.id='ownsOrders';const logout=$('ownsLogout');panel.insertBefore(list,logout||null);}
    list.innerHTML='<p>Loading orders…</p>';
    const data=await api('/api/me/orders');
    list.innerHTML='';
    if(!data.orders.length) list.innerHTML='<p>No orders yet. Choose a plan above to get started.</p>';
    for(const o of data.orders){
      const item=document.createElement('div'); item.className='order';
      const status={pending:'Waiting for payment review',approved:'Approved',rejected:'Rejected'}[o.status]||o.status;
      item.innerHTML=`<b>Rob Run · ${escapeHtml(o.plan_name)}</b><br><small>${o.amount} SAR · ${new Date(o.created_at).toLocaleString()}</small><p>Status: <b>${status}</b></p>`;
      if(o.status==='approved'){
        const key=document.createElement('p'); key.textContent=`License: ${o.license_key||'—'}`; item.append(key);
        if(o.download_url){const a=document.createElement('a');a.href=o.download_url;a.target='_blank';a.rel='noopener';a.textContent='Download Launcher';item.append(a);}
        if(o.youtube_url){const a=document.createElement('a');a.href=o.youtube_url;a.target='_blank';a.rel='noopener';a.textContent=' · Watch guide';item.append(a);}
        if(o.expires_at){const p=document.createElement('p');p.textContent=`Subscription expires: ${new Date(o.expires_at).toLocaleString()}`;item.append(p);}
      }
      list.append(item);
    }
    $('ownsLogout').onclick=()=>{token='';sessionStorage.removeItem('owns_token');renderSignedOut();notice('Signed out.');};
  }
  function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function renderCheckout(){
    panel.innerHTML=`<h3>Complete your order</h3><p>Signed in as <b>${escapeHtml(window.OWNS_USER?.username||'Discord user')}</b></p><div class="order"><b>Bank transfer details</b><p>${escapeHtml(window.OWNS_CONFIG?.BANK_NAME||'Bank details not configured')}</p><p>Account name: ${escapeHtml(window.OWNS_CONFIG?.BANK_ACCOUNT_NAME||'Not configured')}</p><p>IBAN: <b>${escapeHtml(window.OWNS_CONFIG?.BANK_IBAN||'Not configured')}</b></p></div><form id="ownsOrderForm"><label>Full name<input name="full_name" type="text" minlength="3" maxlength="100" required placeholder="Your full name"></label><label>Bank transfer receipt<input name="receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required></label><small>Transfer the exact amount shown, then upload the receipt. Orders are activated only after manual payment review.</small><p><b id="ownsTotal">${selectedPrice*quantity} SAR</b></p><button type="submit">Submit order</button></form><div id="ownsOrders"></div><button id="ownsLogout" type="button">Sign out</button>`;
    $('ownsLogout').onclick=()=>{token='';sessionStorage.removeItem('owns_token');renderSignedOut();};
    $('ownsOrderForm').onsubmit=async e=>{
      e.preventDefault(); const button=e.submitter; button.disabled=true; button.textContent='Submitting…';
      try{const fd=new FormData(e.currentTarget);fd.append('plan_name',selectedName);fd.append('quantity',String(quantity));await api('/api/orders',{method:'POST',body:fd});notice('Your order was submitted. Track its status below.','success');await loadOrders();}
      catch(err){notice(err.message,'error');button.disabled=false;button.textContent='Submit order';}
    };
    loadOrders().catch(err=>notice(err.message,'error'));
  }
  async function init(){
    const hash=new URLSearchParams(location.hash.slice(1));
    const newToken=hash.get('token');
    if(newToken){token=newToken;sessionStorage.setItem('owns_token',token);history.replaceState(null,'',location.pathname+location.search);}
    if(!token){renderSignedOut();return;}
    try{const me=await api('/api/me');window.OWNS_USER=me.user;renderCheckout();}
    catch{token='';sessionStorage.removeItem('owns_token');renderSignedOut();notice('Your session expired. Sign in again.','error');}
  }
  document.querySelectorAll('.plan:not(.unavailable)').forEach(plan=>plan.addEventListener('click',()=>{
    document.querySelectorAll('.plan').forEach(p=>p.classList.remove('selected'));plan.classList.add('selected');selectedPrice=Number(plan.dataset.price);selectedName=plan.dataset.name;priceValue.textContent=selectedPrice+' SAR';const total=$('ownsTotal');if(total)total.textContent=(selectedPrice*quantity)+' SAR';
  }));
  const quantityText=$('quantity');
  $('minus').addEventListener('click',()=>{quantity=Math.max(1,quantity-1);quantityText.textContent=quantity;const total=$('ownsTotal');if(total)total.textContent=(selectedPrice*quantity)+' SAR';});
  $('plus').addEventListener('click',()=>{quantity=Math.min(99,quantity+1);quantityText.textContent=quantity;const total=$('ownsTotal');if(total)total.textContent=(selectedPrice*quantity)+' SAR';});
  $('buyNow').addEventListener('click',()=>{panel.scrollIntoView({behavior:'smooth',block:'center'});if(!token)notice('Sign in with Discord below to continue.');else renderCheckout();});
  $('addCart').addEventListener('click',()=>{panel.scrollIntoView({behavior:'smooth',block:'center'});if(!token)notice('Sign in with Discord below to continue.');else renderCheckout();});
  init();
  window.setInterval(()=>{if(token && document.visibilityState==='visible' && $('ownsOrders'))loadOrders().catch(()=>{});},15000);
})();

// Smooth entrance/reveal and same-site page transitions.
const revealTargets=document.querySelectorAll('.product-copy,.hero-visual,.gallery-wrap,.details,footer');
revealTargets.forEach((el,i)=>{el.classList.add('product-reveal');el.style.setProperty('--delay',`${i*90}ms`)});
if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('shown');observer.unobserve(entry.target)}}),{threshold:.12});revealTargets.forEach(el=>observer.observe(el));}else revealTargets.forEach(el=>el.classList.add('shown'));
document.querySelectorAll('a[href]').forEach(link=>{const href=link.getAttribute('href');if(!href||href.startsWith('#')||href.startsWith('mailto:')||href.startsWith('tel:')||link.target==='_blank')return;link.addEventListener('click',event=>{const target=new URL(link.href,location.href);if(target.origin!==location.origin)return;event.preventDefault();document.body.classList.add('page-leaving');window.setTimeout(()=>{location.href=link.href},220);});});
