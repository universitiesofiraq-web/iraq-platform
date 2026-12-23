-- طلب زيادة حد أسئلة المساعد: يرسله الطالب حين تنفد أسئلته اليوم، ومشرف المنصة وحده يقبله أو يرفضه.
-- الطلب لا يغيّر أي حد بنفسه. طلب واحد لكل طالب في اليوم. إعادة التطبيق آمنة.
CREATE TABLE IF NOT EXISTS ai_limit_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  day_key TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  granted INTEGER,
  granted_open INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  handled_at INTEGER,
  handled_by INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_limit_req_day ON ai_limit_requests(user_id, day_key);
CREATE INDEX IF NOT EXISTS idx_ai_limit_req_status ON ai_limit_requests(status, created_at);
