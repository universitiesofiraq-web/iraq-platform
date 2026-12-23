-- تفاصيل إضافية للامتحان: النوع والملاحظة والمادة وآخر تذكير. جدول جانبي حتى يبقى جدول exams كما هو.
CREATE TABLE IF NOT EXISTS exam_details (
  exam_id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'theory',
  note TEXT NOT NULL DEFAULT '',
  subject_id INTEGER,
  reminded_at INTEGER
);
