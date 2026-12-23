-- الجدول الأسبوعي لكل مرحلة. إضافة فقط: لا تعديل لبيانات موجودة.
-- محاضرة أسبوعية متكررة (weekday) أو لمرة واحدة (date). لا تظهر للطلاب إلا بعد النشر (status = 'published').
CREATE TABLE IF NOT EXISTS timetable_lectures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL REFERENCES stages(id),
  subject TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  lecturer TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  weekday INTEGER,
  date TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  valid_from TEXT,
  valid_to TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  source TEXT NOT NULL DEFAULT 'manual',
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_timetable_stage ON timetable_lectures(stage_id, status, date);
-- استثناء لتاريخ واحد من محاضرة: إلغاء أو نقل (موعد أو قاعة جديدة)
CREATE TABLE IF NOT EXISTS timetable_exceptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lecture_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  action TEXT NOT NULL,
  new_date TEXT,
  new_start TEXT,
  new_end TEXT,
  new_room TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (lecture_id, date)
);
-- حصة يومية لقراءة صور الجدول بالذكاء الاصطناعي (لكل مرحلة، بلا بيانات شخصية)
CREATE TABLE IF NOT EXISTS timetable_ai_use (
  stage_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (stage_id, day)
);
