# ระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่ (Mobile Library)

เว็บแอปพลิเคชันระบบยืม-คืนหนังสือห้องสมุดบนอุปกรณ์เคลื่อนที่ รองรับการใช้งานทั้งแบบ **Node.js + SQLite** และ **GitHub Pages (Static Web App + LocalStorage)** พร้อมรายงานฉบับสมบูรณ์ใน [REPORT.md](REPORT.md)

## ลิงก์ใช้งานออนไลน์ (GitHub Pages)
- **หน้าเว็บแอปพลิเคชัน:** https://zgame48.github.io/library/
- **รายงานฉบับสมบูรณ์ (หัวข้อ 2.1–2.4):** [REPORT.md](REPORT.md)

## บัญชีทดสอบเริ่มต้น
- **สมาชิก (Member):** `somchai` / `123456`, `suda` / `123456`, `ananda` / `123456`
- **ผู้ดูแลระบบ (Admin):** `admin` / `admin1234`

## การรันบนเครื่อง (Node.js + SQLite)
```bash
npm run init-db
npm test
npm start
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000`
