-- الدخول باسم مستخدم أو بريد مع كلمة مرور، بجانب Google. تُحفظ تجزئة PBKDF2 فقط.
-- البريد المكتوب هنا غير مُتحقَّق منه: يبقى في login ولا يُكتب أبداً في users.email (تُمنح به صلاحيات المشرف والممثل).
CREATE TABLE IF NOT EXISTS password_credentials (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  login TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  must_change INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
-- عدّاد المحاولات: المفتاح تجزئة (الحساب أو عنوان الشبكة)، ويُحذف بعد انتهاء مدته.
CREATE TABLE IF NOT EXISTS pw_attempts (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pw_attempts_reset ON pw_attempts(reset_at);
