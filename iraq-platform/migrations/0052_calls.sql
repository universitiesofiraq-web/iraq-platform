-- الاتصال الصوتي والمرئي بين شخصين (2026-12-26). الصوت والصورة ينتقلان بين الجهازين مباشرة (WebRTC)؛ هنا الإشارة فقط.
-- state: ringing ← active ← ended. offer/answer (SDP) تحوي عناوين الشبكة فتُمسح عند انتهاء المكالمة، والصفوف تُحذف بعد يوم.
CREATE TABLE IF NOT EXISTS dm_calls (
  id TEXT PRIMARY KEY,
  caller_id INTEGER NOT NULL,
  callee_id INTEGER NOT NULL,
  video INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  offer TEXT,
  answer TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dm_calls_callee ON dm_calls(callee_id, state);
CREATE INDEX IF NOT EXISTS idx_dm_calls_caller ON dm_calls(caller_id, created_at);
