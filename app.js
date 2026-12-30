// ==========================================
// 1. Supabase 連線設定（第 4 行已預填，只需填入第 5 行 Publishable Key）
// ==========================================
const SUPABASE_URL = 'https://mbtznsyhxzwpzx.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl2bnhkbW1idHpuc3loeHp3cHp4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMjc5MzMsImV4cCI6MjExMjYwMzkzM30.FDO38H1-u0G37mHvoKnu1zXFVmrfidUAaX56HEzJ_J0';

let sb = null;
const state = {
  authMode: 'login', // 'login' | 'signup'
  fpPhone: '',
  user: null,
  profile: null,
  spaces: [],       // { type: 'shop'|'family'|'admin', id, name, roleLabel, shop?, perms? }
  activeSpace: null,
  tab: 'schedule',
  hideMoney: false,
  selectedDate: new Date().toISOString().slice(0, 10),
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  todayOpen: true,
  clientFilter: 'active',
  clientSearch: '',
  clientSort: 'low',
  paySubTab: 'pending',
  selectedChildId: 'all',
  earlyBird: { is_early_bird: true, early_bird_until: null },
  data: {
    branches: [], packages: [], staff: [], clients: [], bookings: [],
    payments: [], reschedules: [], notices: [], noticeResponses: [],
    stats: null, adminOrders: [], adminShops: [], platformCfg: null,
    familyClients: [], familyShops: {}, familyBookings: [], familyPayments: [],
    familyNotices: [], familyResponses: []
  }
};

// ==========================================
// 2. 電話號碼標準化與通用工具
// ==========================================
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmtMoney = (n) => state.hideMoney ? 'HK$ ••••' : `HK$${Number(n || 0).toLocaleString('en-HK')}`;
const fmtDate = (d) => d ? String(d).slice(0, 10) : '不設期限';
const todayStr = () => new Date().toISOString().slice(0, 10);
const ymStr = () => new Date().toISOString().slice(0, 7);

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 8) return '852' + digits;
  if (digits.length === 11 && digits.startsWith('852')) return digits;
  return '';
}

function phoneToInternalEmail(normPhone) {
  return `${normPhone}@phone.knot.hk`;
}

function formatDisplayPhone(userOrPhone) {
  let raw = typeof userOrPhone === 'string'
    ? userOrPhone
    : (state.profile?.phone || userOrPhone?.user_metadata?.phone || userOrPhone?.email?.split('@')[0] || '');
  const d = String(raw).replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('852')) return `+852 ${d.slice(3, 7)} ${d.slice(7)}`;
  if (d.length === 8) return `+852 ${d.slice(0, 4)} ${d.slice(4)}`;
  return raw || '未設定電話';
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._tTimer);
  window._tTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function showAuthError(msg) {
  const el = $('auth-error');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = msg;
  el.classList.remove('hidden');
}

function showAuthSuccess(msg) {
  const el = $('auth-success');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = msg;
  el.classList.remove('hidden');
}

const ICONS = {
  cal: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  users: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  wallet: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M16 12h4"/></svg>',
  gear: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  bell: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  left: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>',
  right: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>',
  tri: '<svg class="tri" viewBox="0 0 24 24" fill="currentColor"><polygon points="8,5 19,12 8,19"/></svg>',
  search: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  wa: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>'
};

function openSheet(title, html) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet-backdrop').classList.remove('hidden');
}
function closeSheet() { $('sheet-backdrop').classList.add('hidden'); }

function openWhatsApp(phone, message) {
  const clean = String(phone || '').replace(/\D/g, '');
  if (!clean) { toast('商戶尚未設定 WhatsApp 號碼'); return; }
  window.open(`https://wa.me/${clean}?text=${encodeURIComponent(message)}`, '_blank');
}

function isShopFrozen(shop) {
  if (!shop) return false;
  if (shop.subscription_status === 'paused' || shop.subscription_status === 'grace_frozen') return true;
  return new Date(shop.current_period_end) <= new Date();
}

function daysUntil(dateStr) {
  return Math.ceil((new Date(dateStr) - new Date()) / 86400000);
}

// ==========================================
// 3. 初始化與電話號碼＋密碼驗證（含自助保安問題重設）
// ==========================================
async function init() {
  bindStaticEvents();
  if (!SUPABASE_URL.startsWith('http') || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY' || !SUPABASE_ANON_KEY.trim()) {
    $('auth-screen').classList.remove('hidden');
    $('config-warning').classList.remove('hidden');
    return;
  }
  sb = window.supabase.createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim(), {
    auth: { persistSession: true, autoRefreshToken: true }
  });

  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) await onSignedIn(session.user);
  else $('auth-screen').classList.remove('hidden');

  sb.auth.onAuthStateChange(async (event, sess) => {
    if (event === 'SIGNED_IN' && sess?.user && !state.user) await onSignedIn(sess.user);
    if (event === 'SIGNED_OUT') {
      state.user = null;
      $('app-shell').classList.add('hidden');
      $('auth-screen').classList.remove('hidden');
    }
  });
}

function setAuthMode(mode) {
  state.authMode = mode;
  showAuthError('');
  showAuthSuccess('');
  $('forgot-panel').classList.add('hidden');
  $('auth-tabs').classList.remove('hidden');
  $('auth-form').classList.remove('hidden');
  $('tab-login').classList.toggle('active', mode === 'login');
  $('tab-signup').classList.toggle('active', mode === 'signup');
  $('signup-name-wrap').classList.toggle('hidden', mode !== 'signup');
  $('signup-qa-wrap').classList.toggle('hidden', mode !== 'signup');
  $('forgot-link-wrap').classList.toggle('hidden', mode !== 'login');
  $('btn-auth-submit').textContent = mode === 'login' ? '立即登入' : '註冊並立即登入';
  $('auth-password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
}

function getSelectedQuestion() {
  const sel = $('auth-qa-select').value;
  return sel === '__custom__' ? $('auth-qa-custom').value.trim() : sel;
}

function bindStaticEvents() {
  $('sheet-close').onclick = closeSheet;
  $('sheet-backdrop').onclick = (e) => { if (e.target.id === 'sheet-backdrop') closeSheet(); };

  // 只允許輸入數字，保持手機鍵盤輸入清爽
  [$('auth-phone'), $('fp-phone')].forEach((inp) => {
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 11); });
  });

  // 密碼顯示／隱藏切換
  $('btn-toggle-pw').onclick = () => {
    const inp = $('auth-password');
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    $('btn-toggle-pw').textContent = isPw ? '隱藏' : '顯示';
  };
  $('btn-toggle-fp-pw').onclick = () => {
    const inp = $('fp-new-pw');
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    $('btn-toggle-fp-pw').textContent = isPw ? '隱藏' : '顯示';
  };

  $('auth-qa-select').onchange = () => {
    $('auth-qa-custom').classList.toggle('hidden', $('auth-qa-select').value !== '__custom__');
  };

  $('tab-login').onclick = () => setAuthMode('login');
  $('tab-signup').onclick = () => setAuthMode('signup');

  // 切換至自助重設密碼
  $('btn-go-forgot').onclick = () => {
    showAuthError('');
    showAuthSuccess('');
    $('auth-tabs').classList.add('hidden');
    $('auth-form').classList.add('hidden');
    $('forgot-panel').classList.remove('hidden');
    $('fp-step-1').classList.remove('hidden');
    $('fp-step-2').classList.add('hidden');
    $('fp-phone').value = $('auth-phone').value;
  };
  $('btn-back-login').onclick = () => setAuthMode('login');
  $('btn-fp-prev').onclick = () => {
    showAuthError('');
    $('fp-step-2').classList.add('hidden');
    $('fp-step-1').classList.remove('hidden');
  };

  // 自助重設第 1 步：以電話查閱本人保安問題
  $('btn-fp-next').onclick = async () => {
    showAuthError('');
    if (!sb) return showAuthError('尚未填入 Publishable Key');
    const norm = normalizePhone($('fp-phone').value);
    if (!norm) return showAuthError('請輸入正確的 8 位香港電話號碼（例如：91234567）');

    $('btn-fp-next').disabled = true;
    try {
      const { data, error } = await sb.rpc('get_security_question_by_phone', { p_phone: norm });
      if (error) return showAuthError('查詢失敗：' + error.message);
      if (!data?.found) return showAuthError('找不到此電話號碼的保安問題設定，請檢查號碼是否正確。');
      state.fpPhone = norm;
      $('fp-question-text').textContent = data.question;
      $('fp-answer').value = '';
      $('fp-new-pw').value = '';
      $('fp-step-1').classList.add('hidden');
      $('fp-step-2').classList.remove('hidden');
    } finally {
      $('btn-fp-next').disabled = false;
    }
  };

  // 自助重設第 2 步：核對答案並直接重設密碼
  $('btn-fp-confirm').onclick = async () => {
    showAuthError('');
    const ans = $('fp-answer').value.trim();
    const newPw = $('fp-new-pw').value;
    if (!ans) return showAuthError('請輸入保安答案');
    if (newPw.length < 6) return showAuthError('新密碼須至少 6 個字元');

    $('btn-fp-confirm').disabled = true;
    try {
      const { data, error } = await sb.rpc('reset_password_with_qa', {
        p_phone: state.fpPhone, p_answer: ans, p_new_password: newPw
      });
      if (error) return showAuthError('重設失敗：' + error.message);
      if (!data?.ok) return showAuthError(data?.msg || '保安答案不正確，請再試');
      setAuthMode('login');
      $('auth-phone').value = state.fpPhone.slice(-8);
      $('auth-password').value = '';
      showAuthSuccess('密碼已重設成功！請用新密碼即時登入。');
    } finally {
      $('btn-fp-confirm').disabled = false;
    }
  };

  // 登入／註冊提交
  $('auth-form').onsubmit = async (e) => {
    e.preventDefault();
    showAuthError('');
    showAuthSuccess('');
    if (!sb) return showAuthError('尚未填入 Publishable Key，請先更新 GitHub 上嘅 app.js 第 5 行。');

    const normPhone = normalizePhone($('auth-phone').value);
    if (!normPhone) return showAuthError('請輸入正確的 8 位香港電話號碼（例如：91234567）');

    const password = $('auth-password').value;
    if (password.length < 6) return showAuthError('密碼長度須至少 6 個字元');

    const internalEmail = phoneToInternalEmail(normPhone);
    const btn = $('btn-auth-submit');
    btn.disabled = true;
    btn.textContent = '處理中...';

    try {
      if (state.authMode === 'login') {
        const { data, error } = await sb.auth.signInWithPassword({ email: internalEmail, password });
        if (error) {
          const msg = error.message || '';
          if (msg.includes('Invalid login credentials')) {
            showAuthError('電話號碼或密碼不正確；如首次使用，請按上方「註冊新帳戶」。');
          } else if (msg.includes('Email not confirmed')) {
            showAuthError('請先於 Supabase 關閉「Confirm email」開關並按 Save 後再試。');
          } else {
            showAuthError('登入失敗：' + msg);
          }
        } else if (data?.user && !state.user) {
          await onSignedIn(data.user);
        }
      } else {
        const qaQ = getSelectedQuestion();
        const qaA = $('auth-qa-answer').value.trim();
        const displayName = $('auth-name').value.trim() || normPhone.slice(-8);
        if (!qaQ) return showAuthError('請選擇或輸入保安提示問題');
        if (!qaA) return showAuthError('請輸入保安答案（供忘記密碼時自助重設用）');

        const { data, error } = await sb.auth.signUp({
          email: internalEmail,
          password,
          options: { data: { phone: normPhone, full_name: displayName } }
        });
        if (error) {
          const msg = error.message || '';
          if (msg.includes('already registered')) {
            showAuthError('此電話號碼已註冊。請切換至「登入帳戶」，或按「忘記密碼」自助重設。');
          } else {
            showAuthError('註冊失敗：' + msg);
          }
        } else if (data?.session?.user) {
          // 寫入保安提示問題（經加密儲存，導師及他人皆無權查閱）
          await sb.rpc('set_my_security_qa', { p_phone: normPhone, p_question: qaQ, p_answer: qaA });
          toast('註冊成功，歡迎使用 KNOT');
          if (!state.user) await onSignedIn(data.session.user);
        } else {
          showAuthError('帳戶已建立，但 Supabase 仍開啟了「Confirm email」開關。請到 Supabase 關閉該開關並按 Save 後再重新註冊。');
        }
      }
    } finally {
      btn.disabled = false;
      btn.textContent = state.authMode === 'login' ? '立即登入' : '註冊並立即登入';
    }
  };

  // 原生下拉式空間切換（點擊外部自動關閉）
  $('space-trigger').onclick = (e) => {
    e.stopPropagation();
    const dd = $('space-dropdown');
    const open = dd.classList.toggle('hidden');
    $('space-trigger').setAttribute('aria-expanded', String(!open));
  };
  document.addEventListener('click', () => {
    $('space-dropdown').classList.add('hidden');
    $('space-trigger').setAttribute('aria-expanded', 'false');
  });

  $('btn-privacy').onclick = () => {
    state.hideMoney = !state.hideMoney;
    $('ic-eye-open').classList.toggle('hidden', state.hideMoney);
    $('ic-eye-off').classList.toggle('hidden', !state.hideMoney);
    renderMain();
  };

  $('btn-quick-add').onclick = () => {
    if (!state.activeSpace) return;
    if (state.activeSpace.type === 'shop') openAddBookingSheet();
    else if (state.activeSpace.type === 'family') openBindInviteSheet();
    else toast('請於下方分頁管理平台資料');
  };
}

