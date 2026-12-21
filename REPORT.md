# รายงานการพัฒนาระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่ (Mobile Library)

---

## 2.1 การสร้างฐานข้อมูลสำหรับการเขียนโปรแกรมบนอุปกรณ์เคลื่อนที่

### 2.1.1 การศึกษาความต้องการของระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่

ระบบการยืม-คืนหนังสือบนอุปกรณ์เคลื่อนที่ถูกออกแบบมาเพื่อรองรับผู้ใช้งาน 2 กลุ่มหลัก ได้แก่ **สมาชิก (Member)** และ **ผู้ดูแลระบบ (Admin)** โดยมีรายละเอียดความต้องการดังนี้

1. **ความต้องการด้านผู้ใช้งานทั่วไป / สมาชิก (Member Requirements)**
   - สามารถสมัครสมาชิกใหม่ได้โดยกรอกข้อมูลส่วนตัว (ชื่อผู้ใช้, รหัสผ่าน, ชื่อ-นามสกุล, อีเมล, เบอร์โทรศัพท์) พร้อมระบบตรวจสอบความครบถ้วนและความซ้ำซ้อนของข้อมูล
   - สามารถเข้าสู่ระบบสมาชิกเพื่อใช้งานฟังก์ชันยืม-คืนและดูประวัติได้
   - สามารถค้นหา กรองตามหมวดหมู่/สถานะ และดูรายการหนังสือทั้งหมดในฐานข้อมูลได้
   - สามารถตรวจสอบสถานะของหนังสือแต่ละเล่มได้ชัดเจน (`ว่าง (สามารถยืมได้)` หรือ `ถูกยืมแล้ว`)
   - สามารถทำรายการยืมหนังสือที่สถานะว่างและกำหนดระยะเวลาการยืม (1–30 วัน) โดยระบบจะป้องกันการยืมหนังสือที่ถูกยืมไปแล้ว
   - สามารถดูรายการหนังสือที่ตนเองกำลังยืมอยู่และทำรายการคืนหนังสือได้
   - สามารถดูประวัติการยืม-คืนหนังสือทั้งหมดของตนเองย้อนหลังได้

2. **ความต้องการด้านผู้ดูแลระบบ (Admin Requirements)**
   - มีหน้าจอเข้าสู่ระบบเฉพาะสำหรับผู้ดูแลระบบ โดยตรวจสอบสิทธิ์ `role = 'admin'`
   - สามารถดูข้อมูลสมาชิกทั้งหมดในระบบพร้อมสถิติจำนวนหนังสือที่กำลังยืมและจำนวนครั้งที่ยืมสะสม
   - สามารถเพิ่มรายการหนังสือใหม่เข้าสู่ฐานข้อมูลได้ (ISBN, ชื่อหนังสือ, ผู้แต่ง, หมวดหมู่, สีปก)
   - สามารถดูรายการหนังสือที่กำลังถูกยืมอยู่ในปัจจุบัน พร้อมชื่อผู้ยืม เบอร์ติดต่อ วันที่ยืม และกำหนดส่งคืน

3. **ความต้องการด้านประสิทธิภาพและความถูกต้องของข้อมูล (Non-Functional Requirements)**
   - รองรับการแสดงผลบนหน้าจออุปกรณ์เคลื่อนที่ (Mobile Viewport 390×844) และติดตั้งแบบ Progressive Web App (PWA) ได้
   - ใช้ฐานข้อมูลเชิงสัมพันธ์ SQLite ที่เปิดใช้งาน Foreign Key Constraints (`PRAGMA foreign_keys = ON`) และ Transaction (`BEGIN IMMEDIATE`) เพื่อป้องกันการยืมหนังสือซ้ำซ้อน
   - จัดเก็บรหัสผ่านด้วยการเข้ารหัส `scrypt` แบบสุ่ม Salt และตรวจสอบสิทธิ์ด้วย Token ที่ลงนามแบบ HMAC-SHA256

---

### 2.1.2 การออกแบบ ER-Diagram พร้อมกำหนด Primary Key (PK) และ Foreign Key (FK)

