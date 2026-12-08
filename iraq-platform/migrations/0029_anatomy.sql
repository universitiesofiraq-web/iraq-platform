-- تقدّم الطالب في «مختبر التشريح» (كلية الطب فقط). صف لكل حساب، والمراجعة revision تمنع الكتابة فوق جهاز آخر.
CREATE TABLE IF NOT EXISTS anatomy_progress (
  user_id INTEGER PRIMARY KEY,
  snapshot TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT 0
);
