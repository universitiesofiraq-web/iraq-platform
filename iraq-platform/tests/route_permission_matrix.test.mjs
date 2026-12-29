/* مصفوفة صلاحيات مسارات /api: تثبّت السلوك الفعلي الحالي (لا تغيّره) لكل مسار وطريقة وأربعة أدوار.
   الأدوار: anon بلا جلسة، st طالب عادي، up رافع (نطاق قسم)، rep ممثل قسم، root مشرف عام (ADMIN_EMAILS)؛
   والعمود evil = المشرف العام نفسه مع Origin غريب (طلبات POST/PUT فقط).
   قراءة الرموز: 401 بلا جلسة، 403 ممنوع، 400/404/405 = اجتاز حارس الدخول ثم رُفض الجسم الفارغ {} أو المسار،
   200 مسموح. ليست هذه توصية: قرار 401 مقابل 403 للدليل الإداري بلا جلسة مفتوح للمالك (انظر الطلب).
   بيانات وهمية فقط، بلا شبكة. الملف يوزّع الطلب كما يفعل Cloudflare Pages: [[path]].js وstudy-assistant وplatform. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { onRequest as main } from "../functions/api/[[path]].js";
import { onRequest as studyRoute } from "../functions/api/study-assistant/[[route]].js";
import { onRequest as studySession } from "../functions/api/study-assistant/session.js";
import { onRequestGet as platform } from "../functions/api/platform.js";
import { makeEnv } from "./helpers/qb_env.mjs";

const ORIGIN = "https://example.test", FOREIGN = "https://evil.test";
// [method, path, anon, st, up, rep, root, evil]
const MATRIX = [
  ["GET", "/api/auth/config", 200, 200, 200, 200, 200, null],
  ["POST", "/api/auth/google", 503, 503, 503, 503, 503, 403],
  ["POST", "/api/auth/logout", 200, 200, 200, 200, 200, 403],
  ["GET", "/api/auth/me", 401, 200, 200, 200, 200, null],
  ["POST", "/api/auth/delete", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/register", 400, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/login", 400, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/password", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/password/reset", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/auth/sessions/revoke", 401, 200, 200, 200, 200, 403],
  ["POST", "/api/auth/ping", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/user/delete", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/profile/overview", 401, 200, 200, 200, 200, null],
  ["GET", "/api/profile/username", 401, 200, 200, 200, 200, null],
  ["POST", "/api/profile/username", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/auth/global-admins", 401, 403, 403, 403, 200, null],
  ["GET", "/api/sync", 401, 200, 200, 200, 200, null],
  ["PUT", "/api/sync", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/announcements", 200, 200, 200, 200, 200, null],
  ["POST", "/api/announcements", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/announcements/delete", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/auth/scopes", 401, 200, 200, 200, 200, null],
  ["POST", "/api/auth/scope", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/auth/rep-requests", 401, 200, 200, 200, 200, null],
  ["POST", "/api/auth/rep-request", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/auth/rep-request/decide", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/auth/users", 401, 403, 403, 403, 200, null],
  ["POST", "/api/auth/user", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/admin/universities", 401, 403, 403, 403, 200, null],
  ["POST", "/api/admin/universities", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/admin/universities/managers", 401, 403, 403, 403, 400, null],
  ["GET", "/api/admin/universities/overview", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/universities/analytics", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/universities/audit", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/workspace?type=department&id=1", 401, 403, 403, 200, 200, null],
  ["POST", "/api/admin/stage-representative", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/admin/stage-students?stage_id=11", 401, 403, 403, 403, 200, null],
  ["POST", "/api/admin/stage-students", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/admin/stage-announcements?stage_id=11", 401, 403, 403, 403, 200, null],
  ["POST", "/api/admin/stage-announcements", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/stage-announcements", 401, 200, 200, 200, 200, null],
  ["GET", "/api/admin/invites?type=department&id=1", 401, 403, 403, 200, 200, null],
  ["POST", "/api/admin/invites", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/invite?code=ABCDEFGH", 404, 404, 404, 404, 404, null],
  ["POST", "/api/invite", 405, 405, 405, 405, 405, 405],
  ["GET", "/api/admin/activation-requests", 401, 403, 403, 403, 200, null],
  ["POST", "/api/admin/activation-requests", 401, 405, 405, 405, 405, 405],
  ["POST", "/api/activation-request", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/activation-request", 401, 400, 400, 400, 400, null],
  ["GET", "/api/upload-options", 401, 403, 200, 200, 200, null],
  ["GET", "/api/catalog/index", 200, 200, 200, 200, 200, null],
  ["GET", "/api/catalog/universities", 200, 200, 200, 200, 200, null],
  ["GET", "/api/catalog/colleges?university_id=1", 200, 200, 200, 200, 200, null],
  ["GET", "/api/catalog/search", 200, 200, 200, 200, 200, null],
  ["GET", "/api/catalog/me", 401, 200, 200, 200, 200, null],
  ["GET", "/api/catalog/index?view=directory", 403, 403, 403, 403, 200, null],
  ["GET", "/api/catalog/index?view=join", 401, 200, 200, 200, 200, null],
  ["POST", "/api/catalog/join", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/catalog/add", 403, 403, 403, 403, 400, 403],
  ["POST", "/api/catalog/delete", 403, 403, 403, 403, 400, 403],
  ["POST", "/api/catalog/import", 403, 403, 403, 403, 200, 403],
  ["GET", "/api/catalog/fixdepts", 403, 403, 403, 403, 200, null],
  ["POST", "/api/catalog/fixdepts", 403, 403, 403, 403, 200, 403],
  ["GET", "/api/dept-stats?department_id=1", 401, 403, 403, 200, 200, null],
  ["GET", "/api/exams?department_id=1", 200, 200, 200, 200, 200, null],
  ["POST", "/api/exams", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/exams/delete", 401, 404, 404, 404, 404, 403],
  ["GET", "/api/exams/access", 200, 200, 200, 200, 200, null],
  ["POST", "/api/exams/update", 401, 404, 404, 404, 404, 403],
  ["POST", "/api/exams/remind", 401, 404, 404, 404, 404, 403],
  ["GET", "/api/timetable/access", 200, 200, 200, 200, 200, null],
  ["GET", "/api/timetable?from=2026-10-18&to=2026-10-24&stage_id=1", 401, 403, 403, 200, 200, null],
  ["GET", "/api/timetable/admin/stages", 401, 403, 403, 200, 200, null],
  ["GET", "/api/timetable/admin/list?stage_id=1", 401, 403, 403, 200, 200, null],
  ["POST", "/api/timetable/admin/save?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/timetable/admin/delete?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/timetable/admin/exception?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/timetable/admin/import?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/timetable/admin/check?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/timetable/admin/copyweek?stage_id=1", 401, 403, 403, 400, 400, 403],
  ["GET", "/api/college-logo/1", 404, 404, 404, 404, 404, null],
  ["POST", "/api/college-logo/1", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/university-logo/1", 404, 404, 404, 404, 404, null],
  ["POST", "/api/university-logo/1", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/avatar/1", 401, 404, 404, 404, 404, null],
  ["GET", "/api/profile/public", 401, 200, 200, 200, 200, null],
  ["POST", "/api/profile/public", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/dm/threads", 401, 200, 200, 200, 200, null],
  ["GET", "/api/dm/messages", 401, 400, 400, 400, 400, null],
  ["POST", "/api/dm/send", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/read", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/dm/people", 401, 200, 200, 200, 200, null],
  ["GET", "/api/dm/staff", 401, 200, 200, 200, 200, null],
  ["POST", "/api/dm/block", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/unblock", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/report", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/delete", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/dm/reports", 401, 403, 403, 403, 200, null],
  ["POST", "/api/dm/edit", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/hide", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/pinmsg", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/pin", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/clear", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/dm/quiet", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/dm/search", 401, 400, 400, 400, 400, null],
  ["GET", "/api/group-chat/search", 401, 400, 400, 400, 400, null],
  ["GET", "/api/group-chat/members", 401, 400, 400, 400, 400, null],
  ["GET", "/api/group-chat/seenby", 401, 400, 400, 400, 400, null],
  ["POST", "/api/group-chat/vote", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/closepoll", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/hide", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/msg/wait", 401, 200, 200, 200, 200, null],
  ["GET", "/api/msg/unread", 401, 200, 200, 200, 200, null],
  ["POST", "/api/msg/typing", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/msg/reports", 401, 403, 403, 403, 200, null],
  ["POST", "/api/msg/reports", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/msgx/photo", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/msgx/voice", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/msgx/video", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/msgx/file", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/call/incoming", 401, 200, 200, 200, 200, null],
  ["GET", "/api/call/state", 401, 404, 404, 404, 404, null],
  ["POST", "/api/call/start", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/call/answer", 401, 404, 404, 404, 404, 403],
  ["POST", "/api/call/end", 401, 404, 404, 404, 404, 403],
  ["POST", "/api/msgx/react", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/msgx/photo/00000000000000000000000000000000", 401, 404, 404, 404, 404, null],
  ["GET", "/api/group-chat/rooms", 401, 200, 200, 200, 200, null],
  ["POST", "/api/group-chat/create", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/join", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/manage", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/group-chat/messages", 401, 400, 400, 400, 400, null],
  ["POST", "/api/group-chat/send", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/edit", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/delete", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/pin", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/read", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/mute", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/rotate-code", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/report", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/group-chat/silence", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/pdfnotes", 401, 403, 403, 403, 403, null],
  ["PUT", "/api/pdfnotes", 401, 403, 403, 403, 403, 403],
  ["GET", "/api/pdfnotes/asset", 401, 403, 403, 403, 403, null],
  ["POST", "/api/pdfnotes/asset", 401, 403, 403, 403, 403, 403],
  ["GET", "/api/mine", 401, 200, 200, 200, 200, null],
  ["GET", "/api/mine/file/00000000000000000000000000000000", 401, 404, 404, 404, 404, null],
  ["POST", "/api/mine/start", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/finish", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/rename", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/delete", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/notebooks", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/notebook", 401, 403, 403, 403, 403, 403],
  ["POST", "/api/mine/notebook-delete", 401, 403, 403, 403, 403, 403],
  ["PUT", "/api/mine/chunk", 401, 403, 403, 403, 403, 403],
  ["GET", "/api/push/key", 200, 200, 200, 200, 200, null],
  ["GET", "/api/push/prefs", 401, 503, 503, 503, 503, null],
  ["POST", "/api/push/prefs", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/push/subscribe", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/push/unsubscribe", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/push/test", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/push/drain", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/problem-reports", 400, 400, 400, 400, 400, 403],
  ["GET", "/api/problem-reports/mine", 401, 200, 200, 200, 200, null],
  ["GET", "/api/problem-reports/admin", 401, 403, 403, 403, 200, null],
  ["POST", "/api/problem-reports/admin/update", 401, 403, 403, 400, 400, 403],
  ["POST", "/api/problem-reports/admin/delete", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/admin/center/stats", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/center/accounts", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/center/account", 401, 403, 403, 403, 400, null],
  ["GET", "/api/admin/center/export", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/center/audit", 401, 403, 403, 403, 200, null],
  ["GET", "/api/admin/center/push", 401, 403, 403, 403, 200, null],
  ["POST", "/api/admin/center/signout", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/admin/center/notify", 401, 403, 403, 403, 503, 403],
  ["GET", "/api/ai/status", 200, 200, 200, 200, 200, null],
  ["POST", "/api/ai/translate", 401, 503, 503, 503, 503, 403],
  ["POST", "/api/ai/explain", 401, 503, 503, 503, 503, 403],
  ["GET", "/api/league/overview", 401, 200, 200, 200, 200, null],
  ["GET", "/api/league/review", 401, 403, 403, 200, 200, null],
  ["POST", "/api/league/season", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/league/challenge", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/league/season-state", 401, 403, 403, 403, 400, 403],
  ["POST", "/api/league/join", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/league/privacy", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/league/submit", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/league/appeal", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/league/decision", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/assistant/status", 200, 200, 200, 200, 200, null],
  ["GET", "/api/assistant/me", 401, 200, 200, 200, 200, null],
  ["GET", "/api/assistant/kb", 401, 409, 409, 409, 409, null],
  ["POST", "/api/assistant/kb/sync", 401, 409, 409, 409, 409, 403],
  ["GET", "/api/assistant/conversations", 401, 200, 200, 200, 200, null],
  ["DELETE", "/api/assistant/conversations/11111111-1111-4111-8111-111111111111", 401, 404, 404, 404, 404, 404],
  ["GET", "/api/assistant/mistakes", 401, 200, 200, 200, 200, null],
  ["POST", "/api/assistant/mistakes", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/assistant/ask", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/study-assistant/health", 200, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/session", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/me", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/department/knowledge", 401, 200, 200, 200, 200, null],
  // الدرجات وتلغرام: مطفأتان بلا متغيرات البيئة، فيُرد 503 قبل فحص الدخول
  ["GET", "/api/grades/me", 503, 503, 503, 503, 503, null],
  ["POST", "/api/grades/claim", 503, 503, 503, 503, 503, 403],
  ["GET", "/api/telegram/status", 503, 503, 503, 503, 503, null],
  ["POST", "/api/telegram/webhook", 503, 503, 503, 503, 503, 403],
  // hook بلا كوكي: تستدعيه خوادم تلغرام ويحميه سرّ الترويسة
  ["POST", "/api/telegram/hook", 503, 503, 503, 503, 503, 403],
  ["POST", "/api/catalog/subjectedit", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/catalog/subjecthide", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/catalog/subjectdelete", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/study-assistant/grades", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/dept/status", 401, 200, 200, 200, 200, null],
  ["POST", "/api/study-assistant/dept/index", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/study-assistant/documents/index", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/study-assistant/documents", 401, 200, 200, 200, 200, null],
  ["POST", "/api/study-assistant/assistant/run", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/study-assistant/notebook/actions", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/convert/config", 200, 200, 200, 200, 200, null],
  ["GET", "/api/anatomy/access", 401, 403, 403, 403, 200, null],
  ["GET", "/api/anatomy/progress", 401, 403, 403, 403, 200, null],
  ["PUT", "/api/anatomy/progress", 401, 403, 403, 403, 400, 403],
  ["GET", "/api/qb/subjects", 401, 200, 200, 200, 200, null],
  ["POST", "/api/qb/check", 401, 404, 404, 404, 404, 403],
  ["GET", "/api/uploads.js", 200, 200, 200, 200, 200, null],
  ["GET", "/api/uploads", 200, 200, 200, 200, 200, null],
  ["GET", "/api/file/aaaaaaaa-aaaa-aaaa-aaaa-00000000000a", 404, 404, 404, 404, 404, null],
  ["POST", "/api/report", 400, 400, 400, 400, 400, 400],
  ["POST", "/api/check", 401, 401, 200, 200, 200, 401],
  ["POST", "/api/admin", 401, 401, 403, 200, 200, 401],
  ["POST", "/api/chunk", 401, 401, 400, 400, 400, 401],
  ["POST", "/api/finish", 401, 401, 400, 400, 400, 401],
  ["POST", "/api/link", 401, 401, 400, 400, 400, 401],
  ["POST", "/api/edit", 401, 401, 403, 404, 404, 401],
  ["POST", "/api/abort", 401, 401, 400, 400, 400, 401],
  ["POST", "/api/delete", 401, 401, 403, 404, 404, 401],
  ["POST", "/api/review", 401, 401, 403, 404, 404, 401],
  ["POST", "/api/reports", 401, 401, 403, 200, 200, 401],
  ["POST", "/api/reportdone", 401, 401, 403, 404, 404, 401],
  ["GET", "/api/nonexistent", 404, 404, 404, 404, 404, null],
];

// بيئة وهمية مستقلة: قاعدة SQLite محلية + KV فارغ. لكل جدول بيئته حتى لا تؤثر كتابات أحدهما في الآخر.
async function harness() {
  const { env, sql, ids } = await makeEnv();
  env.GROUP_CHAT_ENABLED = "1";
  env.LECTURES = { async get() { return null; }, async getWithMetadata() { return { value: null, metadata: null }; }, async put() {}, async delete() {} };
  const cookie = (uid) => {
    const c = uid.toString(16).padStart(64, "0");
    sql.prepare("INSERT OR REPLACE INTO sessions VALUES (?,?,?)").run(createHash("sha256").update(c).digest("hex"), uid, Date.now() + 3600_000);
    return "ms_session=" + c;
  };
  function dispatch(request) {
    const p = new URL(request.url).pathname;
    if (p === "/api/platform") return platform({ request, env });
    if (p === "/api/study-assistant/session") return studySession({ request, env });
    if (p.startsWith("/api/study-assistant/")) return studyRoute({ request, env });
    return main({ request, env });
  }
  async function status(method, path, uid, origin, payload = {}) {
    const headers = {};
    if (uid) headers.cookie = cookie(uid);
    let body;
    if (method !== "GET") { headers.origin = origin; headers["content-type"] = "application/json"; body = JSON.stringify(payload); }
    return (await dispatch(new Request(ORIGIN + path, { method, headers, body }))).status;
  }
  return { env, sql, ids, dispatch, status };
}
const { ids, dispatch, status } = await harness();
const ROLES = [["anon", 0], ["st", ids.st], ["up", ids.up], ["rep", ids.rep], ["root", ids.root]];

test("route permission matrix pins the current status per role", async () => {
  const diffs = [];
  for (const [method, path, ...want] of MATRIX) {
    const got = [];
    for (const [, uid] of ROLES) got.push(await status(method, path, uid, ORIGIN));
    got.push(method === "GET" ? null : await status(method, path, ids.root, FOREIGN));
    if (JSON.stringify(got) !== JSON.stringify(want)) diffs.push(`${method} ${path}: expected [${want}] got [${got}]`);
  }
  assert.deepEqual(diffs, [], "permission behavior changed on: \n" + diffs.join("\n"));
});

// الأعمدة الدلالية: لا مسار يعطي 200 لمن بلا جلسة إلا هذه القائمة العامة المقصودة.
const PUBLIC_WITHOUT_SESSION = new Set([
  "GET /api/auth/config", "GET /api/convert/config", "POST /api/auth/logout", "GET /api/announcements", "GET /api/catalog/index",
  "GET /api/catalog/universities", "GET /api/catalog/colleges?university_id=1", "GET /api/catalog/search",
  "GET /api/exams?department_id=1", "GET /api/exams/access", "GET /api/timetable/access", "GET /api/push/key", "GET /api/ai/status", "GET /api/study-assistant/health", "GET /api/assistant/status", "GET /api/uploads.js", "GET /api/uploads"
]);
test("only the intended public routes answer 200 without a session", () => {
  const open = MATRIX.filter((r) => r[2] === 200).map((r) => `${r[0]} ${r[1]}`);
  assert.deepEqual(open.filter((x) => !PUBLIC_WITHOUT_SESSION.has(x)), [], "unexpected public route");
  assert.deepEqual([...PUBLIC_WITHOUT_SESSION].filter((x) => !open.includes(x)), [], "public route no longer public");
});

test("a student session never reaches admin-only routes (401/403 only, never 200)", () => {
  const adminLike = MATRIX.filter((r) => /\/api\/(admin\/|auth\/(users|user|global-admins)|dm\/reports|catalog\/(add|delete|import|fixdepts)|league\/(season|challenge|season-state|review)|anatomy|announcements(\/delete)?$)/.test(r[1]) && !/stage-announcements/.test(r[1]) && !(r[0] === "GET" && r[1] === "/api/announcements"));
  assert.ok(adminLike.length >= 15);
  // 405 = الطريقة غير مدعومة لأي دور. 400/404 = رُفض الجسم الفارغ {} قبل فحص الدور: مقبول هنا فقط إن
  // غطّى AUTHZ (بجسم صالح) المسار نفسه وأثبت 401/403 للطالب.
  const pathOf = (p) => p.split("?")[0];
  const provenByAuthz = (r) => AUTHZ.some((a) => a[0] === r[0] && pathOf(a[1]) === pathOf(r[1]) && [401, 403].includes(a[4]));
  for (const r of adminLike) {
    assert.notEqual(r[3], 200, `${r[0]} ${r[1]} must not return 200 to a plain student`);
    if ([401, 403].includes(r[3]) || r[3] === 405) continue;
    assert.ok(provenByAuthz(r), `${r[0]} ${r[1]}: student got ${r[3]} (body rejected before the role check); add a valid-body row to AUTHZ`);
  }
});

test("a foreign Origin never succeeds on a state-changing route even for a global admin", () => {
  // /api/report عام بالتصميم (بلاغ مجهول عن ملف) ولا يفحص Origin ولا الجلسة؛ مستثنى صراحة وموثّق في الطلب.
  for (const r of MATRIX.filter((x) => x[0] !== "GET" && x[1] !== "/api/report")) {
    assert.ok([401, 403, 404, 405].includes(r[7]), `${r[0]} ${r[1]} answered ${r[7]} for a foreign Origin`);
  }
});

// حارس الاكتمال: كل مجموعة /api جديدة في الشيفرة يجب أن تظهر في المصفوفة (أو في قائمة الاستثناء بسبب مكتوب).
test("every /api route family found in the sources appears in the matrix", () => {
  const files = [];
  const walk = (dir) => { for (const n of readdirSync(dir)) { const p = dir + "/" + n; statSync(p).isDirectory() ? walk(p) : /\.js$/.test(n) && !/generated/.test(n) && files.push(p); } };
  walk(fileURLToPath(new URL("../functions", import.meta.url)));
  const found = new Set();
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/(?<!openrouter\.ai)\/api\/([a-z][a-z0-9-]*)/g)) found.add(m[1]);
  const covered = new Set(MATRIX.map((r) => (/^\/api\/([a-z][a-z0-9-]*)/.exec(r[1]) || [])[1]));
  const EXEMPT = new Set(["avatar", "file", "platform", "study-assistant", "qb", "stages", "stage"]);
  const missing = [...found].filter((x) => !covered.has(x) && !EXEMPT.has(x));
  assert.deepEqual(missing, [], "add these route families to MATRIX: " + missing.join(", "));
});

test("study-assistant session and platform entrypoints are pinned too", async () => {
  assert.equal((await dispatch(new Request(ORIGIN + "/api/study-assistant/session"))).status, 401);
  assert.equal((await dispatch(new Request(ORIGIN + "/api/platform?dept=1"))).status, 404);
  assert.equal((await dispatch(new Request(ORIGIN + "/api/platform"))).status, 400);
});

/* ── مصفوفة التفويض بجسم صالح ──
   في MATRIX أعلاه يُرفض الجسم الفارغ {} في مسارات كتابة كثيرة قبل فحص الدور، فيأخذ الطالب والمشرف
   الرمز نفسه (400/404) ولا يُختبر التفويض فعلاً. هنا يُرسل جسم أدنى صالح لكل مسار محمي بدور،
   فيثبت الصف: الطالب ← 401/403، والدور المخوَّل ← ليس 401/403.
   [method, path, body, setup?, st, up, rep, root]؛ setup يعمل قبل طلب كل دور ليبدأ كلٌّ من الحالة نفسها.
   بيئة مستقلة عن MATRIX، بيانات وهمية فقط. */
