const DB_STORAGE_KEY = 'mobile_library_static_db_v1';

const VALID_COLORS = new Set([
  '#2563EB',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444'
]);

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(dateIso, days) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days));
  return d.toISOString().slice(0, 10);
}

function createInitialState() {
  return {
    categories: [
      { category_id: 1, category_name: 'เทคโนโลยีและคอมพิวเตอร์' },
      { category_id: 2, category_name: 'วิทยาศาสตร์และคณิตศาสตร์' },
      { category_id: 3, category_name: 'วรรณกรรมและนิยาย' },
      { category_id: 4, category_name: 'บริหารธุรกิจและการเงิน' }
    ],
    users: [
      {
        user_id: 1,
        username: 'admin',
        password: 'admin1234',
        full_name: 'ผู้ดูแลระบบ สมศักดิ์ ใจดี',
        email: 'admin@library.ac.th',
        phone: '081-100-0001',
        role: 'admin',
        created_at: '2026-11-01'
      },
      {
        user_id: 2,
        username: 'somchai',
        password: '123456',
        full_name: 'สมชาย รักการอ่าน',
        email: 'somchai@mail.com',
        phone: '081-234-5678',
        role: 'member',
        created_at: '2026-11-10'
      },
      {
        user_id: 3,
        username: 'suda',
        password: '123456',
        full_name: 'สุดา มานะกิจ',
        email: 'suda@mail.com',
        phone: '082-345-6789',
        role: 'member',
        created_at: '2026-11-15'
      },
      {
        user_id: 4,
        username: 'ananda',
        password: '123456',
        full_name: 'อนันต์ พัฒนชัย',
        email: 'ananda@mail.com',
        phone: '083-456-7890',
        role: 'member',
        created_at: '2026-11-20'
      }
    ],
    books: [
      {
        book_id: 1,
        isbn: '978-616-0100-01-1',
        title: 'การพัฒนาแอปพลิเคชันบนอุปกรณ์เคลื่อนที่',
        author: 'อ.ดร.วิชัย วัฒนา',
        category_id: 1,
        status: 'available',
        cover_color: '#2563EB',
        created_at: '2026-11-02'
      },
      {
        book_id: 2,
        isbn: '978-616-0100-02-8',
        title: 'การออกแบบฐานข้อมูลเชิงสัมพันธ์และ SQL',
        author: 'ผศ.นภา ศรีสุข',
        category_id: 1,
        status: 'borrowed',
        cover_color: '#0EA5E9',
        created_at: '2026-11-03'
      },
      {
        book_id: 3,
        isbn: '978-616-0100-03-5',
        title: 'ฟิสิกส์ยุคใหม่สำหรับนักศึกษา',
        author: 'รศ.ดร.ปกรณ์ วิทยา',
        category_id: 2,
        status: 'available',
        cover_color: '#10B981',
        created_at: '2026-11-05'
      },
      {
        book_id: 4,
        isbn: '978-616-0100-04-2',
        title: 'หลักการบริหารจัดการยุคดิจิทัล',
        author: 'ดร.อรุณี เก่งกล้า',
        category_id: 4,
        status: 'borrowed',
        cover_color: '#F59E0B',
        created_at: '2026-11-06'
      },
      {
        book_id: 5,
        isbn: '978-616-0100-05-9',
        title: 'ความสุขของกะทิ',
        author: 'งามพรรณ เวชชาชีวะ',
        category_id: 3,
        status: 'available',
        cover_color: '#EC4899',
        created_at: '2026-11-08'
      }
    ],
    borrow_records: [
      {
        record_id: 1,
        user_id: 2,
        book_id: 1,
        borrow_date: '2026-11-20',
        due_date: '2026-11-27',
        return_date: '2026-11-25',
        status: 'returned'
      },
      {
        record_id: 2,
        user_id: 4,
        book_id: 5,
        borrow_date: '2026-11-28',
        due_date: '2026-12-05',
        return_date: '2026-12-03',
        status: 'returned'
      },
      {
        record_id: 3,
        user_id: 2,
        book_id: 2,
        borrow_date: '2026-12-12',
        due_date: '2026-12-19',
        return_date: null,
        status: 'borrowed'
      },
      {
        record_id: 4,
        user_id: 3,
        book_id: 4,
        borrow_date: '2026-12-14',
        due_date: '2026-12-21',
        return_date: null,
        status: 'borrowed'
      }
    ]
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.books) && Array.isArray(parsed.users)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors and fall back to seed state.
  }
  const seeded = createInitialState();
  saveDb(seeded);
  return seeded;
}

