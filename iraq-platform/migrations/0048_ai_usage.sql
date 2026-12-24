-- استهلاك نماذج المساعد يومياً لكل مزوّد ونموذج: الطلبات والأخطاء والزمن والكلمات التقديرية و«neurons» لـ Workers AI.
-- للحدود اليومية (لا تجاوز للحصص المجانية) ولمراقبة كل «عقدة». أعداد فقط: لا طالب ولا سؤال. إعادة التطبيق آمنة.
CREATE TABLE IF NOT EXISTS ai_usage (
  day TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  ms_total INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (day, provider, model)
);
