-- اسم المستخدم الظاهر (@الاسم): فريد لكل حساب، وليس اسم الدخول.
-- released_at فارغ = الاسم الحالي؛ وإلا فهو اسم سابق محجوز لصاحبه مدة ثم يتاح لغيره.
CREATE TABLE IF NOT EXISTS usernames (
  name TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  released_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_usernames_current ON usernames(user_id) WHERE released_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_usernames_user ON usernames(user_id);
-- وقت الاستعمال والدراسة لكل يوم (ثوانٍ)، يراه صاحب الحساب في ملفه.
CREATE TABLE IF NOT EXISTS user_activity (
  user_id INTEGER NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  site_s INTEGER NOT NULL DEFAULT 0,
  study_s INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