function saveDb(db) {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
}

function nextId(rows, field) {
  return rows.reduce((max, row) => Math.max(max, Number(row[field] || 0)), 0) + 1;
}

function publicUser(u) {
  return {
    user_id: u.user_id,
    username: u.username,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    created_at: u.created_at
  };
}

function createLocalToken(user) {
  return `local.${user.user_id}.${user.role}`;
}

function getAuthUser(db, token, requiredRole = null) {
  if (!token || !String(token).startsWith('local.')) {
    const err = new Error('กรุณาเข้าสู่ระบบก่อนทำรายการ');
    err.status = 401;
    throw err;
  }
  const parts = String(token).split('.');
  const userId = Number(parts[1]);
  const user = db.users.find((u) => u.user_id === userId);
  if (!user) {
    const err = new Error('กรุณาเข้าสู่ระบบก่อนทำรายการ');
    err.status = 401;
    throw err;
  }
  if (requiredRole && user.role !== requiredRole) {
    const err = new Error('บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนนี้');
    err.status = 403;
    throw err;
  }
  return publicUser(user);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Local browser fallback mirroring all /api/* endpoints when deployed statically
 * (such as GitHub Pages) without a running Node.js server.
 */
export async function localApiFetch(url, options = {}, token = null) {
  const parsedUrl = new URL(url, 'https://local.app');
  const pathname = parsedUrl.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const db = loadDb();

  if (method === 'GET' && pathname === '/api/health') {
    return { ok: true, database: 'localStorage' };
  }

  if (method === 'GET' && pathname === '/api/stats') {
    return {
      totalBooks: db.books.length,
      availableBooks: db.books.filter((b) => b.status === 'available').length,
      borrowedBooks: db.books.filter((b) => b.status === 'borrowed').length,
      totalMembers: db.users.filter((u) => u.role === 'member').length,
      categories: [...db.categories].sort((a, b) => a.category_id - b.category_id)
    };
  }

  if (method === 'GET' && pathname === '/api/categories') {
    return { categories: [...db.categories].sort((a, b) => a.category_id - b.category_id) };
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const fullName = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();

    if (!username || !password || !fullName || !email || !phone) {
      throw httpError(400, 'กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง');
    }
    if (username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      throw httpError(400, 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร (ภาษาอังกฤษ ตัวเลข หรือ _ . -)');
    }
    if (password.length < 6) {
      throw httpError(400, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError(400, 'รูปแบบอีเมลไม่ถูกต้อง');
    }

    if (db.users.some((u) => u.username === username || u.email === email)) {
      throw httpError(409, 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว');
    }

    const created = {
      user_id: nextId(db.users, 'user_id'),
      username,
      password,
      full_name: fullName,
      email,
      phone,
      role: 'member',
      created_at: todayIso()
    };
    db.users.push(created);
    saveDb(db);

    const user = publicUser(created);
    return { message: 'สมัครสมาชิกสำเร็จ', token: createLocalToken(user), user };
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const expectedRole = body.expected_role ? String(body.expected_role) : null;

    if (!username || !password) {
      throw httpError(400, 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน');
    }

    const found = db.users.find((u) => u.username === username && u.password === password);
    if (!found) {
      throw httpError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }
    if (expectedRole && found.role !== expectedRole) {
      const msg = expectedRole === 'admin'
        ? 'บัญชีนี้ไม่ใช่ผู้ดูแลระบบ (Admin)'
        : 'กรุณาเข้าสู่ระบบผ่านหน้าสำหรับผู้ดูแลระบบ';
      throw httpError(403, msg);
    }

    const user = publicUser(found);
    return { message: 'เข้าสู่ระบบสำเร็จ', token: createLocalToken(user), user };
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    return { user: getAuthUser(db, token) };
  }

  if (method === 'GET' && pathname === '/api/books') {
    const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const categoryId = parsedUrl.searchParams.get('category_id');
    const statusFilter = parsedUrl.searchParams.get('status');

    const catMap = Object.fromEntries(db.categories.map((c) => [c.category_id, c.category_name]));
    const userMap = Object.fromEntries(db.users.map((u) => [u.user_id, u]));

    const books = db.books
      .filter((b) => {
        if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q) && !b.isbn.toLowerCase().includes(q)) {
          return false;
        }
        if (categoryId && categoryId !== 'all' && b.category_id !== Number(categoryId)) {
          return false;
        }
        if ((statusFilter === 'available' || statusFilter === 'borrowed') && b.status !== statusFilter) {
          return false;
        }
        return true;
      })
      .map((b) => {
        const active = db.borrow_records.find((r) => r.book_id === b.book_id && r.status === 'borrowed');
        const borrower = active ? userMap[active.user_id] : null;
        return {
          ...b,
          category_name: catMap[b.category_id] || '',
          current_borrower_id: active ? active.user_id : null,
          current_borrower_name: borrower ? borrower.full_name : null,
          current_due_date: active ? active.due_date : null
        };
      })
      .sort((a, b) => b.book_id - a.book_id);

    return { books };
  }

  const borrowMatch = pathname.match(/^\/api\/books\/(\d+)\/borrow$/);
  if (method === 'POST' && borrowMatch) {
    const user = getAuthUser(db, token);
    const bookId = Number(borrowMatch[1]);
    const days = Number(body.days ?? 7);

    if (!Number.isInteger(days) || days < 1 || days > 30) {
      throw httpError(400, 'จำนวนวันที่ยืมต้องเป็นตัวเลขระหว่าง 1 ถึง 30 วัน');
    }

    const book = db.books.find((b) => b.book_id === bookId);
    if (!book) throw httpError(404, 'ไม่พบหนังสือที่ต้องการยืม');
    if (book.status !== 'available') {
      throw httpError(409, 'ไม่สามารถยืมได้ เนื่องจากหนังสือเล่มนี้ถูกยืมไปแล้ว');
    }

    const borrowDate = todayIso();
    const dueDate = addDaysIso(borrowDate, days);
    book.status = 'borrowed';

    const record = {
      record_id: nextId(db.borrow_records, 'record_id'),
      user_id: user.user_id,
      book_id: bookId,
      borrow_date: borrowDate,
      due_date: dueDate,
      return_date: null,
      status: 'borrowed'
    };
    db.borrow_records.push(record);
    saveDb(db);

    return {
      message: 'บันทึกการยืมหนังสือสำเร็จ',
      record: { ...record, title: book.title, isbn: book.isbn, author: book.author }
    };
  }

  const returnMatch = pathname.match(/^\/api\/books\/(\d+)\/return$/);
  if (method === 'POST' && returnMatch) {
    const user = getAuthUser(db, token);
    const bookId = Number(returnMatch[1]);
    const book = db.books.find((b) => b.book_id === bookId);
    if (!book) throw httpError(404, 'ไม่พบหนังสือในระบบ');

    const active = [...db.borrow_records]
      .reverse()
      .find((r) => r.book_id === bookId && r.status === 'borrowed');
    if (!active || book.status !== 'borrowed') {
      throw httpError(409, 'หนังสือเล่มนี้ไม่ได้อยู่ในสถานะถูกยืม');
    }
    if (user.role !== 'admin' && active.user_id !== user.user_id) {
      throw httpError(403, 'คุณไม่สามารถคืนหนังสือที่สมาชิกท่านอื่นเป็นผู้ยืมได้');
    }

    book.status = 'available';
    active.status = 'returned';
    active.return_date = todayIso();
    saveDb(db);

    return {
      message: 'บันทึกการคืนหนังสือสำเร็จ',
      record: { ...active, title: book.title, isbn: book.isbn, author: book.author }
    };
  }

  if (method === 'GET' && pathname === '/api/borrow/active') {
    const user = getAuthUser(db, token);
    const catMap = Object.fromEntries(db.categories.map((c) => [c.category_id, c.category_name]));
    const bookMap = Object.fromEntries(db.books.map((b) => [b.book_id, b]));
    const records = db.borrow_records
      .filter((r) => r.user_id === user.user_id && r.status === 'borrowed')
      .map((r) => {
        const b = bookMap[r.book_id];
        return {
          ...r,
          isbn: b?.isbn || '',
          title: b?.title || '',
          author: b?.author || '',
          cover_color: b?.cover_color || '#2563EB',
          category_name: catMap[b?.category_id] || ''
        };
      })
      .sort((a, b) => b.record_id - a.record_id);
    return { records };
  }

  if (method === 'GET' && pathname === '/api/borrow/history') {
    const user = getAuthUser(db, token);
    const catMap = Object.fromEntries(db.categories.map((c) => [c.category_id, c.category_name]));
    const bookMap = Object.fromEntries(db.books.map((b) => [b.book_id, b]));
    const records = db.borrow_records
      .filter((r) => r.user_id === user.user_id)
      .map((r) => {
        const b = bookMap[r.book_id];
        return {
          ...r,
          isbn: b?.isbn || '',
          title: b?.title || '',
          author: b?.author || '',
          cover_color: b?.cover_color || '#2563EB',
          category_name: catMap[b?.category_id] || ''
        };
      })
      .sort((a, b) => b.record_id - a.record_id);
    return { records };
  }

  if (method === 'GET' && pathname === '/api/admin/members') {
    getAuthUser(db, token, 'admin');
    const members = db.users
      .filter((u) => u.role === 'member')
      .map((u) => {
        const userRecords = db.borrow_records.filter((r) => r.user_id === u.user_id);
        return {
          ...publicUser(u),
          active_borrows: userRecords.filter((r) => r.status === 'borrowed').length,
          total_borrows: userRecords.length
        };
      })
      .sort((a, b) => a.user_id - b.user_id);
    return { members };
  }

  if (method === 'POST' && pathname === '/api/admin/books') {
    getAuthUser(db, token, 'admin');
    const isbn = String(body.isbn || '').trim();
    const title = String(body.title || '').trim();
    const author = String(body.author || '').trim();
    const categoryId = Number(body.category_id);
    const coverColor = VALID_COLORS.has(body.cover_color) ? body.cover_color : '#2563EB';

    if (!isbn || !title || !author || !Number.isInteger(categoryId)) {
      throw httpError(400, 'กรุณากรอกข้อมูลหนังสือ (ISBN, ชื่อหนังสือ, ผู้แต่ง, หมวดหมู่) ให้ครบถ้วน');
    }

    const cat = db.categories.find((c) => c.category_id === categoryId);
    if (!cat) throw httpError(400, 'ไม่พบหมวดหมู่หนังสือที่เลือก');
    if (db.books.some((b) => b.isbn === isbn)) {
      throw httpError(409, 'รหัส ISBN นี้มีอยู่ในระบบแล้ว');
    }

    const book = {
      book_id: nextId(db.books, 'book_id'),
      isbn,
      title,
      author,
      category_id: categoryId,
      status: 'available',
      cover_color: coverColor,
      created_at: todayIso()
    };
    db.books.push(book);
    saveDb(db);

    return {
      message: 'เพิ่มรายการหนังสือสำเร็จ',
      book: { ...book, category_name: cat.category_name }
    };
  }

  if (method === 'GET' && pathname === '/api/admin/borrowed') {
    getAuthUser(db, token, 'admin');
    const catMap = Object.fromEntries(db.categories.map((c) => [c.category_id, c.category_name]));
    const bookMap = Object.fromEntries(db.books.map((b) => [b.book_id, b]));
    const userMap = Object.fromEntries(db.users.map((u) => [u.user_id, u]));

    const records = db.borrow_records
      .filter((r) => r.status === 'borrowed')
      .map((r) => {
        const b = bookMap[r.book_id];
        const u = userMap[r.user_id];
        return {
          ...r,
          isbn: b?.isbn || '',
          title: b?.title || '',
          author: b?.author || '',
          cover_color: b?.cover_color || '#2563EB',
          category_name: catMap[b?.category_id] || '',
          username: u?.username || '',
          full_name: u?.full_name || '',
          phone: u?.phone || '',
          email: u?.email || ''
        };
      })
      .sort((a, b) => a.borrow_date.localeCompare(b.borrow_date) || a.record_id - b.record_id);
    return { records };
  }

  throw httpError(404, 'ไม่พบ API Endpoint ที่ร้องขอ');
}
