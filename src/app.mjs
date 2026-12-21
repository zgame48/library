import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  openDatabase,
  seedDatabase,
  hashPassword,
  verifyPassword,
  DEFAULT_DB_PATH,
  ROOT_DIR
} from './database.mjs';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const VALID_COLORS = new Set([
  '#2563EB',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444'
]);

function createToken(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sendJson(res, statusCode, body) {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(json);
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(dateIso, days) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return false;
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(resolved).pipe(res);
  return true;
}

/**
 * Create the HTTP server and SQLite database binding for the library mobile app.
 * @param {{ dbPath?: string, secret?: string, seed?: boolean }} [options]
 */
export function createApp({
  dbPath = DEFAULT_DB_PATH,
  secret = process.env.APP_SECRET || 'library-mobile-app-dev-secret-2026',
  seed = true
} = {}) {
  const db = openDatabase(dbPath);
  if (seed) {
    seedDatabase(db);
  }

  function getAuthUser(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    const payload = verifyToken(token, secret);
    if (!payload || !payload.user_id) return null;
    return db
      .prepare('SELECT user_id, username, full_name, email, phone, role, created_at FROM users WHERE user_id = ?')
      .get(payload.user_id) || null;
  }

  function requireAuth(req, res, requiredRole = null) {
    const user = getAuthUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบก่อนทำรายการ' });
      return null;
    }
    if (requiredRole && user.role !== requiredRole) {
      sendJson(res, 403, { error: 'บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนนี้' });
      return null;
    }
    return user;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;
      const method = req.method.toUpperCase();

      if (!pathname.startsWith('/api/')) {
        if (method === 'GET' && serveStaticFile(pathname, res)) {
          return;
        }
        sendJson(res, 404, { error: 'ไม่พบทรัพยากรที่ร้องขอ' });
        return;
      }

      // 1. Health & Stats
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, database: 'sqlite' });
        return;
      }

      if (method === 'GET' && pathname === '/api/stats') {
        const bookCounts = db.prepare(`
          SELECT
            COUNT(*) AS totalBooks,
            SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS availableBooks,
            SUM(CASE WHEN status = 'borrowed' THEN 1 ELSE 0 END) AS borrowedBooks
          FROM books
        `).get();
        const memberCount = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'member'`).get().count;
        const categories = db.prepare('SELECT category_id, category_name FROM categories ORDER BY category_id ASC').all();
        sendJson(res, 200, {
          totalBooks: bookCounts.totalBooks || 0,
          availableBooks: bookCounts.availableBooks || 0,
          borrowedBooks: bookCounts.borrowedBooks || 0,
          totalMembers: memberCount || 0,
          categories
        });
        return;
      }

      if (method === 'GET' && pathname === '/api/categories') {
        const categories = db.prepare('SELECT category_id, category_name FROM categories ORDER BY category_id ASC').all();
        sendJson(res, 200, { categories });
        return;
      }

      // 2. Auth: Register (2.2.4)
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        const fullName = String(body.full_name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();

        if (!username || !password || !fullName || !email || !phone) {
          sendJson(res, 400, { error: 'กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง' });
          return;
        }
        if (username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
          sendJson(res, 400, { error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร (ภาษาอังกฤษ ตัวเลข หรือ _ . -)' });
          return;
        }
        if (password.length < 6) {
          sendJson(res, 400, { error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          sendJson(res, 400, { error: 'รูปแบบอีเมลไม่ถูกต้อง' });
          return;
        }

        const existing = db
          .prepare('SELECT user_id FROM users WHERE username = ? OR email = ?')
          .get(username, email);
        if (existing) {
          sendJson(res, 409, { error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });
          return;
        }

        const createdAt = todayIso();
        const result = db.prepare(`
          INSERT INTO users (username, password_hash, full_name, email, phone, role, created_at)
          VALUES (?, ?, ?, ?, ?, 'member', ?)
        `).run(username, hashPassword(password), fullName, email, phone, createdAt);

        const user = db
          .prepare('SELECT user_id, username, full_name, email, phone, role, created_at FROM users WHERE user_id = ?')
          .get(Number(result.lastInsertRowid));
        const token = createToken({ user_id: user.user_id, role: user.role, exp: Date.now() + 7 * 86400 * 1000 }, secret);
        sendJson(res, 201, { message: 'สมัครสมาชิกสำเร็จ', token, user });
        return;
      }

      // 3. Auth: Login (2.2.5 Member & 2.2.11 Admin)
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        const expectedRole = body.expected_role ? String(body.expected_role) : null;

        if (!username || !password) {
          sendJson(res, 400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน' });
          return;
        }

        const found = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!found || !verifyPassword(password, found.password_hash)) {
          sendJson(res, 401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
          return;
        }

        if (expectedRole && found.role !== expectedRole) {
          const msg = expectedRole === 'admin'
            ? 'บัญชีนี้ไม่ใช่ผู้ดูแลระบบ (Admin)'
            : 'กรุณาเข้าสู่ระบบผ่านหน้าสำหรับผู้ดูแลระบบ';
          sendJson(res, 403, { error: msg });
          return;
        }

        const user = {
          user_id: found.user_id,
          username: found.username,
          full_name: found.full_name,
          email: found.email,
          phone: found.phone,
          role: found.role,
          created_at: found.created_at
        };
        const token = createToken({ user_id: user.user_id, role: user.role, exp: Date.now() + 7 * 86400 * 1000 }, secret);
        sendJson(res, 200, { message: 'เข้าสู่ระบบสำเร็จ', token, user });
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const user = requireAuth(req, res);
        if (!user) return;
        sendJson(res, 200, { user });
        return;
      }

      // 4. Books list & status (2.2.6 & 2.2.7)
      if (method === 'GET' && pathname === '/api/books') {
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const categoryId = url.searchParams.get('category_id');
        const statusFilter = url.searchParams.get('status');

        let sql = `
          SELECT
            b.book_id, b.isbn, b.title, b.author, b.category_id,
            c.category_name, b.status, b.cover_color, b.created_at,
            br.user_id AS current_borrower_id,
            u.full_name AS current_borrower_name,
            br.due_date AS current_due_date
          FROM books b
          JOIN categories c ON b.category_id = c.category_id
          LEFT JOIN borrow_records br ON br.book_id = b.book_id AND br.status = 'borrowed'
          LEFT JOIN users u ON u.user_id = br.user_id
          WHERE 1 = 1
        `;
        const params = [];

        if (q) {
          sql += ` AND (LOWER(b.title) LIKE ? OR LOWER(b.author) LIKE ? OR LOWER(b.isbn) LIKE ?)`;
          params.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        if (categoryId && categoryId !== 'all') {
          sql += ` AND b.category_id = ?`;
          params.push(Number(categoryId));
        }
        if (statusFilter === 'available' || statusFilter === 'borrowed') {
          sql += ` AND b.status = ?`;
          params.push(statusFilter);
        }
        sql += ` ORDER BY b.book_id DESC`;

        const books = db.prepare(sql).all(...params);
        sendJson(res, 200, { books });
        return;
      }

      // 5. Borrow Book (2.2.8)
      const borrowMatch = pathname.match(/^\/api\/books\/(\d+)\/borrow$/);
      if (method === 'POST' && borrowMatch) {
        const user = requireAuth(req, res);
        if (!user) return;
        const bookId = Number(borrowMatch[1]);
        const body = await readJsonBody(req);
        const days = Number(body.days ?? 7);

        if (!Number.isInteger(days) || days < 1 || days > 30) {
          sendJson(res, 400, { error: 'จำนวนวันที่ยืมต้องเป็นตัวเลขระหว่าง 1 ถึง 30 วัน' });
          return;
        }

        const borrowDate = todayIso();
        const dueDate = addDaysIso(borrowDate, days);

        db.exec('BEGIN IMMEDIATE;');
        try {
          const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(bookId);
          if (!book) {
            db.exec('ROLLBACK;');
            sendJson(res, 404, { error: 'ไม่พบหนังสือที่ต้องการยืม' });
            return;
          }
          if (book.status !== 'available') {
            db.exec('ROLLBACK;');
            sendJson(res, 409, { error: 'ไม่สามารถยืมได้ เนื่องจากหนังสือเล่มนี้ถูกยืมไปแล้ว' });
            return;
          }

          db.prepare(`UPDATE books SET status = 'borrowed' WHERE book_id = ?`).run(bookId);
          const insertRes = db.prepare(`
            INSERT INTO borrow_records (user_id, book_id, borrow_date, due_date, return_date, status)
            VALUES (?, ?, ?, ?, NULL, 'borrowed')
          `).run(user.user_id, bookId, borrowDate, dueDate);

          const record = db.prepare(`
            SELECT br.*, b.title, b.isbn, b.author
            FROM borrow_records br
            JOIN books b ON b.book_id = br.book_id
            WHERE br.record_id = ?
          `).get(Number(insertRes.lastInsertRowid));

          db.exec('COMMIT;');
          sendJson(res, 201, { message: 'บันทึกการยืมหนังสือสำเร็จ', record });
          return;
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
      }

      // 6. Return Book (2.2.9)
      const returnMatch = pathname.match(/^\/api\/books\/(\d+)\/return$/);
      if (method === 'POST' && returnMatch) {
        const user = requireAuth(req, res);
        if (!user) return;
        const bookId = Number(returnMatch[1]);
        const returnDate = todayIso();

        db.exec('BEGIN IMMEDIATE;');
        try {
          const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(bookId);
          if (!book) {
            db.exec('ROLLBACK;');
            sendJson(res, 404, { error: 'ไม่พบหนังสือในระบบ' });
            return;
          }

          const activeRecord = db.prepare(`
            SELECT * FROM borrow_records
            WHERE book_id = ? AND status = 'borrowed'
            ORDER BY record_id DESC LIMIT 1
          `).get(bookId);

          if (!activeRecord || book.status !== 'borrowed') {
            db.exec('ROLLBACK;');
            sendJson(res, 409, { error: 'หนังสือเล่มนี้ไม่ได้อยู่ในสถานะถูกยืม' });
            return;
          }

          if (user.role !== 'admin' && activeRecord.user_id !== user.user_id) {
            db.exec('ROLLBACK;');
            sendJson(res, 403, { error: 'คุณไม่สามารถคืนหนังสือที่สมาชิกท่านอื่นเป็นผู้ยืมได้' });
            return;
          }

          db.prepare(`UPDATE books SET status = 'available' WHERE book_id = ?`).run(bookId);
          db.prepare(`
            UPDATE borrow_records
            SET status = 'returned', return_date = ?
            WHERE record_id = ?
          `).run(returnDate, activeRecord.record_id);

          const updated = db.prepare(`
            SELECT br.*, b.title, b.isbn, b.author
            FROM borrow_records br
            JOIN books b ON b.book_id = br.book_id
            WHERE br.record_id = ?
          `).get(activeRecord.record_id);

          db.exec('COMMIT;');
          sendJson(res, 200, { message: 'บันทึกการคืนหนังสือสำเร็จ', record: updated });
          return;
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
      }

      // 7. Active Borrows for current user (2.2.9)
      if (method === 'GET' && pathname === '/api/borrow/active') {
        const user = requireAuth(req, res);
        if (!user) return;
        const records = db.prepare(`
          SELECT
            br.record_id, br.book_id, br.borrow_date, br.due_date, br.status,
            b.isbn, b.title, b.author, b.cover_color, c.category_name
          FROM borrow_records br
          JOIN books b ON b.book_id = br.book_id
          JOIN categories c ON c.category_id = b.category_id
          WHERE br.user_id = ? AND br.status = 'borrowed'
          ORDER BY br.record_id DESC
        `).all(user.user_id);
        sendJson(res, 200, { records });
        return;
      }

      // 8. Borrow/Return History for current user (2.2.10)
      if (method === 'GET' && pathname === '/api/borrow/history') {
        const user = requireAuth(req, res);
        if (!user) return;
        const records = db.prepare(`
          SELECT
            br.record_id, br.book_id, br.borrow_date, br.due_date, br.return_date, br.status,
            b.isbn, b.title, b.author, b.cover_color, c.category_name
          FROM borrow_records br
          JOIN books b ON b.book_id = br.book_id
          JOIN categories c ON c.category_id = b.category_id
          WHERE br.user_id = ?
          ORDER BY br.record_id DESC
        `).all(user.user_id);
        sendJson(res, 200, { records });
        return;
      }

      // 9. Admin: View Members (2.2.12)
      if (method === 'GET' && pathname === '/api/admin/members') {
        const admin = requireAuth(req, res, 'admin');
        if (!admin) return;
        const members = db.prepare(`
          SELECT
            u.user_id, u.username, u.full_name, u.email, u.phone, u.role, u.created_at,
            SUM(CASE WHEN br.status = 'borrowed' THEN 1 ELSE 0 END) AS active_borrows,
            COUNT(br.record_id) AS total_borrows
          FROM users u
          LEFT JOIN borrow_records br ON br.user_id = u.user_id
          WHERE u.role = 'member'
          GROUP BY u.user_id
          ORDER BY u.user_id ASC
        `).all();
        sendJson(res, 200, { members });
        return;
      }

      // 10. Admin: Add Book (2.2.13)
      if (method === 'POST' && pathname === '/api/admin/books') {
        const admin = requireAuth(req, res, 'admin');
        if (!admin) return;
        const body = await readJsonBody(req);
        const isbn = String(body.isbn || '').trim();
        const title = String(body.title || '').trim();
        const author = String(body.author || '').trim();
        const categoryId = Number(body.category_id);
        const coverColor = VALID_COLORS.has(body.cover_color) ? body.cover_color : '#2563EB';

        if (!isbn || !title || !author || !Number.isInteger(categoryId)) {
          sendJson(res, 400, { error: 'กรุณากรอกข้อมูลหนังสือ (ISBN, ชื่อหนังสือ, ผู้แต่ง, หมวดหมู่) ให้ครบถ้วน' });
          return;
        }

        const cat = db.prepare('SELECT category_id FROM categories WHERE category_id = ?').get(categoryId);
        if (!cat) {
          sendJson(res, 400, { error: 'ไม่พบหมวดหมู่หนังสือที่เลือก' });
          return;
        }

        const duplicate = db.prepare('SELECT book_id FROM books WHERE isbn = ?').get(isbn);
        if (duplicate) {
          sendJson(res, 409, { error: 'รหัส ISBN นี้มีอยู่ในระบบแล้ว' });
          return;
        }

        const createdAt = todayIso();
        const resInsert = db.prepare(`
          INSERT INTO books (isbn, title, author, category_id, status, cover_color, created_at)
          VALUES (?, ?, ?, ?, 'available', ?, ?)
        `).run(isbn, title, author, categoryId, coverColor, createdAt);

        const book = db.prepare(`
          SELECT b.*, c.category_name
          FROM books b
          JOIN categories c ON c.category_id = b.category_id
          WHERE b.book_id = ?
        `).get(Number(resInsert.lastInsertRowid));

        sendJson(res, 201, { message: 'เพิ่มรายการหนังสือสำเร็จ', book });
        return;
      }

      // 11. Admin: View Borrowed Books (2.2.14)
      if (method === 'GET' && pathname === '/api/admin/borrowed') {
        const admin = requireAuth(req, res, 'admin');
        if (!admin) return;
        const records = db.prepare(`
          SELECT
            br.record_id, br.book_id, br.user_id, br.borrow_date, br.due_date, br.status,
            b.isbn, b.title, b.author, b.cover_color, c.category_name,
            u.username, u.full_name, u.phone, u.email
          FROM borrow_records br
          JOIN books b ON b.book_id = br.book_id
          JOIN categories c ON c.category_id = b.category_id
          JOIN users u ON u.user_id = br.user_id
          WHERE br.status = 'borrowed'
          ORDER BY br.borrow_date ASC, br.record_id ASC
        `).all();
        sendJson(res, 200, { records });
        return;
      }

      sendJson(res, 404, { error: 'ไม่พบ API Endpoint ที่ร้องขอ' });
    } catch (err) {
      if (err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
        return;
      }
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'ขนาดข้อมูลใหญ่เกินกำหนด' });
        return;
      }
      console.error('Server error:', err);
      sendJson(res, 500, { error: 'เกิดข้อผิดพลาดภายในระบบ' });
    }
  });

  return { server, db };
}
