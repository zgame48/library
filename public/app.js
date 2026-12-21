import { localApiFetch } from './local_api.js';

const STORAGE_KEY = 'mobile_library_auth_v1';
let useLocalBackend =
  window.location.hostname.endsWith('github.io') ||
  window.location.protocol === 'file:'
    ? true
    : null;

const state = {
  token: null,
  user: null,
  books: [],
  categories: [],
  stats: { totalBooks: 0, availableBooks: 0, borrowedBooks: 0, totalMembers: 0 },
  currentScreen: 'home',
  selectedBorrowBookId: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function loadAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.token = parsed.token || null;
    state.user = parsed.user || null;
  } catch {
    state.token = null;
    state.user = null;
  }
}

function saveAuth(token, user) {
  state.token = token;
  state.user = user;
  if (token && user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function showToast(message, type = 'success') {
  const banner = $('#toast-banner');
  banner.textContent = message;
  banner.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    banner.classList.add('hidden');
  }, 3500);
}

function setFormError(selector, message) {
  const el = $(selector);
  if (!message) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = message;
    el.classList.remove('hidden');
  }
}

async function apiFetch(url, options = {}) {
  if (useLocalBackend === true) {
    return localApiFetch(url, options, state.token);
  }

  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    useLocalBackend = true;
    return localApiFetch(url, options, state.token);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    useLocalBackend = true;
    return localApiFetch(url, options, state.token);
  }

  useLocalBackend = false;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysStr(days) {
  const d = new Date(`${todayStr()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days || 7));
  return d.toISOString().slice(0, 10);
}

async function refreshGlobalData() {
  const [statsRes, booksRes] = await Promise.all([
    apiFetch('/api/stats'),
    apiFetch('/api/books')
  ]);
  state.stats = statsRes;
  state.categories = statsRes.categories || [];
  state.books = booksRes.books || [];
  populateCategorySelects();
}

function populateCategorySelects() {
  const filterSelect = $('#books-category-filter');
  const addBookSelect = $('#book-category');

  const prevFilter = filterSelect.value || 'all';
  filterSelect.innerHTML = '<option value="all">ทุกหมวดหมู่</option>' +
    state.categories.map((c) => `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`).join('');
  filterSelect.value = prevFilter;

  const prevAdd = addBookSelect.value;
  addBookSelect.innerHTML = state.categories
    .map((c) => `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`)
    .join('');
  if (prevAdd) addBookSelect.value = prevAdd;
}

function renderHeader() {
  const badge = $('#header-auth-badge');
  const roleLabel = $('#header-role-label');
  if (state.user) {
    roleLabel.textContent = state.user.role === 'admin'
      ? `ผู้ดูแลระบบ: ${state.user.full_name}`
      : `สมาชิก: ${state.user.full_name}`;
    badge.innerHTML = `<button class="auth-pill" id="header-account-btn">${state.user.role === 'admin' ? 'Admin' : 'สมาชิก'}</button>`;
    $('#header-account-btn').addEventListener('click', () => navigate('account'));
  } else {
    roleLabel.textContent = 'ระบบยืม-คืนหนังสือบนมือถือ';
    badge.innerHTML = `<button class="auth-pill" id="header-login-btn">เข้าสู่ระบบ</button>`;
    $('#header-login-btn').addEventListener('click', () => navigate('member-login'));
  }
}

function createBookCardHtml(book, { showAction = true } = {}) {
  const isAvailable = book.status === 'available';
  const badgeHtml = isAvailable
    ? `<span class="badge badge-available">ว่าง (สามารถยืมได้)</span>`
    : `<span class="badge badge-borrowed">ถูกยืมแล้ว${book.current_due_date ? ` (คืน ${escapeHtml(book.current_due_date)})` : ''}</span>`;

  const actionHtml = showAction
    ? `<button class="btn btn-sm ${isAvailable ? 'btn-primary' : 'btn-outline'} borrow-trigger-btn" data-book-id="${book.book_id}">
        ${isAvailable ? 'ยืมเล่มนี้' : 'ตรวจสอบ/ยืม'}
       </button>`
    : '';

  return `
    <article class="book-card">
      <div class="book-spine" style="background:${escapeHtml(book.cover_color || '#2563EB')}">
        ${escapeHtml(book.title.slice(0, 1))}
      </div>
      <div class="book-body">
        <h3 class="book-title">${escapeHtml(book.title)}</h3>
        <p class="book-meta">ผู้แต่ง: ${escapeHtml(book.author)} • ${escapeHtml(book.category_name)}</p>
        <p class="book-meta">ISBN: ${escapeHtml(book.isbn)}</p>
        <div class="book-footer">
          ${badgeHtml}
          ${actionHtml}
        </div>
      </div>
    </article>
  `;
}

function bindBookActionButtons(container) {
  container.querySelectorAll('.borrow-trigger-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedBorrowBookId = Number(btn.dataset.bookId);
      navigate('borrow');
    });
  });
}

function renderHome() {
  $('#stat-total-books').textContent = state.stats.totalBooks ?? 0;
  $('#stat-available-books').textContent = state.stats.availableBooks ?? 0;
  $('#stat-borrowed-books').textContent = state.stats.borrowedBooks ?? 0;
  $('#stat-total-members').textContent = state.stats.totalMembers ?? 0;

  if (state.user) {
    $('#home-greeting').textContent = `สวัสดี, ${state.user.full_name}`;
  } else {
    $('#home-greeting').textContent = 'ยินดีต้อนรับสู่ห้องสมุดดิจิทัล';
  }

  const actionsEl = $('#home-quick-actions');
  if (!state.user) {
    actionsEl.innerHTML = `
      <button class="action-tile" data-nav="member-login">
        <span class="tile-icon">🔑</span>
        <span class="tile-title">เข้าสู่ระบบสมาชิก</span>
        <span class="tile-sub">ยืม-คืน และดูประวัติ</span>
      </button>
      <button class="action-tile" data-nav="register">
        <span class="tile-icon">📝</span>
        <span class="tile-title">สมัครสมาชิกใหม่</span>
        <span class="tile-sub">ลงทะเบียนใช้งานระบบ</span>
      </button>
      <button class="action-tile" data-nav="books">
        <span class="tile-icon">📚</span>
        <span class="tile-title">รายการหนังสือทั้งหมด</span>
        <span class="tile-sub">ตรวจสอบสถานะว่าง/ถูกยืม</span>
      </button>
      <button class="action-tile" data-nav="admin-login">
        <span class="tile-icon">🛡️</span>
        <span class="tile-title">ผู้ดูแลระบบ (Admin)</span>
        <span class="tile-sub">จัดการหนังสือและสมาชิก</span>
      </button>
    `;
  } else if (state.user.role === 'admin') {
    actionsEl.innerHTML = `
      <button class="action-tile" data-nav="admin-add-book">
        <span class="tile-icon">➕</span>
        <span class="tile-title">เพิ่มรายการหนังสือ</span>
        <span class="tile-sub">เพิ่มหนังสือใหม่เข้าคลัง</span>
      </button>
      <button class="action-tile" data-nav="admin-borrowed">
        <span class="tile-icon">📋</span>
        <span class="tile-title">หนังสือที่ถูกยืม</span>
        <span class="tile-sub">ตรวจสอบผู้ยืมและกำหนดคืน</span>
      </button>
      <button class="action-tile" data-nav="admin-members">
        <span class="tile-icon">👥</span>
        <span class="tile-title">ข้อมูลสมาชิก</span>
        <span class="tile-sub">ดูรายชื่อสมาชิกทั้งหมด</span>
      </button>
      <button class="action-tile" data-nav="books">
        <span class="tile-icon">📚</span>
        <span class="tile-title">รายการหนังสือทั้งหมด</span>
        <span class="tile-sub">ตรวจสอบสถานะหนังสือ</span>
      </button>
    `;
  } else {
    actionsEl.innerHTML = `
      <button class="action-tile" data-nav="borrow">
        <span class="tile-icon">📥</span>
        <span class="tile-title">ยืมหนังสือ</span>
        <span class="tile-sub">เลือกหนังสือว่างเพื่อยืม</span>
      </button>
      <button class="action-tile" data-nav="return">
        <span class="tile-icon">📤</span>
        <span class="tile-title">คืนหนังสือ</span>
        <span class="tile-sub">ส่งคืนหนังสือที่ยืมอยู่</span>
      </button>
      <button class="action-tile" data-nav="history">
        <span class="tile-icon">🕒</span>
        <span class="tile-title">ประวัติการยืม-คืน</span>
        <span class="tile-sub">ตรวจสอบรายการย้อนหลัง</span>
      </button>
      <button class="action-tile" data-nav="books">
        <span class="tile-icon">📚</span>
        <span class="tile-title">รายการหนังสือทั้งหมด</span>
        <span class="tile-sub">ค้นหาและเช็คสถานะ</span>
      </button>
    `;
  }

  actionsEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  const featured = state.books.slice(0, 3);
  const featuredEl = $('#home-featured-books');
  featuredEl.innerHTML = featured.length
    ? featured.map((b) => createBookCardHtml(b)).join('')
    : '<div class="empty-state">ยังไม่มีรายการหนังสือในระบบ</div>';
  bindBookActionButtons(featuredEl);
}

async function renderBooks() {
  const q = $('#books-search').value.trim();
  const cat = $('#books-category-filter').value;
  const st = $('#books-status-filter').value;

  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (cat && cat !== 'all') params.set('category_id', cat);
  if (st && st !== 'all') params.set('status', st);

  const data = await apiFetch(`/api/books?${params.toString()}`);
  const listEl = $('#books-list');
  listEl.innerHTML = data.books.length
    ? data.books.map((b) => createBookCardHtml(b)).join('')
    : '<div class="empty-state">ไม่พบหนังสือที่ตรงกับเงื่อนไขการค้นหา</div>';
  bindBookActionButtons(listEl);
}

function updateBorrowPreview() {
  const bookId = Number($('#borrow-book-select').value);
  const days = Number($('#borrow-days').value || 7);
  const book = state.books.find((b) => b.book_id === bookId);
  const preview = $('#borrow-selected-preview');
  if (!book) {
    preview.innerHTML = 'กรุณาเลือกหนังสือที่ต้องการยืม';
  } else {
    const statusText = book.status === 'available'
      ? '<span class="badge badge-available">ว่าง (สามารถยืมได้)</span>'
      : '<span class="badge badge-borrowed">ถูกยืมแล้ว</span>';
    preview.innerHTML = `
      <strong>${escapeHtml(book.title)}</strong><br/>
      ผู้แต่ง: ${escapeHtml(book.author)} • ISBN: ${escapeHtml(book.isbn)}<br/>
      สถานะปัจจุบัน: ${statusText}
    `;
  }
  $('#borrow-date-summary').innerHTML = `
    <strong>วันที่ยืม:</strong> ${todayStr()} &nbsp;|&nbsp;
    <strong>กำหนดส่งคืน:</strong> ${addDaysStr(days)} (${days} วัน)
  `;
}

function renderBorrow() {
  const guard = $('#borrow-auth-guard');
  const form = $('#borrow-form');
  setFormError('#borrow-error', '');

  if (!state.user) {
    form.classList.add('hidden');
    guard.innerHTML = `
      <div class="guard-card">
        <p>กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ</p>
        <button class="btn btn-primary" data-nav="member-login">ไปหน้าเข้าสู่ระบบสมาชิก</button>
      </div>
    `;
    guard.querySelector('[data-nav]').addEventListener('click', () => navigate('member-login'));
    return;
  }

  guard.innerHTML = '';
  form.classList.remove('hidden');

  const select = $('#borrow-book-select');
  select.innerHTML = state.books.map((b) => {
    const tag = b.status === 'available' ? 'ว่าง' : 'ถูกยืมแล้ว';
    return `<option value="${b.book_id}">${escapeHtml(b.title)} (${tag})</option>`;
  }).join('');

  if (state.selectedBorrowBookId && state.books.some((b) => b.book_id === state.selectedBorrowBookId)) {
    select.value = String(state.selectedBorrowBookId);
  } else {
    const firstAvailable = state.books.find((b) => b.status === 'available');
    if (firstAvailable) select.value = String(firstAvailable.book_id);
  }
  updateBorrowPreview();
}

async function renderReturn() {
  const guard = $('#return-auth-guard');
  const list = $('#return-list');
  if (!state.user) {
    list.innerHTML = '';
    guard.innerHTML = `
      <div class="guard-card">
        <p>กรุณาเข้าสู่ระบบก่อนทำรายการคืนหนังสือ</p>
        <button class="btn btn-primary" data-nav="member-login">ไปหน้าเข้าสู่ระบบสมาชิก</button>
      </div>
    `;
    guard.querySelector('[data-nav]').addEventListener('click', () => navigate('member-login'));
    return;
  }

  guard.innerHTML = '';
  const data = await apiFetch('/api/borrow/active');
  if (!data.records.length) {
    list.innerHTML = '<div class="empty-state">คุณไม่มีหนังสือที่กำลังยืมอยู่ในขณะนี้</div>';
    return;
  }

  list.innerHTML = data.records.map((r) => `
    <article class="book-card">
      <div class="book-spine" style="background:${escapeHtml(r.cover_color || '#2563EB')}">
        ${escapeHtml(r.title.slice(0, 1))}
      </div>
      <div class="book-body">
        <h3 class="book-title">${escapeHtml(r.title)}</h3>
        <p class="book-meta">ISBN: ${escapeHtml(r.isbn)} • ${escapeHtml(r.category_name)}</p>
        <p class="book-meta">วันที่ยืม: ${escapeHtml(r.borrow_date)} • กำหนดคืน: <strong>${escapeHtml(r.due_date)}</strong></p>
        <div class="book-footer">
          <span class="badge badge-borrowed">กำลังยืม</span>
          <button class="btn btn-sm btn-success return-book-btn" data-book-id="${r.book_id}">ยืนยันคืนหนังสือ</button>
        </div>
      </div>
    </article>
  `).join('');

  list.querySelectorAll('.return-book-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiFetch(`/api/books/${btn.dataset.bookId}/return`, { method: 'POST' });
        showToast(res.message, 'success');
        await refreshGlobalData();
        await renderReturn();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function renderHistory() {
  const guard = $('#history-auth-guard');
  const list = $('#history-list');
  if (!state.user) {
    list.innerHTML = '';
    guard.innerHTML = `
      <div class="guard-card">
        <p>กรุณาเข้าสู่ระบบเพื่อดูประวัติการยืม-คืนหนังสือ</p>
        <button class="btn btn-primary" data-nav="member-login">ไปหน้าเข้าสู่ระบบสมาชิก</button>
      </div>
    `;
    guard.querySelector('[data-nav]').addEventListener('click', () => navigate('member-login'));
    return;
  }

  guard.innerHTML = '';
  const data = await apiFetch('/api/borrow/history');
  if (!data.records.length) {
    list.innerHTML = '<div class="empty-state">ยังไม่มีประวัติการยืม-คืนหนังสือ</div>';
    return;
  }

  list.innerHTML = data.records.map((r) => {
    const isReturned = r.status === 'returned';
    return `
      <article class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <strong>${escapeHtml(r.title)}</strong>
            <div class="book-meta">ISBN: ${escapeHtml(r.isbn)} • ${escapeHtml(r.author)}</div>
          </div>
          <span class="badge ${isReturned ? 'badge-returned' : 'badge-borrowed'}">
            ${isReturned ? 'คืนแล้ว' : 'กำลังยืม'}
          </span>
        </div>
        <div class="book-meta" style="margin-top:6px;">
          วันที่ยืม: ${escapeHtml(r.borrow_date)} | กำหนดคืน: ${escapeHtml(r.due_date)}
          ${r.return_date ? ` | วันที่คืน: <strong>${escapeHtml(r.return_date)}</strong>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

async function renderAdminMembers() {
  const container = $('#admin-members-list');
  if (!state.user || state.user.role !== 'admin') {
    container.innerHTML = `
      <div class="guard-card">
        <p>เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เข้าถึงข้อมูลสมาชิกได้</p>
        <button class="btn btn-admin" data-nav="admin-login">เข้าสู่ระบบผู้ดูแล</button>
      </div>
    `;
    container.querySelector('[data-nav]').addEventListener('click', () => navigate('admin-login'));
    return;
  }

  const data = await apiFetch('/api/admin/members');
  if (!data.members.length) {
    container.innerHTML = '<div class="empty-state">ยังไม่มีสมาชิกในระบบ</div>';
    return;
  }

  container.innerHTML = data.members.map((m) => `
    <article class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong>${escapeHtml(m.full_name)}</strong>
        <span class="badge badge-returned">@${escapeHtml(m.username)}</span>
      </div>
      <div class="book-meta" style="margin-top:6px;">
        อีเมล: ${escapeHtml(m.email)}<br/>
        เบอร์โทร: ${escapeHtml(m.phone)} • สมัครเมื่อ: ${escapeHtml(m.created_at)}
      </div>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <span class="badge ${m.active_borrows > 0 ? 'badge-borrowed' : 'badge-available'}">
          กำลังยืม: ${m.active_borrows} เล่ม
        </span>
        <span class="badge badge-returned">ยืมสะสม: ${m.total_borrows} ครั้ง</span>
      </div>
    </article>
  `).join('');
}

function renderAdminAddBook() {
  setFormError('#add-book-error', '');
  const form = $('#add-book-form');
  if (!state.user || state.user.role !== 'admin') {
    form.classList.add('hidden');
    if (!$('#add-book-guard')) {
      const div = document.createElement('div');
      div.id = 'add-book-guard';
      div.className = 'guard-card';
      div.innerHTML = `
        <p>กรุณาเข้าสู่ระบบผู้ดูแลระบบก่อนเพิ่มรายการหนังสือ</p>
        <button class="btn btn-admin" data-nav="admin-login">เข้าสู่ระบบผู้ดูแล</button>
      `;
      div.querySelector('[data-nav]').addEventListener('click', () => navigate('admin-login'));
      form.parentElement.appendChild(div);
    }
  } else {
    $('#add-book-guard')?.remove();
    form.classList.remove('hidden');
  }
}

async function renderAdminBorrowed() {
  const container = $('#admin-borrowed-list');
  if (!state.user || state.user.role !== 'admin') {
    container.innerHTML = `
      <div class="guard-card">
        <p>เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เข้าถึงรายการหนังสือที่ถูกยืมได้</p>
        <button class="btn btn-admin" data-nav="admin-login">เข้าสู่ระบบผู้ดูแล</button>
      </div>
    `;
    container.querySelector('[data-nav]').addEventListener('click', () => navigate('admin-login'));
    return;
  }

  const data = await apiFetch('/api/admin/borrowed');
  if (!data.records.length) {
    container.innerHTML = '<div class="empty-state">ไม่มีหนังสือที่ถูกยืมอยู่ในขณะนี้</div>';
    return;
  }

  container.innerHTML = data.records.map((r) => `
    <article class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <strong>${escapeHtml(r.title)}</strong>
          <div class="book-meta">ISBN: ${escapeHtml(r.isbn)} • ${escapeHtml(r.category_name)}</div>
        </div>
        <span class="badge badge-borrowed">ถูกยืม</span>
      </div>
      <div class="book-meta" style="margin-top:6px;">
        ผู้ยืม: <strong>${escapeHtml(r.full_name)}</strong> (@${escapeHtml(r.username)})<br/>
        โทร: ${escapeHtml(r.phone)}<br/>
        วันที่ยืม: ${escapeHtml(r.borrow_date)} • กำหนดคืน: <strong>${escapeHtml(r.due_date)}</strong>
      </div>
      <div style="margin-top:10px;">
        <button class="btn btn-sm btn-success admin-return-btn" data-book-id="${r.book_id}">บันทึกการรับคืนหนังสือ</button>
      </div>
    </article>
  `).join('');

  container.querySelectorAll('.admin-return-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiFetch(`/api/books/${btn.dataset.bookId}/return`, { method: 'POST' });
        showToast(res.message, 'success');
        await refreshGlobalData();
        await renderAdminBorrowed();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function renderAccount() {
  const panel = $('#account-panel');
  if (!state.user) {
    panel.innerHTML = `
      <div class="card">
        <p style="margin-top:0;color:#475569;font-size:13.5px;">คุณยังไม่ได้เข้าสู่ระบบ กรุณาเลือกบทบาทที่ต้องการใช้งาน</p>
        <div class="menu-list">
          <button class="menu-row" data-nav="member-login"><span>🔑 เข้าสู่ระบบสมาชิก</span><span>›</span></button>
          <button class="menu-row" data-nav="register"><span>📝 สมัครสมาชิกใหม่</span><span>›</span></button>
          <button class="menu-row" data-nav="admin-login"><span>🛡️ เข้าสู่ระบบผู้ดูแลระบบ (Admin)</span><span>›</span></button>
        </div>
      </div>
    `;
  } else {
    const isAdmin = state.user.role === 'admin';
    panel.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <strong style="font-size:16px;">${escapeHtml(state.user.full_name)}</strong>
            <div class="book-meta">@${escapeHtml(state.user.username)} • ${escapeHtml(state.user.email)}</div>
          </div>
          <span class="badge ${isAdmin ? 'badge-admin' : 'badge-returned'}">${isAdmin ? 'Admin' : 'สมาชิก'}</span>
        </div>
      </div>
      <div class="menu-list">
        ${isAdmin ? `
          <button class="menu-row" data-nav="admin-members"><span>👥 แสดงข้อมูลสมาชิก</span><span>›</span></button>
          <button class="menu-row" data-nav="admin-add-book"><span>➕ เพิ่มรายการหนังสือ</span><span>›</span></button>
          <button class="menu-row" data-nav="admin-borrowed"><span>📋 แสดงรายการหนังสือที่ถูกยืม</span><span>›</span></button>
        ` : `
          <button class="menu-row" data-nav="books"><span>📚 รายการหนังสือทั้งหมด</span><span>›</span></button>
          <button class="menu-row" data-nav="borrow"><span>📥 ยืมหนังสือ</span><span>›</span></button>
          <button class="menu-row" data-nav="return"><span>📤 คืนหนังสือ</span><span>›</span></button>
          <button class="menu-row" data-nav="history"><span>🕒 ประวัติการยืม-คืนหนังสือ</span><span>›</span></button>
        `}
        <button class="menu-row" id="logout-btn" style="color:#dc2626;"><span>🚪 ออกจากระบบ</span><span>›</span></button>
      </div>
    `;
  }

  panel.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  $('#logout-btn')?.addEventListener('click', () => {
    saveAuth(null, null);
    renderHeader();
    showToast('ออกจากระบบแล้ว', 'success');
    navigate('home');
  });
}

async function navigate(screen) {
  state.currentScreen = screen;
  $$('.screen').forEach((el) => {
    el.classList.toggle('active', el.dataset.screen === screen);
  });

  const navTabMap = {
    home: 'home',
    books: 'books',
    borrow: 'borrow',
    return: 'return',
    account: 'account',
    history: 'account',
    'member-login': 'account',
    register: 'account',
    'admin-login': 'account',
    'admin-members': 'account',
    'admin-add-book': 'account',
    'admin-borrowed': 'account'
  };
  const activeTab = navTabMap[screen] || 'home';
  $$('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === activeTab);
  });

  $('#app-content').scrollTop = 0;

  try {
    if (screen === 'home') {
      await refreshGlobalData();
      renderHome();
    } else if (screen === 'books') {
      await renderBooks();
    } else if (screen === 'borrow') {
      await refreshGlobalData();
      renderBorrow();
    } else if (screen === 'return') {
      await renderReturn();
    } else if (screen === 'history') {
      await renderHistory();
    } else if (screen === 'admin-members') {
      await renderAdminMembers();
    } else if (screen === 'admin-add-book') {
      await refreshGlobalData();
      renderAdminAddBook();
    } else if (screen === 'admin-borrowed') {
      await renderAdminBorrowed();
    } else if (screen === 'account') {
      renderAccount();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function bindEvents() {
  $$('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  $('#books-search').addEventListener('input', () => renderBooks());
  $('#books-category-filter').addEventListener('change', () => renderBooks());
  $('#books-status-filter').addEventListener('change', () => renderBooks());

  $('#borrow-book-select').addEventListener('change', updateBorrowPreview);
  $('#borrow-days').addEventListener('change', updateBorrowPreview);

  // 2.2.4 Register form
  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setFormError('#register-error', '');
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    if (!payload.username.trim() || !payload.password || !payload.full_name.trim() || !payload.email.trim() || !payload.phone.trim()) {
      setFormError('#register-error', 'กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง');
      return;
    }

    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      saveAuth(res.token, res.user);
      renderHeader();
      e.target.reset();
      showToast(res.message, 'success');
      navigate('home');
    } catch (err) {
      setFormError('#register-error', err.message);
    }
  });

  // 2.2.5 Member Login form
  $('#member-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setFormError('#member-login-error', '');
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.expected_role = 'member';

    if (!payload.username.trim() || !payload.password) {
      setFormError('#member-login-error', 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน');
      return;
    }

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      saveAuth(res.token, res.user);
      renderHeader();
      e.target.reset();
      showToast(res.message, 'success');
      navigate('home');
    } catch (err) {
      setFormError('#member-login-error', err.message);
    }
  });

  // 2.2.11 Admin Login form
  $('#admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setFormError('#admin-login-error', '');
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.expected_role = 'admin';

    if (!payload.username.trim() || !payload.password) {
      setFormError('#admin-login-error', 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน');
      return;
    }

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      saveAuth(res.token, res.user);
      renderHeader();
      e.target.reset();
      showToast(res.message, 'success');
      navigate('account');
    } catch (err) {
      setFormError('#admin-login-error', err.message);
    }
  });

  // 2.2.8 Borrow Book form
  $('#borrow-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setFormError('#borrow-error', '');
    const bookId = $('#borrow-book-select').value;
    const days = Number($('#borrow-days').value || 7);

    if (!bookId) {
      setFormError('#borrow-error', 'กรุณาเลือกหนังสือที่ต้องการยืม');
      return;
    }

    try {
      const res = await apiFetch(`/api/books/${bookId}/borrow`, {
        method: 'POST',
        body: JSON.stringify({ days })
      });
      showToast(res.message, 'success');
      await refreshGlobalData();
      navigate('return');
    } catch (err) {
      setFormError('#borrow-error', err.message);
      showToast(err.message, 'error');
    }
  });

  // 2.2.13 Admin Add Book form
  $('#add-book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setFormError('#add-book-error', '');
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.category_id = Number(payload.category_id);

    if (!payload.isbn.trim() || !payload.title.trim() || !payload.author.trim()) {
      setFormError('#add-book-error', 'กรุณากรอกรหัส ISBN ชื่อหนังสือ และผู้แต่งให้ครบถ้วน');
      return;
    }

    try {
      const res = await apiFetch('/api/admin/books', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showToast(res.message, 'success');
      e.target.reset();
      await refreshGlobalData();
      navigate('books');
    } catch (err) {
      setFormError('#add-book-error', err.message);
    }
  });
}

async function init() {
  loadAuth();
  if (state.token) {
    try {
      const me = await apiFetch('/api/auth/me');
      state.user = me.user;
    } catch {
      saveAuth(null, null);
    }
  }
  renderHeader();
  bindEvents();
  await refreshGlobalData();
  renderHome();
}

init();
