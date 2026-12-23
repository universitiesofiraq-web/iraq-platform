-- نقاط ضعف الطالب: أسئلة أخطأ فيها، وتختفي بعد إجابتين صحيحتين. لصاحبها وحده وتُحذف مع حسابه.
CREATE TABLE IF NOT EXISTS ai_mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  qkey TEXT NOT NULL,
  item TEXT NOT NULL,
  file TEXT,
  course TEXT,
  misses INTEGER NOT NULL DEFAULT 1,
  rights INTEGER NOT NULL DEFAULT 0,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, qkey)
);
CREATE INDEX IF NOT EXISTS idx_ai_mistakes_user ON ai_mistakes(user_id, resolved, misses DESC);
