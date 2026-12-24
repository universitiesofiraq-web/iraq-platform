-- حد أسئلة المساعد اليومي لطالب بعينه، يضبطه مشرف المنصة. من ليس هنا يبقى على الحد العام (DAILY_QUOTA_UNITS).
-- open = 1: بلا حد شخصي، وتبقى حدود المزوّدين اليومية للموقع كله كما هي. إعادة التطبيق آمنة.
CREATE TABLE IF NOT EXISTS ai_limits (
  user_id INTEGER PRIMARY KEY,
  daily INTEGER,
  open INTEGER NOT NULL DEFAULT 0,
  set_by INTEGER,
  updated_at INTEGER NOT NULL DEFAULT 0
);