async function onSignedIn(user) {
  state.user = user;
  $('auth-screen').classList.add('hidden');
  $('app-shell').classList.remove('hidden');

  const inferredPhone = user.user_metadata?.phone || (user.email || '').split('@')[0];
  const { data: existingProf } = await sb.from('profiles').select('id, phone').eq('id', user.id).maybeSingle();
  if (!existingProf) {
    await sb.from('profiles').insert({
      id: user.id,
      email: user.email,
      phone: inferredPhone,
      full_name: user.user_metadata?.full_name || inferredPhone.slice(-8)
    });
  } else if (!existingProf.phone && inferredPhone) {
    await sb.from('profiles').update({ phone: inferredPhone }).eq('id', user.id);
  }

  // 檢查 URL 是否有家長邀請碼 (?invite=XXXX)
  const params = new URLSearchParams(window.location.search);
  const invite = params.get('invite');
  if (invite) {
    const { data } = await sb.rpc('bind_client_by_invite', { p_code: invite });
    if (data?.ok) toast(`已成功綁定學員「${data.client_name}」`);
    window.history.replaceState({}, '', window.location.pathname);
  }

  await loadSpaces();
}

async function loadSpaces() {
  const [{ data: prof }, { data: eb }, { data: owned }, { data: staffRows }, { data: famClients }] = await Promise.all([
    sb.from('profiles').select('*').eq('id', state.user.id).maybeSingle(),
    sb.rpc('get_public_early_bird_status'),
    sb.from('shops').select('*').eq('owner_id', state.user.id).order('created_at'),
    sb.from('staff_members').select('*, shops(*)').or(`user_id.eq.${state.user.id},email.ilike.${state.user.email}`),
    sb.from('clients').select('id').eq('parent_user_id', state.user.id)
  ]);

  state.profile = prof || { email: state.user.email, phone: state.user.user_metadata?.phone, is_platform_admin: false };
  if (eb) state.earlyBird = eb;

  const spaces = [];
  (owned || []).forEach((s) => spaces.push({
    type: 'shop', id: s.id, name: s.name, roleLabel: '店主管理', shop: s,
    perms: { view_finance: true, edit_clients: true, manage_schedule: true, bulk_cancel: true, manage_settings: true, is_owner: true }
  }));
  (staffRows || []).forEach((st) => {
    if (st.shops && !spaces.find((x) => x.id === st.shops.id)) {
      spaces.push({
        type: 'shop', id: st.shops.id, name: st.shops.name, roleLabel: `導師（${st.name}）`, shop: st.shops,
        perms: {
          view_finance: st.perm_view_finance, edit_clients: st.perm_edit_clients,
          manage_schedule: st.perm_manage_schedule, bulk_cancel: st.perm_bulk_cancel,
          manage_settings: st.perm_manage_settings, is_owner: false
        }
      });
    }
  });
  spaces.push({ type: 'family', id: 'family', name: '家庭行程', roleLabel: `家長端（${(famClients || []).length} 位學員）` });
  if (state.profile.is_platform_admin) {
    spaces.push({ type: 'admin', id: 'admin', name: '平台管理', roleLabel: '系統管理員' });
  }

  state.spaces = spaces;
  const keep = state.activeSpace && spaces.find((s) => s.id === state.activeSpace.id);
  state.activeSpace = keep || (spaces.find((s) => s.type === 'shop') || spaces[0]);
  state.tab = state.activeSpace.type === 'shop' ? 'schedule' : state.activeSpace.type === 'family' ? 'fam_schedule' : 'adm_orders';

  renderTopDropdown();
  await loadSpaceData();
}

function renderTopDropdown() {
  const sp = state.activeSpace;
  $('space-avatar').textContent = sp.name.slice(0, 2);
  $('space-name').textContent = sp.name;
  $('space-role').textContent = sp.roleLabel;

  const shops = state.spaces.filter((s) => s.type === 'shop');
  const others = state.spaces.filter((s) => s.type !== 'shop');

  let html = '<div class="dd-group-title">商戶空間</div>';
  if (!shops.length) {
    html += '<div class="muted" style="padding:6px 10px;">尚未建立商戶</div>';
  } else {
    shops.forEach((s) => {
      html += `<button class="dd-item ${s.id === sp.id ? 'active' : ''}" data-switch="${s.id}">
        <span>${esc(s.name)}</span><span class="dd-sub">${esc(s.roleLabel)}</span></button>`;
    });
  }
  html += `<button class="dd-item" id="dd-new-shop" style="color:var(--primary);font-weight:600;">+ 建立新商戶（免費試用 14 日）</button>`;
  html += '<div class="dd-sep"></div><div class="dd-group-title">個人與其他身份</div>';
  others.forEach((s) => {
    html += `<button class="dd-item ${s.id === sp.id ? 'active' : ''}" data-switch="${s.id}">
      <span>${esc(s.name)}</span><span class="dd-sub">${esc(s.roleLabel)}</span></button>`;
  });

  const dd = $('space-dropdown');
  dd.innerHTML = html;
  dd.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.onclick = async () => {
      state.activeSpace = state.spaces.find((x) => x.id === btn.dataset.switch);
      state.tab = state.activeSpace.type === 'shop' ? 'schedule' : state.activeSpace.type === 'family' ? 'fam_schedule' : 'adm_orders';
      renderTopDropdown();
      await loadSpaceData();
    };
  });
  $('dd-new-shop').onclick = openCreateShopSheet;
}

