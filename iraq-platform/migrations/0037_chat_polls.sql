-- التصويت في دردشة المجموعة. السؤال والخيارات في الرسالة نفسها ([[poll]])، وهنا الأصوات فقط.
-- لا تُعرض هوية المصوّت لأحد؛ يُحفظ رقمه ليصوّت مرة واحدة ويغيّر صوته.
CREATE TABLE IF NOT EXISTS chat_poll_votes (
  msg_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  opt INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (msg_id, user_id, opt)
);
CREATE INDEX IF NOT EXISTS idx_chat_poll_votes_user ON chat_poll_votes(user_id, created_at);
CREATE TABLE IF NOT EXISTS chat_poll_closed (
  msg_id INTEGER PRIMARY KEY,
  closed_at INTEGER NOT NULL
);
