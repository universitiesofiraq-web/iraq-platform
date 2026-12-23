-- فهرس المساعد الذكي: يبني فوق ai_dept_files وai_dept_chunks (نص محاضرات الأقسام) ولا يكررهما كمصدر.
-- كل صف مربوط بمادة (s<رقم>)، والمادة تنتمي إلى مرحلة واحدة، فيبحث الخادم في مواد مرحلة الطالب وحدها.
-- الملفات الخاصة لا تدخل هنا أبداً.
CREATE TABLE IF NOT EXISTS ai_index_files (
  file_id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  number INTEGER,
  title TEXT NOT NULL DEFAULT '',
  utype TEXT NOT NULL DEFAULT 'lecture',
  sig TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  pages INTEGER NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 0,
  next_try_at INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  indexed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ai_index_files_course ON ai_index_files(course_id, number);
-- كلمات البحث (نص مطبَّع)، والنص الأصلي يبقى في ai_dept_chunks
CREATE VIRTUAL TABLE IF NOT EXISTS ai_index_fts USING fts5(
  body, title, chunk_id UNINDEXED, file_id UNINDEXED, course_id UNINDEXED,
  tokenize = "unicode61 remove_diacritics 2"
);
-- بصمة المعنى: 1024 بت لكل مقطع (bge-m3)
CREATE TABLE IF NOT EXISTS ai_index_vec (
  rid INTEGER PRIMARY KEY,
  file_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  bits TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_index_vec_course ON ai_index_vec(course_id);
CREATE INDEX IF NOT EXISTS idx_ai_index_vec_file ON ai_index_vec(file_id);
-- آخر مطابقة لكل مرحلة (تمنع تكرارها مع كل سؤال)، ونموذج متعطل يُتخطى حتى وقته
CREATE TABLE IF NOT EXISTS ai_index_sync (k TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ai_cooldown (k TEXT PRIMARY KEY, until INTEGER NOT NULL, why TEXT);
