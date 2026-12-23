-- 0045: بوت تلغرام: مجموعات مربوطة بمرحلة (أو مادة) وحسابات مسؤولين وملفات واردة. إضافات فقط.
CREATE TABLE IF NOT EXISTS telegram_accounts (
  tg_id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  stage_id INTEGER NOT NULL,          -- مرحلة الملفات المرسلة إلى البوت في الخاص
  linked_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_telegram_accounts_user ON telegram_accounts(user_id);
CREATE TABLE IF NOT EXISTS telegram_groups (
  chat_id INTEGER PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  stage_id INTEGER NOT NULL,
  subject_id INTEGER,                 -- فارغ: تُعرف المادة من اسم الملف
  auto_publish INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_telegram_groups_stage ON telegram_groups(stage_id);
CREATE INDEX IF NOT EXISTS idx_telegram_groups_owner ON telegram_groups(created_by);
CREATE TABLE IF NOT EXISTS telegram_codes (
  code_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('group','account')),
  stage_id INTEGER NOT NULL,
  subject_id INTEGER,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_telegram_codes_user ON telegram_codes(user_id, expires_at);
CREATE TABLE IF NOT EXISTS telegram_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL,
  file_uid TEXT NOT NULL,
  file_id TEXT NOT NULL,
  chat_id INTEGER NOT NULL,
  owner_id INTEGER NOT NULL,          -- المسؤول الذي يُنسب إليه الرفع وتُفحص صلاحيته
  direct INTEGER NOT NULL DEFAULT 0,  -- أرسله المسؤول إلى البوت بنفسه
  sender TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'lecture',
  number INTEGER,
  subject_id INTEGER,
  status TEXT NOT NULL DEFAULT 'ask' CHECK (status IN ('ask','busy','done','failed','ignored')),
  error TEXT NOT NULL DEFAULT '',
  entry_id TEXT,
  at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_telegram_files_uid ON telegram_files(stage_id, file_uid);
CREATE INDEX IF NOT EXISTS idx_telegram_files_status ON telegram_files(stage_id, status, id);
CREATE INDEX IF NOT EXISTS idx_telegram_files_at ON telegram_files(at);
