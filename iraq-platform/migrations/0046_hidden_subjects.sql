-- 0046: مواد مخفية عن الطلاب: تبقى للمسؤولين مع ملفاتها، وتعود بحذف الصف. إضافة فقط.
CREATE TABLE IF NOT EXISTS hidden_subjects (
  subject_id INTEGER PRIMARY KEY,
  hidden_by INTEGER,
  hidden_at INTEGER NOT NULL
);