async function loadSpaceData() {
  const sp = state.activeSpace;
  if (sp.type === 'shop') {
    const sid = sp.id;
    const [b, p, st, c, bk, py, rq, nt, nr, ms] = await Promise.all([
      sb.from('branches').select('*').eq('shop_id', sid).order('name'),
      sb.from('packages').select('*').eq('shop_id', sid).eq('is_active', true).order('price'),
      sb.from('staff_members').select('*').eq('shop_id', sid),
      sb.from('clients').select('*').eq('shop_id', sid).order('name'),
      sb.from('bookings').select('*').eq('shop_id', sid).order('booking_date').order('start_time'),
      sb.from('payments').select('*').eq('shop_id', sid).order('created_at', { ascending: false }),
      sb.from('reschedule_requests').select('*').eq('shop_id', sid).eq('status', 'pending').order('created_at', { ascending: false }),
      sb.from('notices').select('*').eq('shop_id', sid).order('created_at', { ascending: false }).limit(15),
      sb.from('notice_responses').select('*'),
      sb.from('shop_monthly_stats').select('*').eq('shop_id', sid).eq('year_month', ymStr()).maybeSingle()
    ]);
    Object.assign(state.data, {
      branches: b.data || [], packages: p.data || [], staff: st.data || [], clients: c.data || [],
      bookings: bk.data || [], payments: py.data || [], reschedules: rq.data || [],
      notices: nt.data || [], noticeResponses: nr.data || [], stats: ms.data
    });
  } else if (sp.type === 'family') {
    const { data: fc } = await sb.from('clients').select('*').eq('parent_user_id', state.user.id);
    const fClients = fc || [];
    const shopIds = [...new Set(fClients.map((x) => x.shop_id))];
    const clientIds = fClients.map((x) => x.id);
    const [sh, bk, py, nt, nr] = shopIds.length ? await Promise.all([
      sb.from('shops').select('*').in('id', shopIds),
      sb.from('bookings').select('*').in('client_id', clientIds).order('booking_date').order('start_time'),
      sb.from('payments').select('*').in('client_id', clientIds).order('created_at', { ascending: false }),
      sb.from('notices').select('*').in('shop_id', shopIds).order('created_at', { ascending: false }).limit(20),
      sb.from('notice_responses').select('*').eq('parent_user_id', state.user.id)
    ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];

    const shopMap = {};
    (sh.data || []).forEach((s) => { shopMap[s.id] = s; sb.rpc('record_parent_view', { p_shop_id: s.id }); });
    Object.assign(state.data, {
      familyClients: fClients, familyShops: shopMap, familyBookings: bk.data || [],
      familyPayments: py.data || [], familyNotices: nt.data || [], familyResponses: nr.data || []
    });
  } else if (sp.type === 'admin') {
    const [ord, sh, cfg] = await Promise.all([
      sb.from('platform_orders').select('*').order('created_at', { ascending: false }),
      sb.from('shops').select('*').order('created_at', { ascending: false }),
      sb.from('platform_settings').select('*').eq('id', 1).maybeSingle()
    ]);
    Object.assign(state.data, { adminOrders: ord.data || [], adminShops: sh.data || [], platformCfg: cfg.data });
  }
  renderBanner();
  renderBottomNav();
  renderMain();
}

function renderBanner() {
  const banner = $('status-banner');
  const shell = $('app-shell');
  banner.classList.add('hidden');
  shell.classList.remove('has-banner');

  if (state.activeSpace?.type !== 'shop') return;
  const shop = state.activeSpace.shop;
  const frozen = isShopFrozen(shop);
  const left = daysUntil(shop.current_period_end);

  if (frozen) {
    banner.className = 'status-banner warn';
    banner.innerHTML = `<span>寬限凍結期：可繼續預約及扣節，暫停新增學員及加節。</span>
      <button class="btn btn-warn btn-sm" id="banner-go-plan">前往續訂</button>`;
    shell.classList.add('has-banner');
  } else if (left <= 5) {
    banner.className = 'status-banner amber';
    banner.innerHTML = `<span>方案將於 ${Math.max(left, 0)} 日後到期（${fmtDate(shop.current_period_end)}）。</span>
      <button class="btn btn-outline btn-sm" id="banner-go-plan">續期／轉年繳</button>`;
    shell.classList.add('has-banner');
  }
  if ($('banner-go-plan')) {
    $('banner-go-plan').onclick = () => { state.tab = 'settings'; renderBottomNav(); renderMain(); };
  }
}

function renderBottomNav() {
  const sp = state.activeSpace;
  const pendingPay = state.data.payments.filter((p) => p.status === 'pending').length;
  const unreadNotice = state.data.familyNotices.filter((n) => !state.data.familyResponses.some((r) => r.notice_id === n.id)).length;
  const pendingAdmin = state.data.adminOrders.filter((o) => o.status === 'pending').length;

  let items = [];
  if (sp.type === 'shop') {
    items = [
      { id: 'schedule', label: '日程', icon: ICONS.cal },
      { id: 'clients', label: '名單', icon: ICONS.users },
      ...(sp.perms.view_finance ? [{ id: 'finance', label: '帳務', icon: ICONS.wallet, badge: pendingPay }] : []),
      { id: 'settings', label: '設定', icon: ICONS.gear }
    ];
  } else if (sp.type === 'family') {
    items = [
      { id: 'fam_schedule', label: '行程', icon: ICONS.cal },
      { id: 'fam_packages', label: '套票', icon: ICONS.wallet },
      { id: 'fam_notices', label: '通知', icon: ICONS.bell, badge: unreadNotice },
      { id: 'fam_settings', label: '設定', icon: ICONS.gear }
    ];
  } else {
    items = [
      { id: 'adm_orders', label: '訂單', icon: ICONS.wallet, badge: pendingAdmin },
      { id: 'adm_shops', label: '商戶', icon: ICONS.users },
      { id: 'adm_promo', label: '優惠', icon: ICONS.gear },
      { id: 'adm_me', label: '帳戶', icon: ICONS.cal }
    ];
  }

  const nav = $('bottom-nav');
  nav.style.gridTemplateColumns = `repeat(${items.length}, 1fr)`;
  nav.innerHTML = items.map((it) => `
    <button class="nav-item ${state.tab === it.id ? 'active' : ''}" data-tab="${it.id}">
      ${it.icon}<span>${it.label}</span>
      ${it.badge ? `<span class="nav-badge">${it.badge}</span>` : ''}
    </button>`).join('');
  nav.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => { state.tab = b.dataset.tab; renderBottomNav(); renderMain(); };
  });
}

function renderMain() {
  const t = state.tab;
  if (t === 'schedule') renderShopSchedule();
  else if (t === 'clients') renderShopClients();
  else if (t === 'finance') renderShopFinance();
  else if (t === 'settings') renderShopSettings();
  else if (t === 'fam_schedule') renderFamilySchedule();
  else if (t === 'fam_packages') renderFamilyPackages();
  else if (t === 'fam_notices') renderFamilyNotices();
  else if (t === 'fam_settings') renderAccountSettings(false);
  else if (t === 'adm_orders') renderAdminOrders();
  else if (t === 'adm_shops') renderAdminShops();
  else if (t === 'adm_promo') renderAdminPromo();
  else renderAccountSettings(true);
}

