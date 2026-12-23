-- المراسلة الفورية فوق دردشة المجموعات (chat_*) والرسائل الخاصة (dm_*). كل الجمل بـ IF NOT EXISTS فتُعاد بأمان.
-- scope = 'room:<group_id>' أو 'dm:<أصغر>-<أكبر>' أو 'u:<user_id>' (قائمة محادثاته). kind = room | dm.
-- msg_ver: عدّاد يزيده الخادم عند كل تغيير، فتقرؤه الأجهزة المنتظرة بدل قراءة الرسائل.
CREATE TABLE IF NOT EXISTS msg_ver (
  scope TEXT PRIMARY KEY,
  v INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS msg_typing (
  scope TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  until_at INTEGER NOT NULL,
  PRIMARY KEY (scope, user_id)
);
CREATE INDEX IF NOT EXISTS idx_msg_typing_user ON msg_typing(user_id);
-- آخر ظهور في صفحات المراسلة (يُكتب مرة كل دقيقة على الأكثر)
CREATE TABLE IF NOT EXISTS msg_presence (
  user_id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL
);
-- الوسائط: صف وصفي + بيانات base64. scope_kind فارغ = مرفوعة ولم تُرسل (تُحذف بعد ساعة)؛
-- xroom/xdm = رسالتها حُذفت وبقي الملف دليلاً لبلاغ لم يُراجَع، ولا يراه إلا المسؤول عن البلاغ.
CREATE TABLE IF NOT EXISTS msg_media (
  id TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  w INTEGER,
  h INTEGER,
  dur INTEGER,
  created_at INTEGER NOT NULL,
  scope_kind TEXT,
  scope_ref TEXT
);
CREATE INDEX IF NOT EXISTS idx_msg_media_owner ON msg_media(owner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msg_media_free ON msg_media(scope_kind, created_at);
CREATE INDEX IF NOT EXISTS idx_msg_media_size ON msg_media(size);
CREATE TABLE IF NOT EXISTS msg_media_chunks (
  media_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  owner_id INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (media_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_msg_media_chunks_owner ON msg_media_chunks(owner_id);
-- تفاعل واحد لكل مستخدم على كل رسالة
CREATE TABLE IF NOT EXISTS msg_reactions (
  scope_kind TEXT NOT NULL,
  msg_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  emoji TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (scope_kind, msg_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_msg_reactions_user ON msg_reactions(user_id, created_at);
-- «حذف من عندي»: الرسالة تبقى عند غيره
CREATE TABLE IF NOT EXISTS msg_hidden (
  user_id INTEGER NOT NULL,
  scope_kind TEXT NOT NULL,
  msg_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, scope_kind, msg_id)
);
-- آخر إشعار لكل مستلم من كل محادثة (إشعار واحد في الدقيقة على الأكثر)
CREATE TABLE IF NOT EXISTS msg_notified (
  user_id INTEGER NOT NULL,
  scope TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, scope)
);
