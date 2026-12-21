import { openDatabase, seedDatabase, DEFAULT_DB_PATH } from '../src/database.mjs';

const forceReset = process.argv.includes('--reset');
const db = openDatabase(DEFAULT_DB_PATH);
seedDatabase(db, { force: forceReset });

const summary = {
  categories: db.prepare('SELECT COUNT(*) AS count FROM categories').get().count,
  users: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
  books: db.prepare('SELECT COUNT(*) AS count FROM books').get().count,
  borrow_records: db.prepare('SELECT COUNT(*) AS count FROM borrow_records').get().count
};

console.log('Initialized SQLite database at:', DEFAULT_DB_PATH);
console.log('Row counts:', JSON.stringify(summary));
db.close();