// ==========================================
// 4. 商戶端：日程、今日焦點、月曆與緊急停課
// ==========================================
function renderShopSchedule() {
  const d = state.data;
  const today = todayStr();
  const todayBookings = d.bookings.filter((b) => b.booking_date === today && b.status !== 'cancelled');
  const lowClients = d.clients.filter((c) => c.status === 'active' && c.remaining_sessions <= 1);
  const dayBookings = d.bookings.filter((b) => b.booking_date === state.selectedDate);
  const clientMap = Object.fromEntries(d.clients.map((c) => [c.id, c]));
  const branchMap = Object.fromEntries(d.branches.map((b) => [b.id, b]));

  const firstDay = new Date(state.calYear, state.calMonth, 1).getDay();
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
  const ymPrefix = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}`;
  const busyDates = new Set(d.bookings.filter((b) => b.booking_date.startsWith(ymPrefix) && b.status !== 'cancelled').map((b) => b.booking_date));

  let calHtml = ['日', '一', '二', '三', '四', '五', '六'].map((w) => `<div class="cal-wd">${w}</div>`).join('');
  for (let i = 0; i < firstDay; i++) calHtml += '<div></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${ymPrefix}-${String(day).padStart(2, '0')}`;
    calHtml += `<button class="cal-day ${ds === today ? 'today' : ''} ${ds === state.selectedDate ? 'selected' : ''}" data-day="${ds}">
      <span>${day}</span>${busyDates.has(ds) ? '<span class="cal-dot"></span>' : ''}</button>`;
  }

  $('main-content').innerHTML = `
    <div class="card">
      <button class="collapse-btn" id="toggle-today">
        <span class="row" style="gap:6px;"><span class="tri ${state.todayOpen ? 'open' : ''}">${ICONS.tri}</span><strong class="card-title">今日焦點（${today}）</strong></span>
        <span class="tag">${todayBookings.length} 節課堂</span>
      </button>
      <div class="${state.todayOpen ? 'mt-10' : 'hidden'}">
        <div class="kpi-grid">
          <div class="kpi-box"><div class="kpi-val">${todayBookings.length}</div><div class="kpi-lbl">今日課堂／預約</div></div>
          <div class="kpi-box"><div class="kpi-val">${d.reschedules.length}</div><div class="kpi-lbl">待批改期申請</div></div>
          <div class="kpi-box"><div class="kpi-val">${lowClients.length}</div><div class="kpi-lbl">僅剩 1 節或以下</div></div>
          <div class="kpi-box"><div class="kpi-val">${d.payments.filter((p) => p.status === 'pending').length}</div><div class="kpi-lbl">待核實續費收款</div></div>
        </div>
        <div class="row-wrap">
          <button class="btn btn-warn btn-sm" id="btn-emergency">緊急停課／惡劣天氣安排</button>
          <button class="btn btn-outline btn-sm" id="btn-add-booking">+ 新增單節預約</button>
        </div>
        ${d.reschedules.length ? `<div class="mt-10">
          <div class="muted" style="font-weight:600;margin-bottom:4px;">待批改期申請</div>
          ${d.reschedules.map((r) => {
            const c = clientMap[r.client_id];
            return `<div class="list-item">
              <div class="row"><strong>${esc(c?.name || '學員')}</strong><span class="tag amber">改至 ${r.proposed_date} ${esc(r.proposed_start_time)}</span></div>
              <div class="muted">${esc(r.reason || '家長申請調堂')}</div>
              <div class="row-wrap mt-6">
                <button class="btn btn-sage btn-sm" data-app-rq="${r.id}">批准改期</button>
                <button class="btn btn-outline btn-sm" data-rej-rq="${r.id}">拒絕</button>
              </div>
            </div>`;
          }).join('')}
        </div>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="cal-head">
        <button class="icon-btn" id="cal-prev">${ICONS.left}</button>
        <strong>${state.calYear} 年 ${state.calMonth + 1} 月</strong>
        <button class="icon-btn" id="cal-next">${ICONS.right}</button>
      </div>
      <div class="cal-grid">${calHtml}</div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3 class="card-title">${state.selectedDate} 課堂安排</h3>
        <span class="muted">${dayBookings.length} 節</span>
      </div>
      ${!dayBookings.length ? '<p class="muted">當日未有課堂安排，可按右上角「+」新增預約。</p>' : dayBookings.map((b) => {
        const c = clientMap[b.client_id];
        const br = branchMap[b.branch_id];
        const done = b.status === 'completed';
        const cancelled = b.status === 'cancelled';
        return `<div class="list-item ${cancelled ? 'greyed' : ''}">
          <div class="row">
            <div>
              <strong>${esc(b.start_time)} · ${esc(c?.name || '學員')}</strong>
              <div class="muted">${br ? esc(br.name) + ' · ' : ''}${b.staff_name ? esc(b.staff_name) + ' · ' : ''}剩餘 ${c?.remaining_sessions ?? 0} 節</div>
            </div>
            <span class="tag ${done ? 'sage' : cancelled ? 'grey' : b.status === 'online' ? 'amber' : ''}">
              ${done ? '已出席扣節' : cancelled ? '已停課取消' : b.status === 'online' ? '改網上課堂' : '已預約'}
            </span>
          </div>
          ${!cancelled ? `<div class="row-wrap mt-6">
            ${done
              ? `<button class="btn btn-outline btn-sm" data-undo-bk="${b.id}">撤銷扣節</button>`
              : `<button class="btn btn-primary btn-sm" data-attend-bk="${b.id}">出席並扣 1 節</button>`}
            <button class="btn btn-ghost btn-sm" data-cancel-bk="${b.id}">取消</button>
          </div>` : ''}
        </div>`;
      }).join('')}
    </div>`;

  $('toggle-today').onclick = () => { state.todayOpen = !state.todayOpen; renderShopSchedule(); };
  $('btn-emergency').onclick = openEmergencySheet;
  $('btn-add-booking').onclick = openAddBookingSheet;
  $('cal-prev').onclick = () => { state.calMonth--; if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; } renderShopSchedule(); };
  $('cal-next').onclick = () => { state.calMonth++; if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; } renderShopSchedule(); };
  document.querySelectorAll('[data-day]').forEach((el) => { el.onclick = () => { state.selectedDate = el.dataset.day; renderShopSchedule(); }; });

  document.querySelectorAll('[data-attend-bk]').forEach((btn) => {
    btn.onclick = async () => {
      const bk = d.bookings.find((x) => x.id === btn.dataset.attendBk);
      const { error: e1 } = await sb.rpc('adjust_client_sessions', { p_client_id: bk.client_id, p_delta: -1, p_reason: `出席課堂（${bk.booking_date} ${bk.start_time}）` });
      if (e1) return toast(e1.message);
      await sb.from('bookings').update({ status: 'completed' }).eq('id', bk.id);
      toast('已標記出席並扣減 1 節');
      await loadSpaceData();
    };
  });

  document.querySelectorAll('[data-undo-bk]').forEach((btn) => {
    btn.onclick = async () => {
      const bk = d.bookings.find((x) => x.id === btn.dataset.undoBk);
      const { error: e1 } = await sb.rpc('adjust_client_sessions', { p_client_id: bk.client_id, p_delta: 1, p_reason: `撤銷扣節（${bk.booking_date} ${bk.start_time}）`, p_is_undo: true });
      if (e1) return toast(e1.message);
      await sb.from('bookings').update({ status: 'scheduled' }).eq('id', bk.id);
      toast('已撤銷扣節並退回 1 節');
      await loadSpaceData();
    };
  });

  document.querySelectorAll('[data-cancel-bk]').forEach((btn) => {
    btn.onclick = async () => {
      await sb.from('bookings').update({ status: 'cancelled' }).eq('id', btn.dataset.cancelBk);
      toast('已取消該節課堂');
      await loadSpaceData();
    };
  });

  document.querySelectorAll('[data-app-rq]').forEach((btn) => {
    btn.onclick = async () => {
      const rq = d.reschedules.find((x) => x.id === btn.dataset.appRq);
      await sb.from('bookings').update({ booking_date: rq.proposed_date, start_time: rq.proposed_start_time }).eq('id', rq.booking_id);
      await sb.from('reschedule_requests').update({ status: 'approved' }).eq('id', rq.id);
      toast('已批准改期並更新雙方日程');
      await loadSpaceData();
    };
  });

  document.querySelectorAll('[data-rej-rq]').forEach((btn) => {
    btn.onclick = async () => {
      await sb.from('reschedule_requests').update({ status: 'rejected' }).eq('id', btn.dataset.rejRq);
      toast('已拒絕改期申請');
      await loadSpaceData();
    };
  });
}

function openAddBookingSheet() {
  const activeClients = state.data.clients.filter((c) => c.status !== 'inactive');
  const visibleBranches = state.data.branches.filter((b) => !b.is_hidden);
  if (!activeClients.length) { toast('請先於「名單」新增學員'); return; }
  openSheet('新增課堂預約', `
    <label class="field-label">選擇學員</label>
    <select id="bk-client" class="select">${activeClients.map((c) => `<option value="${c.id}">${esc(c.name)}（剩 ${c.remaining_sessions} 節）</option>`).join('')}</select>
    <label class="field-label">日期</label>
    <input id="bk-date" class="input" type="date" value="${state.selectedDate}" />
    <label class="field-label">開始時間</label>
    <input id="bk-time" class="input" type="time" value="10:00" />
    ${visibleBranches.length ? `<label class="field-label">場地／分店</label>
      <select id="bk-branch" class="select"><option value="">不指定</option>${visibleBranches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>` : ''}
    <label class="field-label">負責導師（選填）</label>
    <input id="bk-staff" class="input" placeholder="例如：陳教練" />
    <button id="save-bk" class="btn btn-primary btn-full mt-14">儲存預約</button>
  `);
  $('save-bk').onclick = async () => {
    const { error } = await sb.from('bookings').insert({
      shop_id: state.activeSpace.id,
      client_id: $('bk-client').value,
      branch_id: $('bk-branch')?.value || null,
      staff_name: $('bk-staff').value.trim(),
      booking_date: $('bk-date').value,
      start_time: $('bk-time').value
    });
    if (error) return toast('儲存失敗：' + error.message);
    closeSheet(); toast('已新增預約'); await loadSpaceData();
  };
}

function openEmergencySheet() {
  openSheet('今日緊急停課／惡劣天氣安排', `
    <label class="field-label">適用日期</label>
    <input id="em-date" class="input" type="date" value="${state.selectedDate}" />
    <label class="field-label">處理方式</label>
    <select id="em-type" class="select">
      <option value="cancel_all">全部課堂取消（保留節數）</option>
      <option value="online">改為網上課堂</option>
      <option value="cancel_slot">只取消指定時段</option>
      <option value="normal">照常上課通知</option>
    </select>
    <label class="field-label">公告內容（家長端顯示及 WhatsApp 複製）</label>
    <textarea id="em-content" class="textarea">受惡劣天氣影響，本日課堂將暫停一次，原有課節將自動保留，家長可於系統回覆「知道」或「想改期」。</textarea>
    <button id="em-publish" class="btn btn-warn btn-full mt-14">公布並同步更新當日課堂</button>
  `);
  $('em-publish').onclick = async () => {
    const dt = $('em-date').value;
    const type = $('em-type').value;
    const content = $('em-content').value.trim();
    const titles = { cancel_all: '惡劣天氣停課通知', online: '改為網上課堂通知', cancel_slot: '部分時段停課通知', normal: '課堂照常進行通知' };
    await sb.from('notices').insert({ shop_id: state.activeSpace.id, notice_date: dt, action_type: type, title: titles[type], content });
    if (type === 'cancel_all') {
      await sb.from('bookings').update({ status: 'cancelled' }).eq('shop_id', state.activeSpace.id).eq('booking_date', dt).eq('status', 'scheduled');
    } else if (type === 'online') {
      await sb.from('bookings').update({ status: 'online' }).eq('shop_id', state.activeSpace.id).eq('booking_date', dt).eq('status', 'scheduled');
    }
    if (navigator.clipboard) navigator.clipboard.writeText(`【${state.activeSpace.name}｜${titles[type]}】\n日期：${dt}\n${content}`).catch(() => {});
    closeSheet(); toast('已發布通知並複製 WhatsApp 公告內容'); await loadSpaceData();
  };
}

// ==========================================
// 5. 商戶端：名單（搜尋、狀態、堂數總帳、CSV 匯入匯出）
// ==========================================
function renderShopClients() {
  const shop = state.activeSpace.shop;
  const frozen = isShopFrozen(shop);
  let list = [...state.data.clients];
  if (state.clientFilter !== 'all') list = list.filter((c) => c.status === state.clientFilter);
  if (state.clientSearch) {
    const q = state.clientSearch.toLowerCase();
    list = list.filter((c) => [c.name, c.parent_name, c.phone].some((x) => String(x || '').toLowerCase().includes(q)));
  }
  if (state.clientSort === 'low') list.sort((a, b) => a.remaining_sessions - b.remaining_sessions);
  else list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

  $('main-content').innerHTML = `
    <div class="search-wrap">
      ${ICONS.search}
      <input id="cli-search" class="input" placeholder="搜尋學員、家長姓名或電話" value="${esc(state.clientSearch)}" />
    </div>
    <div class="pill-bar">
      ${[['active', '在讀'], ['paused', '暫停'], ['inactive', '已退學'], ['all', '全部']].map(([k, l]) =>
        `<button class="pill ${state.clientFilter === k ? 'active' : ''}" data-cf="${k}">${l}</button>`).join('')}
      <button class="pill" id="cli-sort">${state.clientSort === 'low' ? '排序：剩餘節數' : '排序：姓名'}</button>
    </div>
    <div class="row-wrap" style="margin-bottom:10px;">
      <button class="btn btn-primary btn-sm" id="btn-new-client" ${frozen ? 'disabled' : ''}>+ 新增學員</button>
      <button class="btn btn-outline btn-sm" id="btn-csv-import" ${frozen ? 'disabled' : ''}>匯入 CSV</button>
      <button class="btn btn-outline btn-sm" id="btn-csv-export">匯出 Excel (CSV)</button>
    </div>

    ${!list.length ? '<div class="card"><p class="muted">暫無符合條件的學員資料。</p></div>' : list.map((c) => `
      <div class="card">
        <div class="row">
          <div>
            <strong>${esc(c.name)}</strong> ${c.parent_name ? `<span class="muted">（家長：${esc(c.parent_name)}）</span>` : ''}
            <div class="muted">到期日：${fmtDate(c.sessions_expire_at)}${shop.mod_points ? ` · 積分 ${c.points}` : ''}</div>
          </div>
          <span class="tag ${c.remaining_sessions <= 1 ? 'warn' : 'sage'}">剩餘 ${c.remaining_sessions} 節</span>
        </div>
        <div class="row-wrap mt-10">
          <button class="btn btn-outline btn-sm" data-edit-cli="${c.id}">編輯／調節</button>
          <button class="btn btn-outline btn-sm" data-logs-cli="${c.id}">堂數紀錄</button>
          <button class="btn btn-sage btn-sm" data-invite-cli="${c.id}">${ICONS.wa} 綁定連結</button>
          ${c.remaining_sessions <= 1 ? `<button class="btn btn-warn btn-sm" data-remind-cli="${c.id}">續費提醒</button>` : ''}
        </div>
      </div>`).join('')}`;

  $('cli-search').oninput = (e) => { state.clientSearch = e.target.value; renderShopClients(); };
  document.querySelectorAll('[data-cf]').forEach((b) => { b.onclick = () => { state.clientFilter = b.dataset.cf; renderShopClients(); }; });
  $('cli-sort').onclick = () => { state.clientSort = state.clientSort === 'low' ? 'name' : 'low'; renderShopClients(); };
  $('btn-new-client').onclick = () => openClientSheet(null);
  $('btn-csv-export').onclick = exportClientsCSV;
  $('btn-csv-import').onclick = openImportCSVSheet;

  document.querySelectorAll('[data-edit-cli]').forEach((b) => { b.onclick = () => openClientSheet(state.data.clients.find((x) => x.id === b.dataset.editCli)); });
  document.querySelectorAll('[data-logs-cli]').forEach((b) => { b.onclick = () => openSessionLogsSheet(b.dataset.logsCli); });
  document.querySelectorAll('[data-invite-cli]').forEach((b) => {
    b.onclick = () => {
      const c = state.data.clients.find((x) => x.id === b.dataset.inviteCli);
      const link = `${window.location.origin}${window.location.pathname}?invite=${c.invite_code}`;
      const msg = `你好！這是【${state.activeSpace.name}】為「${c.name}」建立的課節查詢連結：\n${link}\n點擊並以電話號碼登入後，即可隨時查閱剩餘節數、行程及續購套餐。`;
      if (c.phone) openWhatsApp(c.phone, msg);
      else { navigator.clipboard?.writeText(msg); toast('已複製家長邀請訊息'); }
    };
  });
  document.querySelectorAll('[data-remind-cli]').forEach((b) => {
    b.onclick = () => {
      const c = state.data.clients.find((x) => x.id === b.dataset.remindCli);
      openWhatsApp(c.phone, `你好！溫馨提示，【${c.name}】於【${state.activeSpace.name}】現時剩餘 ${c.remaining_sessions} 節課堂，如需續期可直接於系統「家庭行程 → 套票」選購，謝謝！`);
    };
  });
}

function openClientSheet(c) {
  const frozen = isShopFrozen(state.activeSpace.shop);
  openSheet(c ? `編輯學員：${c.name}` : '新增學員', `
    <label class="field-label">學員姓名</label>
    <input id="c-name" class="input" value="${esc(c?.name || '')}" />
    <label class="field-label">家長姓名</label>
    <input id="c-parent" class="input" value="${esc(c?.parent_name || '')}" />
    <label class="field-label">家長 WhatsApp 電話（含 852）</label>
    <input id="c-phone" class="input" type="tel" inputmode="numeric" value="${esc(c?.phone || '852')}" />
    <label class="field-label">狀態</label>
    <select id="c-status" class="select">
      <option value="active" ${c?.status === 'active' ? 'selected' : ''}>在讀</option>
      <option value="paused" ${c?.status === 'paused' ? 'selected' : ''}>暫停</option>
      <option value="inactive" ${c?.status === 'inactive' ? 'selected' : ''}>已退學</option>
    </select>
    <label class="field-label">套票到期日（選填）</label>
    <input id="c-exp" class="input" type="date" value="${c?.sessions_expire_at || ''}" />
    ${!c ? `<label class="field-label">初始節數</label><input id="c-init-sess" class="input" type="number" inputmode="numeric" value="4" />` : `
      <label class="field-label">手動調整節數（現餘 ${c.remaining_sessions} 節，填正數加節、負數扣節）</label>
      <input id="c-delta" class="input" type="number" placeholder="0" ${frozen ? 'max="0"' : ''} />
      <input id="c-reason" class="input mt-6" placeholder="調整原因（將寫入堂數總帳）" />
    `}
    <button id="save-cli" class="btn btn-primary btn-full mt-14">儲存資料</button>
  `);
  $('save-cli').onclick = async () => {
    const payload = {
      name: $('c-name').value.trim(), parent_name: $('c-parent').value.trim(),
      phone: $('c-phone').value.trim(), status: $('c-status').value,
      sessions_expire_at: $('c-exp').value || null
    };
    if (!payload.name) return toast('請填寫學員姓名');
    if (!c) {
      payload.shop_id = state.activeSpace.id;
      payload.remaining_sessions = parseInt($('c-init-sess').value || '0', 10);
      const { error } = await sb.from('clients').insert(payload);
      if (error) return toast('新增失敗：' + error.message);
    } else {
      await sb.from('clients').update(payload).eq('id', c.id);
      const delta = parseInt($('c-delta').value || '0', 10);
      if (delta !== 0) {
        const { error } = await sb.rpc('adjust_client_sessions', { p_client_id: c.id, p_delta: delta, p_reason: $('c-reason').value.trim() || '商戶手動調整' });
        if (error) return toast(error.message);
      }
    }
    closeSheet(); toast('已儲存學員資料'); await loadSpaceData();
  };
}

async function openSessionLogsSheet(clientId) {
  const { data: logs } = await sb.from('session_logs').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(40);
  openSheet('堂數變動總帳', !(logs || []).length ? '<p class="muted">暫無變動紀錄。</p>' : logs.map((l) => `
    <div class="list-item">
      <div class="row">
        <strong>${esc(l.reason)}</strong>
        <span class="tag ${l.delta > 0 ? 'sage' : 'warn'}">${l.delta > 0 ? '+' : ''}${l.delta} 節</span>
      </div>
      <div class="muted">${new Date(l.created_at).toLocaleString('zh-HK')} · 操作：${esc(l.actor_name)} · 餘額 ${l.before_balance} → ${l.after_balance}</div>
    </div>`).join(''));
}

function exportClientsCSV() {
  const rows = [['學員姓名', '家長姓名', '電話', '狀態', '剩餘節數', '到期日', '邀請碼']];
  state.data.clients.forEach((c) => rows.push([c.name, c.parent_name, c.phone, c.status, c.remaining_sessions, c.sessions_expire_at || '', c.invite_code]));
  const csv = '\uFEFF' + rows.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `${state.activeSpace.name}_學員名單_${todayStr()}.csv`;
  a.click();
  toast('已匯出 Excel 兼容 CSV 檔案');
}

function openImportCSVSheet() {
  openSheet('批量匯入學員（CSV／Excel 貼上）', `
    <p class="muted">每行一位學員，以逗號分隔：<code>學員姓名,家長姓名,電話,剩餘節數</code></p>
    <textarea id="csv-raw" class="textarea" placeholder="陳樂兒,陳太,85291234567,8&#10;林子軒,林生,85298765432,4"></textarea>
    <button id="do-import" class="btn btn-primary btn-full mt-14">立即匯入</button>
  `);
  $('do-import').onclick = async () => {
    const lines = $('csv-raw').value.split('\n').map((l) => l.trim()).filter(Boolean);
    const items = lines.map((l) => {
      const [name, parent_name = '', phone = '', sess = '0'] = l.split(',').map((s) => s.trim());
      return { shop_id: state.activeSpace.id, name, parent_name, phone, remaining_sessions: parseInt(sess, 10) || 0 };
    }).filter((x) => x.name);
    if (!items.length) return toast('未偵測到有效學員資料');
    const { error } = await sb.from('clients').insert(items);
    if (error) return toast('匯入失敗：' + error.message);
    closeSheet(); toast(`已成功匯入 ${items.length} 位學員`); await loadSpaceData();
  };
}

// ==========================================
// 6. 商戶端：帳務（待核實、撤銷、導師堂數、月度價值報告）
// ==========================================
function renderShopFinance() {
  const d = state.data;
  const frozen = isShopFrozen(state.activeSpace.shop);
  const clientMap = Object.fromEntries(d.clients.map((c) => [c.id, c]));
  const ym = ymStr();
  const monthRev = d.payments.filter((p) => p.status === 'verified' && String(p.verified_at || p.created_at).startsWith(ym)).reduce((s, x) => s + Number(x.amount), 0);

  const coachMap = {};
  d.bookings.filter((b) => b.status === 'completed' && b.booking_date.startsWith(ym)).forEach((b) => {
    const k = b.staff_name || '未指定導師';
    coachMap[k] = (coachMap[k] || 0) + 1;
  });

  const filtered = d.payments.filter((p) => state.paySubTab === 'pending' ? p.status === 'pending' : state.paySubTab === 'verified' ? p.status === 'verified' : ['rejected', 'cancelled', 'expired'].includes(p.status));

  $('main-content').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-val">${fmtMoney(monthRev)}</div><div class="kpi-lbl">本月已入帳金額</div></div>
      <div class="kpi-box"><div class="kpi-val">${d.payments.filter((p) => p.status === 'pending').length}</div><div class="kpi-lbl">待核實收款</div></div>
    </div>

    <div class="card">
      <h3 class="card-title">本月系統價值報告（${ym}）</h3>
      <p class="muted mt-6">本月家長自行查看節數 <strong>${d.stats?.parent_views || 0} 次</strong>；發出停課通知 <strong>${d.notices.filter((n) => n.notice_date.startsWith(ym)).length} 次</strong>；現有 <strong>${d.clients.filter((c) => c.status === 'active' && c.remaining_sessions <= 1).length} 位</strong>學員僅剩 1 節或以下。</p>
      ${Object.keys(coachMap).length ? `<div class="list-item"><strong class="muted">導師本月已授課堂數（供計糧參考）</strong>
        ${Object.entries(coachMap).map(([k, v]) => `<div class="row mt-6"><span>${esc(k)}</span><span class="tag">${v} 節</span></div>`).join('')}</div>` : ''}
    </div>

    <div class="pill-bar">
      ${[['pending', '待核實'], ['verified', '已入帳'], ['closed', '已取消／過期']].map(([k, l]) =>
        `<button class="pill ${state.paySubTab === k ? 'active' : ''}" data-pt="${k}">${l}</button>`).join('')}
    </div>

    ${!filtered.length ? '<div class="card"><p class="muted">此分類暫無收款紀錄。</p></div>' : filtered.map((p) => {
      const c = clientMap[p.client_id];
      return `<div class="card">
        <div class="row">
          <div>
            <strong>${esc(c?.name || '學員')} · ${esc(p.package_name_snapshot)}</strong>
            <div class="muted">+${p.sessions_count} 節 · ${fmtDate(p.created_at)}</div>
          </div>
          <strong>${fmtMoney(p.amount)}</strong>
        </div>
        <div class="row-wrap mt-10">
          ${p.status === 'pending' ? `
            <button class="btn btn-sage btn-sm" data-ver-pay="${p.id}" ${frozen ? 'disabled' : ''}>核實並加節</button>
            <button class="btn btn-outline btn-sm" data-wa-pay="${p.id}">${ICONS.wa} 聯絡家長</button>
            <button class="btn btn-warn btn-sm" data-rej-pay="${p.id}">駁回</button>
          ` : p.status === 'verified' ? `
            <button class="btn btn-outline btn-sm" data-undo-pay="${p.id}">撤銷核實</button>
          ` : `<span class="tag grey">${p.status === 'cancelled' ? '家長已取消' : '已駁回'}</span>`}
        </div>
      </div>`;
    }).join('')}`;

  document.querySelectorAll('[data-pt]').forEach((b) => { b.onclick = () => { state.paySubTab = b.dataset.pt; renderShopFinance(); }; });
  document.querySelectorAll('[data-ver-pay]').forEach((b) => {
    b.onclick = async () => {
      const p = d.payments.find((x) => x.id === b.dataset.verPay);
      const { error } = await sb.rpc('adjust_client_sessions', { p_client_id: p.client_id, p_delta: p.sessions_count, p_reason: `核實套票：${p.package_name_snapshot}` });
      if (error) return toast(error.message);
      await sb.from('payments').update({ status: 'verified', verified_at: new Date().toISOString() }).eq('id', p.id);
      toast(`已核實入帳並為學員增加 ${p.sessions_count} 節`); await loadSpaceData();
    };
  });
  document.querySelectorAll('[data-undo-pay]').forEach((b) => {
    b.onclick = async () => {
      const p = d.payments.find((x) => x.id === b.dataset.undoPay);
      const { error } = await sb.rpc('adjust_client_sessions', { p_client_id: p.client_id, p_delta: -p.sessions_count, p_reason: `撤銷套票核實：${p.package_name_snapshot}`, p_is_undo: true });
      if (error) return toast(error.message);
      await sb.from('payments').update({ status: 'pending', verified_at: null }).eq('id', p.id);
      toast('已撤銷核實並扣回相應節數'); await loadSpaceData();
    };
  });
  document.querySelectorAll('[data-rej-pay]').forEach((b) => {
    b.onclick = async () => { await sb.from('payments').update({ status: 'rejected' }).eq('id', b.dataset.rejPay); toast('已駁回申請'); await loadSpaceData(); };
  });
  document.querySelectorAll('[data-wa-pay]').forEach((b) => {
    b.onclick = () => {
      const p = d.payments.find((x) => x.id === b.dataset.waPay);
      const c = clientMap[p.client_id];
      openWhatsApp(c?.phone, `你好！已收到你為【${c?.name}】提交的「${p.package_name_snapshot}」（HK$${p.amount}）選購申請，過數後請傳送 FPS 截圖即可為你加節，謝謝！`);
    };
  });
}

