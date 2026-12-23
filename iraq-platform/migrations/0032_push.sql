-- إشعارات الهاتف (Web Push). إضافات فقط.
-- الاشتراك مربوط بجلسة الدخول: إذا خرج الطالب أو دخل حساب آخر على الجهاز نفسه يتوقف الإرسال إلى الاشتراك القديم فوراً.
CREATE TABLE IF NOT EXISTS push_subs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  session_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_ok INTEGER
);
CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subs(user_id, id);
CREATE INDEX IF NOT EXISTS idx_push_subs_session ON push_subs(session_hash);

-- تفضيلات الحساب؛ غياب الصف = كل الأنواع مفعّلة. muted_subjects = قائمة JSON بأرقام المواد المكتومة.
CREATE TABLE IF NOT EXISTS push_prefs (
  user_id INTEGER PRIMARY KEY,
  lecture INTEGER NOT NULL DEFAULT 1,
  announcement INTEGER NOT NULL DEFAULT 1,
  exam INTEGER NOT NULL DEFAULT 1,
  timetable INTEGER NOT NULL DEFAULT 1,
  message INTEGER NOT NULL DEFAULT 1,
  grade INTEGER NOT NULL DEFAULT 1,
  muted_subjects TEXT NOT NULL DEFAULT '[]',
  last_test_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

-- طابور الإرسال: كل طلب يرسل دفعة محدودة ويحرّك المؤشر cursor إلى آخر اشتراك أُخذ.
CREATE TABLE IF NOT EXISTS push_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL,
  payload TEXT NOT NULL,
  audience TEXT NOT NULL,
  subject_id INTEGER,
  created_by INTEGER,
  cursor INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_jobs_open ON push_jobs(id) WHERE done=0;
CREATE INDEX IF NOT EXISTS idx_push_jobs_hash ON push_jobs(hash, created_at);

-- ما أُشعر به لكل مادة أخيراً: لمنع التكرار وجمع عدة محاضرات في إشعار واحد.
CREATE TABLE IF NOT EXISTS push_recent (
  subject_id INTEGER NOT NULL,
  item TEXT NOT NULL,
  number INTEGER NOT NULL,
  type TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (subject_id, item)
);
