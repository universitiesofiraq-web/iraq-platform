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
  ["GET", "/api/study-assistant/health", 200, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/session", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/me", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/department/knowledge", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/grades", 401, 200, 200, 200, 200, null],
  ["GET", "/api/study-assistant/dept/status", 401, 200, 200, 200, 200, null],
  ["POST", "/api/study-assistant/dept/index", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/study-assistant/documents/index", 401, 400, 400, 400, 400, 403],
  ["GET", "/api/study-assistant/documents", 401, 200, 200, 200, 200, null],
  ["POST", "/api/study-assistant/assistant/run", 401, 400, 400, 400, 400, 403],
  ["POST", "/api/study-assistant/notebook/actions", 401, 400, 400, 400, 400, 403],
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
async function status(method, path, uid, origin) {
  const headers = {};
  if (uid) headers.cookie = cookie(uid);
  let body;
  if (method !== "GET") { headers.origin = origin; headers["content-type"] = "application/json"; body = "{}"; }
  return (await dispatch(new Request(ORIGIN + path, { method, headers, body }))).status;
}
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
  "GET /api/auth/config", "POST /api/auth/logout", "GET /api/announcements", "GET /api/catalog/index",
  "GET /api/catalog/universities", "GET /api/catalog/colleges?university_id=1", "GET /api/catalog/search",
  "GET /api/exams?department_id=1", "GET /api/ai/status", "GET /api/study-assistant/health", "GET /api/uploads.js", "GET /api/uploads"
]);
test("only the intended public routes answer 200 without a session", () => {
  const open = MATRIX.filter((r) => r[2] === 200).map((r) => `${r[0]} ${r[1]}`);
  assert.deepEqual(open.filter((x) => !PUBLIC_WITHOUT_SESSION.has(x)), [], "unexpected public route");
  assert.deepEqual([...PUBLIC_WITHOUT_SESSION].filter((x) => !open.includes(x)), [], "public route no longer public");
});

test("a student session never reaches admin-only routes (401/403 only, never 200)", () => {
  const adminLike = MATRIX.filter((r) => /\/api\/(admin\/|auth\/(users|user|global-admins)|dm\/reports|catalog\/(add|delete|import|fixdepts)|league\/(season|challenge|season-state|review)|anatomy|announcements(\/delete)?$)/.test(r[1]) && !/stage-announcements/.test(r[1]) && !(r[0] === "GET" && r[1] === "/api/announcements"));
  assert.ok(adminLike.length >= 15);
  for (const r of adminLike) assert.notEqual(r[3], 200, `${r[0]} ${r[1]} must not return 200 to a plain student`);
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
  walk(new URL("../functions", import.meta.url).pathname);
  const found = new Set();
  for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/\/api\/([a-z][a-z0-9-]*)/g)) found.add(m[1]);
  const covered = new Set(MATRIX.map((r) => (/^\/api\/([a-z][a-z0-9-]*)/.exec(r[1]) || [])[1]));
  const NOT_ROUTES = new Set(["sync"].filter(() => covered.has("sync")));
  const EXEMPT = new Set(["avatar", "file", "platform", "study-assistant", "qb", "stages", "stage"]);
  const missing = [...found].filter((x) => !covered.has(x) && !EXEMPT.has(x) && !NOT_ROUTES.has(x));
  assert.deepEqual(missing, [], "add these route families to MATRIX: " + missing.join(", "));
});

test("study-assistant session and platform entrypoints are pinned too", async () => {
  assert.equal((await dispatch(new Request(ORIGIN + "/api/study-assistant/session"))).status, 401);
  assert.equal((await dispatch(new Request(ORIGIN + "/api/platform?dept=1"))).status, 404);
  assert.equal((await dispatch(new Request(ORIGIN + "/api/platform"))).status, 400);
});