// ==========================================
// 7. 商戶端：設定（模組開關、套餐、分店、訂閱、帳戶安全）
// ==========================================
function renderShopSettings() {
  const shop = state.activeSpace.shop;
  const frozen = isShopFrozen(shop);
  const canEarly = state.earlyBird.is_early_bird || shop.early_bird_locked;

  $('main-content').innerHTML = `
    <div class="card">
      <div class="card-head">
        <h3 class="card-title">訂閱方案與帳單</h3>
        <span class="tag ${frozen ? 'warn' : 'sage'}">${frozen ? '寬限凍結期' : shop.subscription_status === 'trial' ? '14 日免費試用中' : '正式方案生效中'}</span>
      </div>
      <div class="muted">目前到期日：<strong>${fmtDate(shop.current_period_end)}</strong></div>
      <p class="muted mt-6">選購方案後將自動建立訂單並跳轉 WhatsApp 獲取轉數快（FPS）過數資料。</p>
      <div class="row-wrap mt-10">
        ${canEarly
          ? `<button class="btn btn-outline btn-sm" data-buy-plan="early_monthly">開業早鳥月費 HK$98／月（續費鎖價）</button>`
          : `<button class="btn btn-outline btn-sm" data-buy-plan="monthly">標準月費 HK$138／月</button>`}
        <button class="btn btn-primary btn-sm" data-buy-plan="yearly">年繳 7 折 HK$1,158／年（慳 HK$498）</button>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title">商戶基本資料</h3>
      <label class="field-label">商戶名稱</label>
      <input id="st-name" class="input" value="${esc(shop.name)}" />
      <label class="field-label">商戶聯絡 WhatsApp（供家長續費查詢，例：85291234567）</label>
      <input id="st-wa" class="input" type="tel" inputmode="numeric" value="${esc(shop.whatsapp_number || '')}" />
      <button id="save-shop" class="btn btn-primary btn-sm mt-10">儲存商戶資料</button>
    </div>

    <div class="card">
      <h3 class="card-title">功能模組開關（保持版面簡潔）</h3>
      <div class="list-item row"><div><strong>積分獎品制度</strong><div class="muted">開啟後顯示學員積分</div></div>
        <button class="switch ${shop.mod_points ? 'on' : ''}" data-mod="mod_points"></button></div>
      <div class="list-item row"><div><strong>收據與病假證明上載</strong><div class="muted">開啟後支援家長上載檔案</div></div>
        <button class="switch ${shop.mod_receipts ? 'on' : ''}" data-mod="mod_receipts"></button></div>
      <div class="list-item row"><div><strong>多導師團隊與權限</strong><div class="muted">開啟後可新增導師並設定 5 項權限</div></div>
        <button class="switch ${shop.mod_multi_staff ? 'on' : ''}" data-mod="mod_multi_staff"></button></div>
    </div>

    <div class="card">
      <div class="card-head"><h3 class="card-title">套餐管理（家長端選購）</h3><button class="btn btn-outline btn-sm" id="add-pkg">+ 新增套餐</button></div>
      ${!state.data.packages.length ? '<p class="muted">尚未建立套餐。</p>' : state.data.packages.map((p) => `
        <div class="list-item row">
          <div><strong>${esc(p.name)}</strong><div class="muted">${p.sessions} 節 · HK$${p.price} ${p.is_public ? '· 向客戶公開' : '· 僅限內部'}</div></div>
          <button class="btn btn-ghost btn-sm" data-tog-pkg="${p.id}">${p.is_public ? '設為隱藏' : '設為公開'}</button>
        </div>`).join('')}
    </div>

    <div class="card">
      <div class="card-head"><h3 class="card-title">場地／分店</h3><button class="btn btn-outline btn-sm" id="add-br">+ 新增場地</button></div>
      ${!state.data.branches.length ? '<p class="muted">尚未建立場地。</p>' : state.data.branches.map((b) => `
        <div class="list-item row ${b.is_hidden ? 'greyed' : ''}">
          <div><strong>${esc(b.name)}</strong><div class="muted">${b.is_hidden ? '已隱藏停用' : '正常使用中'}</div></div>
          <button class="btn btn-ghost btn-sm" data-tog-br="${b.id}">${b.is_hidden ? '重新啟用' : '隱藏'}</button>
        </div>`).join('')}
    </div>

    <div class="card">
      <h3 class="card-title">帳戶與密碼安全</h3>
      <p class="muted mt-6">登入電話：<strong>${esc(formatDisplayPhone(state.user))}</strong></p>
      <div class="row-wrap mt-10">
        <button class="btn btn-outline btn-sm" id="btn-chg-pw">更改密碼</button>
        <button class="btn btn-outline btn-sm" id="btn-upd-qa">更新保安提示問題</button>
      </div>
    </div>

    <button id="btn-logout" class="btn btn-outline btn-full">登出帳戶</button>`;

  $('save-shop').onclick = async () => {
    await sb.from('shops').update({ name: $('st-name').value.trim(), whatsapp_number: $('st-wa').value.trim() }).eq('id', shop.id);
    toast('已更新商戶資料'); await loadSpaces();
  };
  document.querySelectorAll('[data-mod]').forEach((sw) => {
    sw.onclick = async () => {
      const k = sw.dataset.mod;
      await sb.from('shops').update({ [k]: !shop[k] }).eq('id', shop.id);
      toast('已更新功能模組設定'); await loadSpaces();
    };
  });
  document.querySelectorAll('[data-buy-plan]').forEach((btn) => {
    btn.onclick = async () => {
      const { data, error } = await sb.rpc('create_platform_order_and_get_wa', { p_shop_id: shop.id, p_plan_type: btn.dataset.buyPlan });
      if (error) return toast('建立訂單失敗：' + error.message);
      const label = data.plan_type === 'yearly' ? '年繳 7 折方案' : data.plan_type === 'early_monthly' ? '開業早鳥月費方案' : '標準月費方案';
      openWhatsApp(data.admin_whatsapp, `你好！我想為【${shop.name}】開通 KNOT 方案：\n・選購方案：${label}\n・金額：HK$${data.amount}\n・訂單編號：${data.order_code}\n請提供轉數快（FPS）過數資料，謝謝！`);
    };
  });
  $('add-pkg').onclick = () => {
    openSheet('新增收費套餐', `
      <label class="field-label">套餐名稱</label><input id="pk-name" class="input" placeholder="例如：常規月費 8 節" />
      <label class="field-label">包含節數</label><input id="pk-sess" class="input" type="number" inputmode="numeric" value="8" />
      <label class="field-label">金額（HK$）</label><input id="pk-price" class="input" type="number" inputmode="numeric" value="2200" />
      <label class="field-label">有效日數（選填，留空為不限期）</label><input id="pk-days" class="input" type="number" inputmode="numeric" placeholder="例如：60" />
      <button id="save-pkg" class="btn btn-primary btn-full mt-14">儲存套餐</button>`);
    $('save-pkg').onclick = async () => {
      await sb.from('packages').insert({
        shop_id: shop.id, name: $('pk-name').value.trim(), sessions: parseInt($('pk-sess').value, 10) || 1,
        price: parseFloat($('pk-price').value) || 0, validity_days: parseInt($('pk-days').value, 10) || null, is_public: true
      });
      closeSheet(); toast('已新增套餐'); await loadSpaceData();
    };
  };
  document.querySelectorAll('[data-tog-pkg]').forEach((b) => {
    b.onclick = async () => {
      const p = state.data.packages.find((x) => x.id === b.dataset.togPkg);
      await sb.from('packages').update({ is_public: !p.is_public }).eq('id', p.id);
      await loadSpaceData();
    };
  });
  $('add-br').onclick = () => {
    openSheet('新增場地／分店', `<label class="field-label">場地名稱</label><input id="br-name" class="input" placeholder="例如：九龍灣游泳池" />
      <button id="save-br" class="btn btn-primary btn-full mt-14">儲存場地</button>`);
    $('save-br').onclick = async () => {
      await sb.from('branches').insert({ shop_id: shop.id, name: $('br-name').value.trim() });
      closeSheet(); toast('已新增場地'); await loadSpaceData();
    };
  };
  document.querySelectorAll('[data-tog-br]').forEach((b) => {
    b.onclick = async () => {
      const br = state.data.branches.find((x) => x.id === b.dataset.togBr);
      await sb.from('branches').update({ is_hidden: !br.is_hidden }).eq('id', br.id);
      await loadSpaceData();
    };
  });
  $('btn-chg-pw').onclick = openChangePasswordSheet;
  $('btn-upd-qa').onclick = openUpdateQASheet;
  $('btn-logout').onclick = () => sb.auth.signOut();
}

