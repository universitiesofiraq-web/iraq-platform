-- آخر مرة غيّر فيها الطالب كليته أو مرحلته (تسجيل أول مرة لا يُحتسب). يمنع التنقل بين دردشات المراحل بتبديل المرحلة كل مرة.
CREATE TABLE IF NOT EXISTS profile_changes (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  changed_at INTEGER NOT NULL
);
