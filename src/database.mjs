import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DEFAULT_DB_PATH = path.join(ROOT_DIR, 'db', 'library.db');
export const SCHEMA_PATH = path.join(ROOT_DIR, 'db', 'schema.sql');

/**
 * Hash a plaintext password with a random salt using scrypt.
 * @param {string} password
 * @returns {string}
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a plaintext password against a stored salt:hash string.
 * @param {string} password
 * @param {string} stored
 * @returns {boolean}
 */
export function verifyPassword(password, stored) {
  const parts = String(stored).split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  const hashBuf = crypto.scryptSync(password, salt, 64);
  const origBuf = Buffer.from(originalHash, 'hex');
  if (hashBuf.length !== origBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, origBuf);
}

/**
 * Open a SQLite connection with foreign keys enabled and schema applied.
 * @param {string} [dbPath]
 * @returns {DatabaseSync}
 */
export function openDatabase(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  return db;
}

/**
 * Seed sample records into all 4 tables if empty (or reset when force=true).
 * @param {DatabaseSync} db
 * @param {{ force?: boolean }} [options]
 */
export function seedDatabase(db, { force = false } = {}) {
  if (force) {
    db.exec(`
      DELETE FROM borrow_records;
      DELETE FROM books;
      DELETE FROM users;
      DELETE FROM categories;
      DELETE FROM sqlite_sequence;
    `);
  }

  const catCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
  if (catCount > 0) {
    return;
  }

  const now = new Date().toISOString().slice(0, 10);

  db.exec('BEGIN;');
  try {
    const insertCategory = db.prepare('INSERT INTO categories (category_name) VALUES (?)');
    const categories = [
      'เทคโนโลยีและคอมพิวเตอร์',
      'วิทยาศาสตร์และคณิตศาสตร์',
      'วรรณกรรมและนิยาย',
      'บริหารธุรกิจและการเงิน'
    ];
    for (const name of categories) {
      insertCategory.run(name);
    }

    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, phone, role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleUsers = [
      ['admin', hashPassword('admin1234'), 'ผู้ดูแลระบบ สมศักดิ์ ใจดี', 'admin@library.ac.th', '081-100-0001', 'admin', '2026-11-01'],
      ['somchai', hashPassword('123456'), 'สมชาย รักการอ่าน', 'somchai@mail.com', '081-234-5678', 'member', '2026-11-10'],
      ['suda', hashPassword('123456'), 'สุดา มานะกิจ', 'suda@mail.com', '082-345-6789', 'member', '2026-11-15'],
      ['ananda', hashPassword('123456'), 'อนันต์ พัฒนชัย', 'ananda@mail.com', '083-456-7890', 'member', '2026-11-20']
    ];
    for (const u of sampleUsers) {
      insertUser.run(...u);
    }

    const insertBook = db.prepare(`
      INSERT INTO books (isbn, title, author, category_id, status, cover_color, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleBooks = [
      ['978-616-0100-01-1', 'การพัฒนาแอปพลิเคชันบนอุปกรณ์เคลื่อนที่', 'อ.ดร.วิชัย วัฒนา', 1, 'available', '#2563EB', '2026-11-02'],
      ['978-616-0100-02-8', 'การออกแบบฐานข้อมูลเชิงสัมพันธ์และ SQL', 'ผศ.นภา ศรีสุข', 1, 'borrowed', '#0EA5E9', '2026-11-03'],
      ['978-616-0100-03-5', 'ฟิสิกส์ยุคใหม่สำหรับนักศึกษา', 'รศ.ดร.ปกรณ์ วิทยา', 2, 'available', '#10B981', '2026-11-05'],
      ['978-616-0100-04-2', 'หลักการบริหารจัดการยุคดิจิทัล', 'ดร.อรุณี เก่งกล้า', 4, 'borrowed', '#F59E0B', '2026-11-06'],
      ['978-616-0100-05-9', 'ความสุขของกะทิ', 'งามพรรณ เวชชาชีวะ', 3, 'available', '#EC4899', '2026-11-08']
    ];
    for (const b of sampleBooks) {
      insertBook.run(...b);
    }

    const insertRecord = db.prepare(`
      INSERT INTO borrow_records (user_id, book_id, borrow_date, due_date, return_date, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const sampleRecords = [
      [2, 1, '2026-11-20', '2026-11-27', '2026-11-25', 'returned'],
      [4, 5, '2026-11-28', '2026-12-05', '2026-12-03', 'returned'],
      [2, 2, '2026-12-12', '2026-12-19', null, 'borrowed'],
      [3, 4, '2026-12-14', '2026-12-21', null, 'borrowed']
    ];
    for (const r of sampleRecords) {
      insertRecord.run(...r);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return now;
}
