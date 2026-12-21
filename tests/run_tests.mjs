import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.mjs';
import { localApiFetch } from '../public/local_api.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-test-'));
const testDbPath = path.join(tmpDir, 'test_library.db');
const { server, db } = createApp({ dbPath: testDbPath, seed: true });

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const BASE = `http://127.0.0.1:${port}`;

async function req(endpoint, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

const results = [];
async function testCase(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`PASS [${id}] ${name}`);
  } catch (err) {
    results.push({ id, name, passed: false, error: err.message });
    console.error(`FAIL [${id}] ${name}:`, err.message);
  }
}

try {
  // TC-01: Seed counts (>= 3 per table)
  await testCase('TC-01', 'ตรวจสอบจำนวนตารางและข้อมูลตัวอย่างใน SQLite (>= 3 รายการต่อตาราง)', async () => {
    const tables = ['categories', 'users', 'books', 'borrow_records'];
    for (const t of tables) {
      const count = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
      assert.ok(count >= 3, `Table ${t} has ${count} rows (< 3)`);
    }
  });

  // TC-02: Display all books & statuses (2.2.6, 2.2.7)
  await testCase('TC-02', 'แสดงรายการหนังสือทั้งหมดพร้อมสถานะว่าง/ถูกยืมแล้ว', async () => {
    const res = await req('/api/books');
    assert.equal(res.status, 200);
    assert.ok(res.data.books.length >= 5);
    assert.ok(res.data.books.some((b) => b.status === 'available'));
    assert.ok(res.data.books.some((b) => b.status === 'borrowed'));
  });

  // TC-03: Register incomplete input validation (2.2.4, 2.3.2)
  await testCase('TC-03', 'สมัครสมาชิกกรณีกรอกข้อมูลไม่ครบถ้วน ต้องแจ้งเตือน Error 400', async () => {
    const res = await req('/api/auth/register', {
      method: 'POST',
      body: { username: 'newuser', password: '', full_name: '', email: '', phone: '' }
    });
    assert.equal(res.status, 400);
    assert.ok(res.data.error);
  });

  // TC-04: Register valid new member (2.2.4)
  let newMemberToken = '';
  await testCase('TC-04', 'สมัครสมาชิกใหม่ด้วยข้อมูลครบถ้วนสำเร็จ', async () => {
    const res = await req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'malai2026',
        password: 'password123',
        full_name: 'มาลัย ใจดี',
        email: 'malai@mail.com',
        phone: '089-999-8888'
      }
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'member');
    newMemberToken = res.data.token;
  });

  // TC-05: Member login & wrong role rejection (2.2.5, 2.2.11)
  let somchaiToken = '';
  await testCase('TC-05', 'เข้าสู่ระบบสมาชิกสำเร็จ และป้องกันสมาชิกเข้าหน้าผู้ดูแลระบบ', async () => {
    const okLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { username: 'somchai', password: '123456', expected_role: 'member' }
    });
    assert.equal(okLogin.status, 200);
    somchaiToken = okLogin.data.token;

    const wrongRole = await req('/api/auth/login', {
      method: 'POST',
      body: { username: 'somchai', password: '123456', expected_role: 'admin' }
    });
    assert.equal(wrongRole.status, 403);
  });

  // TC-06: Borrow available book (2.2.8)
  await testCase('TC-06', 'ยืมหนังสือที่สถานะว่างสำเร็จ และสถานะเปลี่ยนเป็น borrowed', async () => {
    const res = await req('/api/books/1/borrow', {
      method: 'POST',
      token: newMemberToken,
      body: { days: 7 }
    });
    assert.equal(res.status, 201);
    const booksRes = await req('/api/books');
    const book1 = booksRes.data.books.find((b) => b.book_id === 1);
    assert.equal(book1.status, 'borrowed');
  });

  // TC-07: Borrow already borrowed book (2.3.2)
  await testCase('TC-07', 'ยืมหนังสือที่ถูกยืมไปแล้ว ต้องปฏิเสธด้วยรหัส 409 Conflict', async () => {
    const res = await req('/api/books/1/borrow', {
      method: 'POST',
      token: somchaiToken,
      body: { days: 7 }
    });
    assert.equal(res.status, 409);
    assert.match(res.data.error, /ถูกยืมไปแล้ว/);
  });

  // TC-08: Return book by wrong member vs rightful borrower (2.2.9)
  await testCase('TC-08', 'สมาชิกอื่นไม่สามารถคืนหนังสือแทนผู้ยืมได้ และผู้ยืมจริงคืนสำเร็จ', async () => {
    const wrongReturn = await req('/api/books/1/return', {
      method: 'POST',
      token: somchaiToken
    });
    assert.equal(wrongReturn.status, 403);

    const okReturn = await req('/api/books/1/return', {
      method: 'POST',
      token: newMemberToken
    });
    assert.equal(okReturn.status, 200);

    const booksRes = await req('/api/books');
    const book1 = booksRes.data.books.find((b) => b.book_id === 1);
    assert.equal(book1.status, 'available');
  });

  // TC-09: Member borrow/return history (2.2.10)
  await testCase('TC-09', 'แสดงประวัติการยืม-คืนหนังสือของสมาชิกถูกต้อง', async () => {
    const res = await req('/api/borrow/history', { token: newMemberToken });
    assert.equal(res.status, 200);
    assert.equal(res.data.records.length, 1);
    assert.equal(res.data.records[0].status, 'returned');
    assert.ok(res.data.records[0].return_date);
  });

  // TC-10: Admin login, view members, add book, view borrowed books (2.2.11 - 2.2.14)
  let adminToken = '';
  await testCase('TC-10', 'ผู้ดูแลระบบเข้าสู่ระบบ ดูสมาชิก เพิ่มหนังสือ และดูหนังสือที่ถูกยืมได้', async () => {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'admin1234', expected_role: 'admin' }
    });
    assert.equal(login.status, 200);
    adminToken = login.data.token;

    const membersRes = await req('/api/admin/members', { token: adminToken });
    assert.equal(membersRes.status, 200);
    assert.ok(membersRes.data.members.length >= 4);

    // Test incomplete book input
    const badBook = await req('/api/admin/books', {
      method: 'POST',
      token: adminToken,
      body: { isbn: '', title: '', author: '', category_id: 1 }
    });
    assert.equal(badBook.status, 400);

    // Add valid book
    const addBook = await req('/api/admin/books', {
      method: 'POST',
      token: adminToken,
      body: {
        isbn: '978-616-0100-99-9',
        title: 'พื้นฐานปัญญาประดิษฐ์',
        author: 'รศ.ดร.กิตติชัย',
        category_id: 1,
        cover_color: '#8B5CF6'
      }
    });
    assert.equal(addBook.status, 201);

    // Check borrowed books list
    const borrowedRes = await req('/api/admin/borrowed', { token: adminToken });
    assert.equal(borrowedRes.status, 200);
    assert.ok(borrowedRes.data.records.length >= 2);
  });

  // TC-11: Static Web fallback (local_api.js) verification for GitHub Pages
  await testCase('TC-11', 'ตรวจสอบระบบจำลอง LocalStorage สำหรับหน้าเว็บ GitHub Pages ทำงานครบทุกขั้นตอน', async () => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    };
    const stats = await localApiFetch('/api/stats');
    assert.equal(stats.totalBooks, 5);
    const login = await localApiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'somchai', password: '123456', expected_role: 'member' })
    });
    assert.equal(login.user.username, 'somchai');
    const borrowRes = await localApiFetch('/api/books/1/borrow', {
      method: 'POST',
      body: JSON.stringify({ days: 7 })
    }, login.token);
    assert.equal(borrowRes.record.status, 'borrowed');
    const retRes = await localApiFetch('/api/books/1/return', { method: 'POST' }, login.token);
    assert.equal(retRes.record.status, 'returned');
  });
} finally {
  server.close();
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) {
  process.exit(1);
}