function openCreateShopSheet() {
  openSheet('建立新商戶（享 14 日免費試用）', `
    <label class="field-label">商戶／工作室名稱</label>
    <input id="ns-name" class="input" placeholder="例如：海洋游泳會" />
    <label class="field-label">聯絡 WhatsApp（含 852）</label>
    <input id="ns-wa" class="input" type="tel" inputmode="numeric" placeholder="85291234567" value="${esc(state.profile?.phone || '')}" />
    <button id="ns-save" class="btn btn-primary btn-full mt-14">立即啟用 14 日免費試用</button>
  `);
  $('ns-save').onclick = async () => {
    const name = $('ns-name').value.trim();
    if (!name) return toast('請輸入商戶名稱');
    const { error } = await sb.from('shops').insert({ owner_id: state.user.id, name, whatsapp_number: $('ns-wa').value.trim() });
    if (error) return toast('建立失敗：' + error.message);
    closeSheet(); toast('商戶已建立，14 日試用期即時生效'); await loadSpaces();
  };
}

// ==========================================
// 8. 家長端（家庭行程、選購套餐彈 WhatsApp、停課回覆）
// ==========================================
function childPillsHtml() {
  const kids = state.data.familyClients;
  if (!kids.length) return '';
  return `<div class="pill-bar">
    <button class="pill ${state.selectedChildId === 'all' ? 'active' : ''}" data-kid="all">全部小朋友</button>
    ${kids.map((k) => `<button class="pill ${state.selectedChildId === k.id ? 'active' : ''}" data-kid="${k.id}">${esc(k.name)}</button>`).join('')}
  </div>`;
}

