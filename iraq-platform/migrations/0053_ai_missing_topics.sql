-- مواضيع ناقصة: سؤال لم يجد المساعد له محاضرة، وأرسله الطالب بنفسه إلى ممثل مرحلته. يُعرض بلا اسم، ويُحذف مع حساب صاحبه.
CREATE TABLE IF NOT EXISTS ai_missing_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  qkey TEXT NOT NULL,
  question TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (stage_id, user_id, qkey)
);
CREATE INDEX IF NOT EXISTS idx_ai_missing_stage ON ai_missing_topics(stage_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_missing_user ON ai_missing_topics(user_id, created_at DESC);
