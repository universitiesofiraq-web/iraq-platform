-- أدوات الرسائل الخاصة ومراجعة بلاغاتها، وفهارس المزامنة.
-- وقت آخر تعديل لرسالة خاصة (جدول منفصل بدل ALTER ليبقى الملف قابلاً للإعادة)
CREATE TABLE IF NOT EXISTS dm_edits (
  message_id INTEGER PRIMARY KEY,
  a_id INTEGER NOT NULL,
  b_id INTEGER NOT NULL,
  edited_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dm_edits_pair ON dm_edits(a_id, b_id, edited_at);
-- pin: وقت تثبيت المحادثة أو 0. cleared: آخر رسالة حذفها المستخدم من عنده. quiet: كتم إشعاراتها
CREATE TABLE IF NOT EXISTS dm_prefs (
  user_id INTEGER NOT NULL,
  peer_id INTEGER NOT NULL,
  pin INTEGER NOT NULL DEFAULT 0,
  cleared INTEGER NOT NULL DEFAULT 0,
  quiet INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, peer_id)
);
-- الرسالة المثبتة داخل محادثة خاصة (واحدة لكل محادثة، يراها الطرفان)
CREATE TABLE IF NOT EXISTS dm_pins (
  a_id INTEGER NOT NULL,
  b_id INTEGER NOT NULL,
  message_id INTEGER NOT NULL,
  pinned_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (a_id, b_id)
);
-- بلاغات الرسائل الخاصة التي راجعها المشرف العام (بلاغات المجموعات في chat_report_reviews كما هي)
CREATE TABLE IF NOT EXISTS dm_report_done (
  message_id INTEGER PRIMARY KEY,
  action TEXT NOT NULL,
  by_id INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dm_sender ON dm_messages(sender_id, created_at);
CREATE INDEX IF NOT EXISTS idx_dm_gone ON dm_messages(a_id, b_id, deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dm_reports_by ON dm_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_reports_by ON chat_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_gone ON chat_messages(group_id, deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chat_messages_edit ON chat_messages(group_id, edited_at) WHERE edited_at IS NOT NULL;