function bindKidPills() {
  document.querySelectorAll('[data-kid]').forEach((b) => { b.onclick = () => { state.selectedChildId = b.dataset.kid; renderMain(); }; });
}

function renderFamilySchedule() {
  const kids = state.data.familyClients;
  const hasShop = state.spaces.some((s) => s.type === 'shop');
  if (!kids.length) {
    $('main-content').innerHTML = `
      ${!hasShop ? `<div class="card">
        <h3 class="card-title">開始建立你的商戶空間</h3>
        <p class="muted mt-6">如你是導師、教練或工作室店主，可立即建立商戶並享有 14 日免費試用。</p>
        <button class="btn btn-primary btn-full mt-10" id="go-create-shop">+ 建立新商戶（免費試用 14 日）</button>
      </div>` : ''}
      <div class="card">
        <h3 class="card-title">尚未綁定學員紀錄</h3>
        <p class="muted mt-6">如你是家長，請點擊導師透過 WhatsApp 傳送的專屬連結，或手動輸入 8 位數邀請碼。</p>
        <button class="btn btn-outline btn-full mt-10" id="go-bind">輸入邀請碼綁定</button>
      </div>`;
    if ($('go-create-shop')) $('go-create-shop').onclick = openCreateShopSheet;
    $('go-bind').onclick = openBindInviteSheet;
    return;
  }
  const kidMap = Object.fromEntries(kids.map((k) => [k.id, k]));
  const list = state.data.familyBookings.filter((b) => (state.selectedChildId === 'all' || b.client_id === state.selectedChildId) && b.booking_date >= todayStr());

  $('main-content').innerHTML = `${childPillsHtml()}
    <div class="card">
      <div class="card-head"><h3 class="card-title">即將到來的課堂</h3><button class="btn btn-outline btn-sm" id="go-bind">+ 綁定學員</button></div>
      ${!list.length ? '<p class="muted">暫無已排期的未來課堂。</p>' : list.map((b) => {
        const k = kidMap[b.client_id];
        const sh = state.data.familyShops[b.shop_id];
        return `<div class="list-item">
          <div class="row">
            <div><strong>${b.booking_date} ${esc(b.start_time)} · ${esc(k?.name)}</strong><div class="muted">${esc(sh?.name || '')} ${b.staff_name ? '· ' + esc(b.staff_name) : ''}</div></div>
            <span class="tag ${b.status === 'cancelled' ? 'grey' : b.status === 'online' ? 'amber' : ''}">${b.status === 'cancelled' ? '已取消' : b.status === 'online' ? '網上課堂' : '已排期'}</span>
          </div>
          ${b.status === 'scheduled' ? `<button class="btn btn-outline btn-sm mt-6" data-req-rs="${b.id}">申請改期</button>` : ''}
        </div>`;
      }).join('')}
    </div>`;
  bindKidPills();
  $('go-bind').onclick = openBindInviteSheet;
  document.querySelectorAll('[data-req-rs]').forEach((btn) => {
    btn.onclick = () => {
      const bk = state.data.familyBookings.find((x) => x.id === btn.dataset.reqRs);
      openSheet('申請改期（待導師確認）', `
        <label class="field-label">希望改往日期</label><input id="rs-date" class="input" type="date" value="${bk.booking_date}" />
        <label class="field-label">希望改往時間</label><input id="rs-time" class="input" type="time" value="${bk.start_time}" />
        <label class="field-label">原因備註（選填）</label><input id="rs-reason" class="input" placeholder="例如：學校活動撞期" />
        <button id="send-rs" class="btn btn-primary btn-full mt-14">提交改期申請</button>`);
      $('send-rs').onclick = async () => {
        await sb.from('reschedule_requests').insert({
          shop_id: bk.shop_id, booking_id: bk.id, client_id: bk.client_id,
          proposed_date: $('rs-date').value, proposed_start_time: $('rs-time').value, reason: $('rs-reason').value.trim()
        });
        closeSheet(); toast('已提交改期申請，待導師確認');
      };
    };
  });
}

function renderFamilyPackages() {
  const kids = state.data.familyClients.filter((k) => state.selectedChildId === 'all' || k.id === state.selectedChildId);
  $('main-content').innerHTML = `${childPillsHtml()}
    ${!kids.length ? '<div class="card"><p class="muted">請先綁定學員紀錄。</p></div>' : kids.map((k) => {
      const sh = state.data.familyShops[k.shop_id];
      const pays = state.data.familyPayments.filter((p) => p.client_id === k.id);
      const pending = pays.find((p) => p.status === 'pending');
      return `<div class="card">
        <div class="row">
          <div><strong>${esc(k.name)}</strong><div class="muted">${esc(sh?.name || '')} · 到期日：${fmtDate(k.sessions_expire_at)}</div></div>
          <span class="tag ${k.remaining_sessions <= 1 ? 'warn' : 'sage'}">剩餘 ${k.remaining_sessions} 節</span>
        </div>
        ${pending ? `<div class="alert-box mt-10">
          待商戶核實：<strong>${esc(pending.package_name_snapshot)}</strong>（HK$${pending.amount}）
          <div class="row-wrap mt-6">
            <button class="btn btn-sage btn-sm" data-rewa="${pending.id}">${ICONS.wa} 重開 WhatsApp</button>
            <button class="btn btn-outline btn-sm" data-can-pay="${pending.id}">取消申請</button>
          </div>
        </div>` : ''}
        <div class="row-wrap mt-10">
          <button class="btn btn-primary btn-sm" data-buy-pkg="${k.id}">選購／續費套餐</button>
          <button class="btn btn-outline btn-sm" data-fam-logs="${k.id}">堂數明細</button>
        </div>
        ${pays.length ? `<div class="list-item mt-10"><div class="muted" style="font-weight:600;">近期交易紀錄</div>
          ${pays.slice(0, 5).map((p) => `<div class="row mt-6"><span>${esc(p.package_name_snapshot)}（+${p.sessions_count}節）</span>
            <span class="tag ${p.status === 'verified' ? 'sage' : p.status === 'pending' ? 'amber' : 'grey'}">HK$${p.amount} · ${p.status === 'verified' ? '已核實' : p.status === 'pending' ? '待核實' : '已取消'}</span></div>`).join('')}
        </div>` : ''}
      </div>`;
    }).join('')}`;
  bindKidPills();

  document.querySelectorAll('[data-fam-logs]').forEach((b) => { b.onclick = () => openSessionLogsSheet(b.dataset.famLogs); });
  document.querySelectorAll('[data-can-pay]').forEach((b) => {
    b.onclick = async () => { await sb.from('payments').update({ status: 'cancelled' }).eq('id', b.dataset.canPay); toast('已取消續費申請'); await loadSpaceData(); };
  });
  document.querySelectorAll('[data-rewa]').forEach((b) => {
    b.onclick = () => {
      const p = state.data.familyPayments.find((x) => x.id === b.dataset.rewa);
      const k = state.data.familyClients.find((x) => x.id === p.client_id);
      const sh = state.data.familyShops[p.shop_id];
      openWhatsApp(sh?.whatsapp_number, `你好！我希望為【${k.name}】選購【${sh.name}】以下套餐：\n・套餐名稱：${p.package_name_snapshot}\n・套餐金額：HK$${p.amount}\n請問是否可直接透過轉數快（FPS）過數？謝謝！`);
    };
  });
  document.querySelectorAll('[data-buy-pkg]').forEach((b) => {
    b.onclick = async () => {
      const k = state.data.familyClients.find((x) => x.id === b.dataset.buyPkg);
      const sh = state.data.familyShops[k.shop_id];
      const hasPending = state.data.familyPayments.some((p) => p.client_id === k.id && p.status === 'pending');
      if (hasPending) return toast('已有待商戶核實的申請，請先於 WhatsApp 跟進或取消舊申請');
      const { data: pkgs } = await sb.from('packages').select('*').eq('shop_id', k.shop_id).eq('is_public', true).eq('is_active', true);
      if (!(pkgs || []).length) return toast('此商戶暫未公開可選購套餐');
      openSheet(`為「${k.name}」選購套餐`, pkgs.map((pk) => `
        <div class="list-item">
          <div class="row"><strong>${esc(pk.name)}</strong><strong>HK$${pk.price}</strong></div>
          <div class="muted">${pk.sessions} 節${pk.validity_days ? ` · 有效期 ${pk.validity_days} 日` : ''} ${esc(pk.description || '')}</div>
          <button class="btn btn-primary btn-sm mt-6" data-confirm-pk="${pk.id}">${ICONS.wa} 確認申請並以 WhatsApp 通知</button>
        </div>`).join(''));
      document.querySelectorAll('[data-confirm-pk]').forEach((cb) => {
        cb.onclick = async () => {
          const pk = pkgs.find((x) => x.id === cb.dataset.confirmPk);
          await sb.from('payments').insert({
            shop_id: k.shop_id, client_id: k.id, package_id: pk.id,
            package_name_snapshot: pk.name, sessions_count: pk.sessions, amount: pk.price,
            status: 'pending', request_source: 'whatsapp_request'
          });
          closeSheet();
          openWhatsApp(sh?.whatsapp_number, `你好！我希望為【${k.name}】選購【${sh.name}】以下套餐：\n・套餐名稱：${pk.name}（${pk.sessions} 節）\n・套餐金額：HK$${pk.price}\n請問是否可直接透過轉數快（FPS）過數？謝謝！`);
          await loadSpaceData();
        };
      });
    };
  });
}