ฐานข้อมูลประกอบด้วย **4 ตารางหลัก** ได้แก่ `categories`, `users`, `books`, และ `borrow_records`

```mermaid
erDiagram
    categories ||--o{ books : "has"
    users ||--o{ borrow_records : "borrows"
    books ||--o{ borrow_records : "is_borrowed_in"

    categories {
        INTEGER category_id PK "รหัสหมวดหมู่ (AUTO)"
        TEXT category_name UK "ชื่อหมวดหมู่หนังสือ"
    }

    users {
        INTEGER user_id PK "รหัสผู้ใช้งาน (AUTO)"
        TEXT username UK "ชื่อผู้ใช้"
        TEXT password_hash "รหัสผ่านแบบแฮช"
        TEXT full_name "ชื่อ-นามสกุล"
        TEXT email UK "อีเมล"
        TEXT phone "เบอร์โทรศัพท์"
        TEXT role "บทบาท (member / admin)"
        TEXT created_at "วันที่สมัคร"
    }

    books {
        INTEGER book_id PK "รหัสหนังสือ (AUTO)"
        TEXT isbn UK "รหัส ISBN"
        TEXT title "ชื่อหนังสือ"
        TEXT author "ชื่อผู้แต่ง"
        INTEGER category_id FK "อ้างอิง categories.category_id"
        TEXT status "สถานะ (available / borrowed)"
        TEXT cover_color "สีปกหนังสือ"
        TEXT created_at "วันที่เพิ่มหนังสือ"
    }

    borrow_records {
        INTEGER record_id PK "รหัสรายการยืม-คืน (AUTO)"
        INTEGER user_id FK "อ้างอิง users.user_id"
        INTEGER book_id FK "อ้างอิง books.book_id"
        TEXT borrow_date "วันที่ยืม"
        TEXT due_date "กำหนดคืน"
        TEXT return_date "วันที่คืนจริง (NULL ถ้ายังไม่คืน)"
        TEXT status "สถานะ (borrowed / returned)"
    }
```

---

### 2.1.3 การสร้างฐานข้อมูลสำหรับอุปกรณ์เคลื่อนที่ (4 ตาราง)

สร้างฐานข้อมูล SQLite ที่ไฟล์ `db/library.db` จากสคริปต์ [db/schema.sql](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/db/schema.sql) และ [db/init_db.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/db/init_db.mjs) จำนวน 4 ตาราง (เกินเกณฑ์ขั้นต่ำ 3 ตาราง):

1. `categories` — เก็บหมวดหมู่หนังสือ (PK: `category_id`)
2. `users` — เก็บข้อมูลสมาชิกและผู้ดูแลระบบ (PK: `user_id`)
3. `books` — เก็บข้อมูลหนังสือและสถานะ (PK: `book_id`, FK: `category_id`)
4. `borrow_records` — เก็บประวัติและรายการยืม-คืนหนังสือ (PK: `record_id`, FK: `user_id`, `book_id`)

---

### 2.1.4 การเตรียมข้อมูลตัวอย่างสำหรับทดสอบ (>= 3 รายการต่อตาราง)

สคริปต์ [src/database.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/database.mjs) ได้บันทึกข้อมูลตัวอย่างเริ่มต้นลงในทุกตารางดังนี้:

| ตารางข้อมูล | จำนวนรายการเริ่มต้น | รายละเอียดตัวอย่าง |
| :--- | :---: | :--- |
| `categories` | **4 รายการ** | เทคโนโลยีและคอมพิวเตอร์, วิทยาศาสตร์และคณิตศาสตร์, วรรณกรรมและนิยาย, บริหารธุรกิจและการเงิน |
| `users` | **4 รายการ** | `admin` (ผู้ดูแลระบบ 1 คน) และสมาชิก 3 คน ได้แก่ `somchai`, `suda`, `ananda` |
| `books` | **5 รายการ** | หนังสือ 5 เล่ม แบ่งเป็นสถานะ `available` 3 เล่ม และ `borrowed` 2 เล่ม |
| `borrow_records` | **4 รายการ** | รายการที่คืนแล้ว (`returned`) 2 รายการ และรายการที่กำลังยืมอยู่ (`borrowed`) 2 รายการ |