const az = await harness();
const DAY = 86400000;
const examDay = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
az.sql.prepare("INSERT INTO league_seasons (id,title,starts_at,ends_at,state,created_by,created_at) VALUES (9001,'موسم',?,?, 'draft',?,?)").run(Date.now() - DAY, Date.now() + 30 * DAY, az.ids.root, Date.now());
az.sql.prepare("INSERT INTO league_challenges (id,season_id,title,description,points,deadline,created_by) VALUES (9001,9001,'تحدٍّ','وصف',5,?,?)").run(Date.now() + 20 * DAY, az.ids.root);
az.sql.prepare("UPDATE league_seasons SET state='active' WHERE id=9001").run(); // التحديات تُضاف والموسم مسودة (قيد في المخطط)
az.sql.prepare("INSERT INTO league_members (season_id,user_id,stage_id,display_name,public,joined_at) VALUES (9001,?,1,'عضو',0,?)").run(az.ids.other, Date.now());
az.sql.prepare("INSERT INTO league_submissions (id,challenge_id,user_id,evidence,submitted_at) VALUES (9001,9001,?,'دليل',?)").run(az.ids.other, Date.now());
for (const uid of [az.ids.st, az.ids.up, az.ids.rep, az.ids.root]) {
  az.sql.prepare("INSERT OR REPLACE INTO user_data (user_id,k,v,t) VALUES (?,'iq.dept',?,1)").run(uid, JSON.stringify({ id: 1 }));
}
const AZ_SETUP = {
  noStageRep: () => az.sql.prepare("DELETE FROM scopes WHERE type='stage' AND level='rep' AND node_id=1").run(),
  st2Unenrolled: () => az.sql.prepare("DELETE FROM user_profile WHERE user_id=?").run(az.ids.st2),
  noInvites: () => az.sql.prepare("DELETE FROM invitations WHERE type='department' AND node_id=1").run(),
  exam: () => az.sql.prepare("INSERT OR REPLACE INTO exams (id,department_id,stage,title,exam_date,created_by,created_at) VALUES (9001,1,3,'امتحان',?,?,?)").run(examDay, az.ids.root, Date.now()),
};
const LECTURE = { subject: "مادة", repeat: "weekly", weekday: 1, start: "09:00", end: "10:00", force: true };
const AUTHZ = [
  ["POST", "/api/admin/stage-representative", { stage_id: 1, expected_user_id: 0, user_id: az.ids.st2 }, "noStageRep", 403, 403, 200, 200],
  ["POST", "/api/admin/stage-students?stage_id=1", { action: "verify_all" }, null, 403, 403, 200, 200],
  ["POST", "/api/admin/stage-students?stage_id=1", { action: "enroll", email: "st2@example.test" }, "st2Unenrolled", 403, 403, 200, 200],
  ["POST", "/api/admin/stage-announcements?stage_id=1", { title: "تبليغ", body: "نص" }, null, 403, 403, 200, 200],
  ["POST", "/api/admin/invites", { action: "create", type: "department", id: 1 }, "noInvites", 403, 403, 200, 200],
  ["POST", "/api/exams", { department_id: 1, stage: 3, title: "امتحان", exam_date: examDay }, null, 403, 403, 200, 200],
  ["POST", "/api/exams/delete", { id: 9001 }, "exam", 403, 403, 200, 200],
  ["POST", "/api/exams/update", { id: 9001, stage: 3, title: "امتحان", exam_date: examDay }, "exam", 403, 403, 200, 200],
  ["POST", "/api/timetable/admin/save?stage_id=1", LECTURE, null, 403, 403, 200, 200],
  ["POST", "/api/timetable/admin/publish?stage_id=1", {}, null, 403, 403, 200, 200],
  ["POST", "/api/timetable/admin/save?stage_id=2", LECTURE, null, 403, 403, 403, 200],
  ["POST", "/api/league/decision", { submission_id: 9001, state: "approved", reason: "مقبول" }, null, 403, 403, 200, 200],
  // نطاق آخر: ممثل القسم 1 لا يدير القسم/المرحلة 2 (يثبت فحص النطاق لا الدور فقط).
  ["POST", "/api/admin/stage-announcements?stage_id=2", { title: "تبليغ", body: "نص" }, null, 403, 403, 403, 200],
  ["POST", "/api/exams", { department_id: 2, title: "امتحان", exam_date: examDay }, null, 403, 403, 403, 200],
  ["POST", "/api/study-assistant/dept/index", { fileId: "no-such-file", pages: [{ n: 1, text: "نص" }] }, null, 403, 403, 404, 404],
];
const AZ_ROLES = [["st", az.ids.st], ["up", az.ids.up], ["rep", az.ids.rep], ["root", az.ids.root]];
async function authzRow([method, path, body, setup]) {
  const got = [];
  for (const [, uid] of AZ_ROLES) {
    if (setup) AZ_SETUP[setup]();
    got.push(await az.status(method, path, uid, ORIGIN, body));
  }
  return got;
}

test("authorization matrix with valid bodies pins the status per role", async () => {
  const diffs = [];
  for (const row of AUTHZ) {
    const got = await authzRow(row), want = row.slice(4);
    if (JSON.stringify(got) !== JSON.stringify(want)) diffs.push(`${row[0]} ${row[1]} ${JSON.stringify(row[2])}: expected [${want}] got [${got}]`);
  }
  assert.deepEqual(diffs, [], "authorization behavior changed on:\n" + diffs.join("\n"));
});

test("with a valid body the role check decides: student gets 401/403, global admin does not", () => {
  for (const [method, path, body, , st, , , root] of AUTHZ) {
    assert.ok([401, 403].includes(st), `${method} ${path} ${JSON.stringify(body)}: student got ${st}`);
    assert.ok(![401, 403].includes(root), `${method} ${path} ${JSON.stringify(body)}: global admin got ${root}`);
  }
});
