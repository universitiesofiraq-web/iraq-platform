-- الإبلاغ عن مشكلة (جدول reports القديم لبلاغات الملفات)، ونشاط الطالب، وسجل لوحة الإدارة. إضافات فقط.
-- مكان الطالب يُحفظ من ملفه في الخادم، فيرى الممثل بلاغات «المحتوى» لنطاقه فقط.
CREATE TABLE IF NOT EXISTS problem_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  name TEXT,
  contact TEXT,
  category TEXT NOT NULL,
  body TEXT NOT NULL,
  page TEXT,
  ua TEXT,
  ip_hash TEXT,
  university_id INTEGER,
  college_id INTEGER,
  department_id INTEGER,
  stage_id INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  handled_at INTEGER,
  handled_by INTEGER,
  staff_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_problem_reports_status ON problem_reports(status, id);
CREATE INDEX IF NOT EXISTS idx_problem_reports_user ON problem_reports(user_id, id);
CREATE INDEX IF NOT EXISTS idx_problem_reports_ip ON problem_reports(ip_hash, created_at) WHERE ip_hash IS NOT NULL;

-- ثوانٍ في اليوم على الموقع وفي القارئ، وآخر نبضة. لا يُسجَّل أي صفحة أو محتوى.
CREATE TABLE IF NOT EXISTS user_activity (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  site_s INTEGER NOT NULL DEFAULT 0,
  study_s INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor_id INTEGER NOT NULL,
  target_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON admin_audit(target_id, id);