**บัญชีทดสอบเริ่มต้น:**
- สมาชิก: `somchai` / `123456`, `suda` / `123456`, `ananda` / `123456`
- ผู้ดูแลระบบ: `admin` / `admin1234`

---

## 2.2 การเขียนโปรแกรมสำหรับอุปกรณ์เคลื่อนที่โดยใช้ภาษาและ Framework ที่เหมาะสม

- **2.2.1 เครื่องมือและ Framework**: พัฒนาในรูปแบบ **Mobile-First Progressive Web Application (PWA)** ด้วย **HTML5, CSS3, ES Modules JavaScript** (รองรับการติดตั้งและใช้งานแบบเต็มหน้าจอบนอุปกรณ์เคลื่อนที่) ร่วมกับ **Node.js v24** (`node:http`, `node:crypto`, `node:sqlite`)
- **2.2.2 การเชื่อมต่อฐานข้อมูล**: เชื่อมต่อฐานข้อมูล `db/library.db` ผ่านโมดูล [src/database.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/database.mjs) และให้บริการ REST API ใน [src/app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs)

### ตารางสรุปหน้าจอและฟังก์ชันที่พัฒนา (2.2.3 – 2.2.14)

| ข้อ | หน้าจอ / ฟังก์ชัน | ส่วนการทำงานในโปรแกรม | ไฟล์ที่เกี่ยวข้อง |
| :---: | :--- | :--- | :--- |
| 2.2.3 | หน้าจอหลัก (Home Page) | สรุปจำนวนหนังสือ/สมาชิก เมนูด่วน และหนังสือแนะนำล่าสุด (`#view-home`) | [index.html](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/index.html), [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js) |
| 2.2.4 | การสมัครสมาชิก | ฟอร์มสมัครสมาชิกพร้อมตรวจสอบข้อมูล (`#view-register`, `POST /api/auth/register`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.5 | การเข้าสู่ระบบสมาชิก | ฟอร์มเข้าสู่ระบบสมาชิก (`#view-member-login`, `POST /api/auth/login`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.6 | แสดงรายการหนังสือทั้งหมด | รายการหนังสือจาก SQLite พร้อมค้นหาและกรอง (`#view-books`, `GET /api/books`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.7 | แสดงสถานะของหนังสือ | ป้ายสถานะ `ว่าง (สามารถยืมได้)` และ `ถูกยืมแล้ว` พร้อมกำหนดคืน | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [styles.css](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/styles.css) |
| 2.2.8 | หน้าจอการยืมหนังสือ | เลือกหนังสือ กำหนดวันยืม ตรวจสถานะว่างก่อนบันทึก (`#view-borrow`, `POST /api/books/:id/borrow`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.9 | หน้าจอการคืนหนังสือ | แสดงหนังสือที่กำลังยืมและปุ่มยืนยันคืน (`#view-return`, `POST /api/books/:id/return`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.10 | หน้าจอประวัติการยืม-คืน | แสดงประวัติการยืม วันที่คืน และสถานะ (`#view-history`, `GET /api/borrow/history`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.11 | การเข้าสู่ระบบผู้ดูแลระบบ | ฟอร์มเข้าสู่ระบบ Admin พร้อมตรวจสิทธิ์ (`#view-admin-login`, `expected_role='admin'`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.12 | แสดงข้อมูลสมาชิก (Admin) | แสดงรายชื่อสมาชิก เบอร์โทร และจำนวนหนังสือที่ยืม (`#view-admin-members`, `GET /api/admin/members`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.13 | การเพิ่มรายการหนังสือ (Admin) | ฟอร์มเพิ่ม ISBN ชื่อหนังสือ ผู้แต่ง หมวดหมู่ (`#view-admin-add-book`, `POST /api/admin/books`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |
| 2.2.14 | แสดงรายการหนังสือที่ถูกยืม (Admin) | แสดงรายการหนังสือที่ถูกยืมพร้อมชื่อผู้ยืมและกำหนดคืน (`#view-admin-borrowed`, `GET /api/admin/borrowed`) | [app.js](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/app.js), [app.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/src/app.mjs) |

---

## 2.3 การตรวจสอบข้อผิดพลาดของโปรแกรม

### 2.3.1 การรันทดสอบแอปพลิเคชัน
- รันระบบทดสอบอัตโนมัติผ่านคำสั่ง `npm test` ([tests/run_tests.mjs](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/tests/run_tests.mjs))
- รันเซิร์ฟเวอร์จริงที่ `http://127.0.0.1:3000` และเปิดทดสอบบนเบราว์เซอร์ที่ขนาดหน้าจอมือถือ (`390×844`) ครบทั้ง 9 ขั้นตอนการใช้งาน

### 2.3.2 ผลการทดสอบฟังก์ชันทั้งหมด

| รหัส | กรณีทดสอบ (Test Case) | ผลลัพธ์ที่คาดหวัง | ผลลัพธ์จริง |
| :---: | :--- | :--- | :---: |
| TC-01 | ตรวจสอบข้อมูลตัวอย่างใน SQLite 4 ตาราง | มีข้อมูล >= 3 รายการต่อตาราง | ผ่าน (4, 4, 5, 4) |
| TC-02 | แสดงรายการหนังสือทั้งหมดและสถานะ | แสดงทั้ง `ว่าง (สามารถยืมได้)` และ `ถูกยืมแล้ว` | ผ่าน |
| TC-03 | สมัครสมาชิกโดยกรอกข้อมูลไม่ครบถ้วน | แจ้งเตือนข้อผิดพลาด (HTTP 400) และไม่บันทึกข้อมูล | ผ่าน |
| TC-04 | สมัครสมาชิกใหม่ด้วยข้อมูลครบถ้วน | บันทึกลงตาราง `users` และเข้าสู่ระบบอัตโนมัติ | ผ่าน |
| TC-05 | เข้าสู่ระบบสมาชิก และป้องกันสมาชิกเข้าสู่ระบบ Admin | สมาชิกเข้าได้ / เข้าระบบ Admin ถูกปฏิเสธ (HTTP 403) | ผ่าน |
| TC-06 | ยืมหนังสือที่สถานะว่าง | บันทึกใน `borrow_records` และเปลี่ยนสถานะเป็น `borrowed` | ผ่าน |
| TC-07 | ยืมหนังสือกรณีหนังสือถูกยืมไปแล้ว | ปฏิเสธการยืม (HTTP 409) พร้อมข้อความแจ้งเตือน | ผ่าน |
| TC-08 | คืนหนังสือโดยผู้ยืมตัวจริง vs สมาชิกอื่น | สมาชิกอื่นคืนไม่ได้ (HTTP 403) / ผู้ยืมจริงคืนสำเร็จ | ผ่าน |
| TC-09 | แสดงประวัติการยืม-คืนหนังสือของสมาชิก | แสดงวันที่ยืม กำหนดคืน วันที่คืน และสถานะ `คืนแล้ว` | ผ่าน |
| TC-10 | ผู้ดูแลระบบดูสมาชิก เพิ่มหนังสือ และดูหนังสือที่ถูกยืม | ทำงานครบทั้ง 3 หน้าจอและเพิ่มหนังสือใหม่ลงฐานข้อมูลได้ | ผ่าน |

### 2.3.3 บันทึกข้อผิดพลาดที่ตรวจพบ (Error Log)

| ลำดับ | ประเภทข้อผิดพลาด | อาการ / ข้อผิดพลาดที่พบจากการทดสอบ | สาเหตุของข้อผิดพลาด |
| :---: | :--- | :--- | :--- |
| 1 | **Compile-time / Syntax Error** | *ไม่พบ* ในการรันทดสอบรอบสุดท้าย | ตรวจสอบโครงสร้าง ES Modules และ JSON/HTML/SQL แล้วถูกต้องครบถ้วน |
| 2 | **Runtime Error** | *ไม่พบ* Console Error หรือ Unhandled Exception ในเบราว์เซอร์และเซิร์ฟเวอร์ | มีการดักจับข้อผิดพลาด (`try/catch`) ทั้งฝั่ง Backend (`src/app.mjs`) และ Frontend (`public/app.js`) |
| 3 | **Logic Error (UI Layout)** | บนหน้าจอมือถือขนาด `390×844` แถบเมนูด้านล่าง (`.bottom-nav`) ถูกดันหลุดออกไปนอกขอบจอด้านล่างเมื่อเปิดหน้าแรกครั้งแรก | `.device-shell` บนหน้าจอความกว้าง `< 500px` กำหนดเพียง `min-height: 100vh` โดยไม่ได้จำกัดความสูง `max-height: 100dvh; overflow: hidden` และใช้ `position: absolute` กับ `.bottom-nav` |
| 4 | **Logic Error (UI Layout)** | ป้ายสถานะ `"กำลังยืม"` ในหน้าประวัติการยืม-คืนตัดคำขึ้น 2 บรรทัดเมื่อวางข้างชื่อหนังสือที่ยาว | คลาส `.badge` ใน `public/styles.css` ไม่ได้กำหนด `white-space: nowrap` และ `flex-shrink: 0` ทำให้ถูกบีบความกว้างใน Flex Container |

---

## 2.4 การแก้ไขข้อผิดพลาดของโปรแกรม

### 2.4.1 แนวทางการแก้ไขและผลกระทบต่อระบบ
1. **การแก้ไขแถบเมนูด้านล่างหลุดขอบจอ**: เปลี่ยน `.device-shell` ให้ใช้ `height: 100dvh; max-height: 100dvh; overflow: hidden;` และเปลี่ยน `.bottom-nav` จาก `position: absolute` เป็น Flex Item ปกติ (`flex-shrink: 0; height: 64px;`) เพื่อให้พื้นที่เนื้อหา `.app-content` (`flex: 1; overflow-y: auto;`) เลื่อนได้อิสระโดยไม่บังหรือดันแถบเมนูด้านล่าง ผลกระทบ: ไม่กระทบต่อ Logic หรือฐานข้อมูล และช่วยให้ใช้งานบนมือถือทุกขนาดหน้าจอได้สะดวกขึ้น
2. **การแก้ไขป้ายสถานะตัดบรรทัด**: เพิ่ม `white-space: nowrap; flex-shrink: 0;` ใน `.badge` เพื่อรักษาความกว้างของป้ายสถานะทุกหน้าจอโดยไม่ตัดบรรทัด

### 2.4.2 คำสั่งที่แก้ไขในไฟล์ [public/styles.css](file:///C:/Users/user/.gemini/antigravity/scratch/library-mobile-app/public/styles.css)
- ปรับ `.device-shell` เพิ่ม `height: 100dvh; max-height: 100dvh; overflow: hidden;`
- ปรับ `.bottom-nav` เป็น `flex-shrink: 0; height: 64px;` (นำ `position: absolute` ออก)
- ปรับ `.badge` เพิ่ม `white-space: nowrap; flex-shrink: 0;`

### 2.4.3 ผลการทดสอบซ้ำหลังการแก้ไข
- **ทดสอบอัตโนมัติ (`npm test`)**: ผ่านครบ **10/10 กรณีทดสอบ**
- **ทดสอบซ้ำบนเบราว์เซอร์ที่ขนาด `390×844`**:
  - แถบเมนูด้านล่างแสดงผลชิดขอบล่างของหน้าจอทันทีตั้งแต่โหลดหน้าแรก (`y: 780..844px`) ไม่หลุดนอกจอ
  - ป้ายสถานะ `"กำลังยืม"` ในหน้าประวัติของสมาชิก `somchai` แสดงผลใน 1 บรรทัดอย่างเรียบร้อย (`width: 60.95px, height: 23px`)
  - ไม่พบ Console Error หรือ Page Error ตลอดการทดสอบซ้ำ