function renderFamilyNotices() {
  const notices = state.data.familyNotices;
  $('main-content').innerHTML = !notices.length ? '<div class="card"><p class="muted">暫無停課或商戶公告。</p></div>' : notices.map((n) => {
    const sh = state.data.familyShops[n.shop_id];
    const resp = state.data.familyResponses.find((r) => r.notice_id === n.id);
    return `<div class="card">
      <div class="row"><strong>${esc(n.title)}</strong><span class="tag">${n.notice_date}</span></div>
      <div class="muted mt-6">${esc(sh?.name || '')}</div>
      <p style="margin:8px 0;">${esc(n.content)}</p>
      ${resp ? `<span class="tag sage">已回覆：${resp.reply_status === 'acknowledged' ? '知道' : resp.reply_status === 'want_reschedule' ? '想改期' : '改網上課堂'}</span>` : `
        <div class="row-wrap">
          <button class="btn btn-sage btn-sm" data-rep-n="${n.id}" data-st="acknowledged">知道</button>
          <button class="btn btn-outline btn-sm" data-rep-n="${n.id}" data-st="want_reschedule">想改期</button>
          <button class="btn btn-outline btn-sm" data-rep-n="${n.id}" data-st="switch_online">改網上課堂</button>
        </div>`}
    </div>`;
  }).join('');

  document.querySelectorAll('[data-rep-n]').forEach((b) => {
    b.onclick = async () => {
      const n = notices.find((x) => x.id === b.dataset.repN);
      const kid = state.data.familyClients.find((c) => c.shop_id === n.shop_id);
      if (!kid) return;
      await sb.from('notice_responses').upsert({ notice_id: n.id, client_id: kid.id, parent_user_id: state.user.id, reply_status: b.dataset.st });
      toast('已回覆商戶'); await loadSpaceData();
    };
  });
}

function openBindInviteSheet() {
  openSheet('輸入學員邀請碼', `
    <label class="field-label">8 位數邀請碼</label>
    <input id="inv-code" class="input" placeholder="例如：A1B2C3D4" />
    <button id="do-bind" class="btn btn-primary btn-full mt-14">確認綁定</button>
  `);
  $('do-bind').onclick = async () => {
    const { data } = await sb.rpc('bind_client_by_invite', { p_code: $('inv-code').value });
    if (!data?.ok) return toast(data?.msg || '綁定失敗');
    closeSheet(); toast(`已成功綁定「${data.client_name}」`); await loadSpaces();
  };
}

// ==========================================
// 9. 平台管理員介面與個人帳戶安全設定
// ==========================================
function renderAdminOrders() {
  const ords = state.data.adminOrders;
  $('main-content').innerHTML = `<div class="card"><h3 class="card-title">商戶訂閱 FPS 訂單</h3>
    ${!ords.length ? '<p class="muted mt-6">暫無訂閱訂單。</p>' : ords.map((o) => `
      <div class="list-item">
        <div class="row"><strong>${esc(o.shop_name)}</strong><strong>HK$${o.amount}</strong></div>
        <div class="muted">${esc(o.order_code)} · ${o.plan_type === 'yearly' ? '年繳 7 折' : o.plan_type === 'early_monthly' ? '早鳥月費 $98' : '標準月費 $138'}</div>
        <div class="mt-6">${o.status === 'pending'
          ? `<button class="btn btn-sage btn-sm" data-app-ord="${o.id}">確認收到 FPS 並開通方案</button>`
          : `<span class="tag sage">已開通</span>`}</div>
      </div>`).join('')}</div>`;
  document.querySelectorAll('[data-app-ord]').forEach((b) => {
    b.onclick = async () => {
      const { error } = await sb.rpc('approve_platform_order', { p_order_id: b.dataset.appOrd });
      if (error) return toast(error.message);
      toast('已核實並自動解凍／延長商戶到期日'); await loadSpaceData();
    };
  });
}

function renderAdminShops() {
  $('main-content').innerHTML = `<div class="card"><h3 class="card-title">所有註冊商戶（${state.data.adminShops.length}）</h3>
    ${state.data.adminShops.map((s) => `
      <div class="list-item">
        <div class="row"><strong>${esc(s.name)}</strong><span class="tag ${isShopFrozen(s) ? 'warn' : 'sage'}">${isShopFrozen(s) ? '已凍結' : s.subscription_status}</span></div>
        <div class="muted">到期日：${fmtDate(s.current_period_end)} · ${s.early_bird_locked ? '已鎖定 $98 早鳥' : s.plan_interval}</div>
      </div>`).join('')}</div>`;
}

function renderAdminPromo() {
  const cfg = state.data.platformCfg || {};
  const ebDate = cfg.early_bird_until ? String(cfg.early_bird_until).slice(0, 10) : todayStr();
  $('main-content').innerHTML = `<div class="card">
    <h3 class="card-title">平台收款與開業優惠設定</h3>
    <label class="field-label">隱藏收款 WhatsApp 號碼（僅於商戶選購方案時派發）</label>
    <input id="adm-wa" class="input" type="tel" inputmode="numeric" value="${esc(cfg.admin_whatsapp || '')}" />
    <label class="field-label">開業首月 HK$98 優惠截止日期</label>
    <input id="adm-eb" class="input" type="date" value="${ebDate}" />
    <button id="save-adm" class="btn btn-primary btn-full mt-14">儲存平台設定</button>
  </div>`;
  $('save-adm').onclick = async () => {
    await sb.from('platform_settings').update({
      admin_whatsapp: $('adm-wa').value.trim(),
      early_bird_until: new Date($('adm-eb').value + 'T23:59:59+08:00').toISOString()
    }).eq('id', 1);
    toast('已儲存平台設定'); await loadSpaceData();
  };
}

function renderAccountSettings(isAdminView) {
  $('main-content').innerHTML = `
    <div class="card">
      <h3 class="card-title">帳戶與密碼安全</h3>
      <p class="muted mt-6">登入電話：<strong>${esc(formatDisplayPhone(state.user))}</strong></p>
      <div class="row-wrap mt-10">
        <button class="btn btn-outline btn-sm" id="btn-chg-pw">更改密碼</button>
        <button class="btn btn-outline btn-sm" id="btn-upd-qa">更新保安提示問題</button>
      </div>
      <button id="btn-logout" class="btn btn-outline btn-full mt-14">登出帳戶</button>
    </div>
    ${isAdminView ? `<div class="card">
      <h3 class="card-title">平台客服後備：協助用戶重設密碼</h3>
      <p class="muted mt-6">僅供用戶連保安答案都忘記時由平台管理員核實身份後協助（導師及商戶均無此權限）。</p>
      <label class="field-label">用戶 8 位香港電話號碼</label>
      <input id="adm-rst-phone" class="input" type="tel" inputmode="numeric" maxlength="11" placeholder="91234567" />
      <label class="field-label">臨時密碼（至少 6 個字元）</label>
      <input id="adm-rst-pw" class="input" type="text" placeholder="例如：882345" />
      <button id="btn-adm-rst" class="btn btn-warn btn-full mt-14">重設該用戶密碼</button>
    </div>` : ''}`;

  $('btn-chg-pw').onclick = openChangePasswordSheet;
  $('btn-upd-qa').onclick = openUpdateQASheet;
  $('btn-logout').onclick = () => sb.auth.signOut();

  if ($('btn-adm-rst')) {
    $('btn-adm-rst').onclick = async () => {
      const norm = normalizePhone($('adm-rst-phone').value);
      const pw = $('adm-rst-pw').value.trim();
      if (!norm) return toast('請輸入正確的 8 位電話號碼');
      if (pw.length < 6) return toast('臨時密碼須至少 6 個字元');
      const { data, error } = await sb.rpc('admin_reset_user_password', { p_phone: norm, p_temp_password: pw });
      if (error) return toast('重設失敗：' + error.message);
      if (!data?.ok) return toast(data?.msg || '找不到該用戶');
      $('adm-rst-phone').value = '';
      $('adm-rst-pw').value = '';
      toast('已重設密碼，請通知用戶登入後自行修改');
    };
  }
}

function openChangePasswordSheet() {
  openSheet('更改登入密碼', `
    <label class="field-label">輸入新密碼（至少 6 個字元）</label>
    <input id="chg-pw-1" class="input" type="password" minlength="6" placeholder="請輸入新密碼" />
    <label class="field-label">再次輸入新密碼</label>
    <input id="chg-pw-2" class="input" type="password" minlength="6" placeholder="請再輸入一次" />
    <button id="save-chg-pw" class="btn btn-primary btn-full mt-14">確認更改</button>
  `);
  $('save-chg-pw').onclick = async () => {
    const p1 = $('chg-pw-1').value;
    const p2 = $('chg-pw-2').value;
    if (p1.length < 6) return toast('密碼長度須至少 6 個字元');
    if (p1 !== p2) return toast('兩次輸入的密碼不一致');
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) return toast('更改失敗：' + error.message);
    closeSheet(); toast('密碼已更新');
  };
}

function openUpdateQASheet() {
  openSheet('更新保安提示問題', `
    <p class="muted">用於忘記密碼時自助核對身份，全程不經導師。</p>
    <label class="field-label">選擇或輸入問題</label>
    <input id="upd-qa-q" class="input" placeholder="例如：我最喜愛的食物？" />
    <label class="field-label">保安答案</label>
    <input id="upd-qa-a" class="input" placeholder="請輸入答案" />
    <button id="save-upd-qa" class="btn btn-primary btn-full mt-14">儲存保安設定</button>
  `);
  $('save-upd-qa').onclick = async () => {
    const q = $('upd-qa-q').value.trim();
    const a = $('upd-qa-a').value.trim();
    if (!q || !a) return toast('請完整填寫問題及答案');
    const norm = normalizePhone(state.profile?.phone || state.user.email.split('@')[0]);
    const { error } = await sb.rpc('set_my_security_qa', { p_phone: norm, p_question: q, p_answer: a });
    if (error) return toast('儲存失敗：' + error.message);
    closeSheet(); toast('已更新保安提示問題');
  };
}

init();
