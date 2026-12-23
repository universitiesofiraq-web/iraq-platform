-- محادثات المساعد: الجدولان ai_conversations وai_messages موجودان منذ 0008، ونضيف التثبيت والتقييم والمصادر.
ALTER TABLE ai_conversations ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_messages ADD COLUMN rating INTEGER;
ALTER TABLE ai_messages ADD COLUMN meta TEXT;
