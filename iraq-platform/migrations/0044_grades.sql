-- درجاتي الجامعية. الكشف يخص مرحلة واحدة، ويرفعه ممثل قسم أو كلية أو جامعة (لا ممثل المرحلة ولا الرافع).
-- الرقم الجامعي لا يُخزَّن أبداً: نحفظ بصمته فقط (HMAC-SHA256 بمفتاح GRADES_SECRET، ومعها معرّف الكلية).
-- user_id يُملأ بعد تأكيد عضوية الطالب وكتابته رقمه. status: linked يرى درجاته، pending ينتظر موافقة الإدارة.
CREATE TABLE IF NOT EXISTS grade_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  college_id INTEGER NOT NULL,
  id_hash TEXT NOT NULL,
  user_id INTEGER,
  status TEXT,
  link_stage_id INTEGER,
  linked_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (college_id, id_hash)
);
CREATE UNIQUE INDEX IF NOT EXISTS grade_people_user ON grade_people (user_id, college_id) WHERE user_id IS NOT NULL;
-- كشف درجات: published_at فارغ = مسودة لا يراها طالب. show_top مطفأ أصلاً.
CREATE TABLE IF NOT EXISTS grade_sheets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL,
  term INTEGER NOT NULL,
  title TEXT NOT NULL,
  student_count INTEGER NOT NULL DEFAULT 0,
  row_count INTEGER NOT NULL DEFAULT 0,
  show_top INTEGER NOT NULL DEFAULT 0,
  published_at INTEGER,
  notified_at INTEGER,
  created_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS grade_sheets_stage ON grade_sheets (stage_id, created_at);
CREATE TABLE IF NOT EXISTS grade_entries (
  sheet_id INTEGER NOT NULL,
  person_id INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  course TEXT NOT NULL,
  grade TEXT NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (sheet_id, person_id, course)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS grade_entries_person ON grade_entries (person_id);
-- محاولات كتابة الرقم. result: try (لم تنجح)، ok، conflict (الرقم مربوط بحساب آخر؛ يبقى حتى تعالجه الإدارة)
CREATE TABLE IF NOT EXISTS grade_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  at INTEGER NOT NULL,
  result TEXT NOT NULL,
  person_id INTEGER,
  stage_id INTEGER
);
CREATE INDEX IF NOT EXISTS grade_attempts_user ON grade_attempts (user_id, at);
CREATE INDEX IF NOT EXISTS grade_attempts_conflict ON grade_attempts (stage_id) WHERE result = 'conflict';
