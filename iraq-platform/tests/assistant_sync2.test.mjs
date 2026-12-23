// node --test tests/assistant_sync2.test.mjs — أوضاع المعرفة، الاستدلال الطبي، الجلسة، حدود المزوّدين، حدود الطلاب وطلباتهم، قراءة المصوّر، المقارنة.
import test from "node:test";
import assert from "node:assert/strict";
import { handleAssistant } from "../functions/_lib/assistant.js";
import { syncIndex, studyScope } from "../functions/_lib/assistant_kb.js";
import { dayUTC } from "../functions/_lib/assistant_usage.js";
import { evalList } from "../functions/_lib/assistant_eval.js";
import { d1Manifest } from "../functions/_lib/d1manifest.js";
import { createMockD1 } from "./mock_d1.mjs";

const NOW = Date.parse("2026-12-20T09:00:00Z");
const TEXT = {
  civA: "## Page 1\nBending moment of a simply supported beam reaches its maximum where shear force is zero.\n## Page 2\nDeflection limits for steel beams are given by the serviceability check.",
  civExam: "## Page 1\nQuestion one: draw the bending moment diagram for a cantilever beam.",
  law: "## Page 1\nأركان العقد ثلاثة: التراضي والمحل والسبب، وتخلف أحدها يبطل العقد. LAWSECRET",
  civ2: "## Page 1\nBending moment in continuous beams STAGETWOSECRET uses the three moment equation.",
  hidden: "## Page 1\nBending moment PENDINGSECRET draft."
};
const FILES = [
  { id: "civA", courseId: "s1", number: 1, title: "Beams", type: "lecture", size: 10 },
  { id: "civExam", course: "s1", number: 0, title: "Final 2024", type: "exam", size: 10 },
  { id: "law", courseId: "s3", number: 1, title: "نظرية العقد", type: "lecture", size: 10 },
  { id: "civ2", courseId: "s2", number: 1, title: "Continuous beams", type: "lecture", size: 10 },
  { id: "hidden", courseId: "s1", number: 2, title: "Pending", type: "lecture", size: 10, status: "pending" }
];
const kbDeps = { file: async (id) => new TextEncoder().encode(id).buffer, toText: async (n, buf) => TEXT[new TextDecoder().decode(buf)] || "" };

async function setup(extra = {}) {
  const files = FILES.map((f) => ({ ...f })), calls = [];
  const env = { DB: createMockD1(), GEMINI_API_KEY: "k", ADMIN_EMAILS: "boss@x.test", LECTURES: { async get(k) { return k === "manifest.json" ? files : null; } }, ...extra };
  const run = (s, ...a) => env.DB.prepare(s).bind(...a).run();
  await run("INSERT INTO universities (id, slug, name_ar, is_active) VALUES (1,'u','جامعة',1)");
  await run("INSERT INTO colleges (id, university_id, slug, name_ar, is_active) VALUES (1,1,'eng','الهندسة',1),(2,1,'law','القانون',1),(3,1,'medicine','الطب',1)");
  await run("INSERT INTO departments (id, college_id, name_ar) VALUES (1,1,'المدني'),(2,2,'القانون'),(3,3,'الطب العام')");
  await run("INSERT INTO stages (id, department_id, number) VALUES (1,1,1),(2,1,2),(3,2,1),(4,3,1)");
  await run("INSERT INTO terms (id, stage_id, number) VALUES (1,1,1),(2,2,1),(3,3,1),(4,4,1)");
  await run("INSERT INTO subjects (id, term_id, name_ar) VALUES (1,1,'مقاومة المواد'),(2,2,'نظرية الإنشاءات'),(3,3,'القانون المدني'),(4,4,'التشريح')");
  const users = {};
  const add = async (id, name, stage, role = "student") => {
    await run("INSERT INTO users (id, google_sub, email, name, role, created_at) VALUES (?,?,?,?,?,?)", id, "g" + id, name + "@x.test", name, role, NOW);
    if (stage) await run("INSERT INTO user_profile (user_id, college_id, stage_id) SELECT ?, d.college_id, s.id FROM stages s JOIN departments d ON d.id = s.department_id WHERE s.id = ?", id, stage);
    users[name] = { id, name, email: name + "@x.test", role };
  };
  await add(1, "civ", 1); await add(2, "law", 3); await add(3, "civ2", 2); await add(4, "med", 4); await add(5, "none", null); await add(6, "boss", 1, "admin");
  const ai = { reply: () => "جواب", status: 200 };
  const fetchImpl = async (u, o) => {
    const b = JSON.parse(o.body); calls.push({ url: String(u), ...b });
    const st = typeof ai.status === "function" ? ai.status(b) : ai.status;
    if (st !== 200) return new Response('{"error":{"message":"quota"}}', { status: st });
    const text = ai.reply(b), msg = typeof text === "string" ? { content: text } : text;
    if (!b.stream) return Response.json({ choices: [{ message: msg, finish_reason: "stop" }] });
    const d = msg.tool_calls ? { tool_calls: msg.tool_calls.map((t, i) => ({ index: i, ...t })) } : { content: msg.content };
    return new Response("data: " + JSON.stringify({ choices: [{ delta: d }] }) + "\n\ndata: " + JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] }) + "\n\ndata: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
  };
  let clock = extra.START || NOW; // عدّ الاستهلاك بساعة الخادم الحقيقية
  const call = async (who, method, path, body, headers = {}) => {
    const jobs = [];
    const res = await handleAssistant(new Request("https://iq.test" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined }), env,
      { currentUser: async () => users[who] || null, waitUntil: (p) => jobs.push(p), fetch: fetchImpl, kbDeps, now: () => (clock += 1000) });
    const text = await res.text(); await Promise.all(jobs);
    const events = text.split("\n\n").filter((x) => x.startsWith("data: ")).map((x) => JSON.parse(x.slice(6)));
    let j = null; try { j = JSON.parse(text); } catch { /* بث */ }
    let shown = ""; for (const e of events) { if (e.reset) shown = ""; if (e.d) shown += e.d; }
    return { status: res.status, body: j, events, text: shown, done: events.find((e) => e.done), headers: res.headers };
  };
  const ask = (who, question, more = {}) => call(who, "POST", "/api/assistant/ask", { question, stream: true, ...more });
  const index = async (who) => { for (let i = 0; i < 4; i++) await syncIndex(env, await studyScope(env, users[who]), { now: (clock += 300000), force: true, deps: kbDeps }); };
  return { env, users, files, calls, ai, call, ask, index, run };
}
const sent = (c) => JSON.stringify(c.messages);


const verify = (t) => t.run("INSERT INTO student_verification (user_id, stage_id, verified_by, verified_at) VALUES (4,4,6,1)");
const ASK = "/api/assistant/ask", LIMITS = "/api/assistant/limits", REQ = "/api/assistant/limit-request";

test("knowledge modes are server-enforced and only for the gated engine", async () => {
  const t = await setup();
  await t.ask("civ", "what is torsion?", { kmode: "source" });
  const off = sent(t.calls.at(-1));
  assert.match(off, /Use your own knowledge fully/, "not gated: old behaviour whatever the client sends");
  const on = await setup({ ASSISTANT_V14: "1" }); await on.index("civ");
  const n = on.calls.length;
  const r = await on.ask("civ", "zzqx unrelated gibberish wording", { kmode: "source" });
  assert.equal(r.done.kmode, "source");
  assert.equal(on.calls.length, n, "nothing found in source mode: no model call");
  assert.equal(r.done.quota.used, 0, "and nothing charged");
  await on.ask("civ", "bending moment of a beam", { kmode: "source" });
  assert.ok(!/search_web/.test(sent(on.calls.at(-1))));
  assert.doesNotMatch(sent(on.calls.at(-1)), /Use your own knowledge fully/);
  const me = (await on.call("civ", "GET", "/api/assistant/me")).body;
  assert.deepEqual([me.v14, me.admin, me.medConfirmed], [true, false, false]);
});

test("medical reasoning and Arabic glossary reach confirmed medicine students only", async () => {
  const t = await setup({ ASSISTANT_V14: "1" });
  const q = "A patient with hypothalamus lesion: which hormone falls? A) ADH B) TSH";
  await t.ask("civ", q); assert.doesNotMatch(sent(t.calls.at(-1)), /Medical reasoning:/);
  await t.ask("med", q); assert.doesNotMatch(sent(t.calls.at(-1)), /Medical reasoning:/, "unconfirmed");
  await verify(t);
  await t.ask("med", q); assert.match(sent(t.calls.at(-1)), /Medical reasoning:/);
});

test("study session: gated, needs a lecture, returns explanation and questions", async () => {
  const body = { mode: "session", pages: [{ p: 1, t: "Bending moment is maximum where shear force is zero in a simply supported beam." }], part: { n: 1, of: 2 } };
  const closed = await setup();
  assert.equal((await closed.call("civ", "POST", ASK, body)).body.error, "not_allowed");
  const t = await setup({ ASSISTANT_V14: "1" });
  assert.equal((await t.call("civ", "POST", ASK, { mode: "session" })).body.error, "no_lecture");
  t.ai.reply = () => JSON.stringify({ title: "Beams", explain: "Bending moment\nالعزم", items: [{ q: "Where is it maximum?", options: ["a", "b", "c", "d"], correct: 0, why: "x" }] });
  const r = await t.call("civ", "POST", ASK, body);
  assert.equal(r.status, 200); assert.equal(r.body.title, "Beams"); assert.equal(r.body.items.length, 1); assert.ok(r.body.explain);
  t.ai.reply = () => "not json";
  assert.equal((await t.call("civ", "POST", ASK, body)).status, 502);
});

test("student limits: admin only, open accounts, one request a day, decisions", async () => {
  const t = await setup({ DAILY_QUOTA_UNITS: "1" });
  assert.equal((await t.call("civ", "GET", LIMITS)).status, 403);
  assert.equal((await t.call("civ", "POST", LIMITS, { user_id: 1, open: true })).status, 403);
  assert.equal((await t.call("civ", "POST", REQ, {})).body.error, "not_out");
  await t.ask("civ", "explain stress");
  const no = await t.call("civ", "POST", ASK, { question: "again please" });
  assert.equal(no.status, 429); assert.equal(no.body.can_request, true);
  const made = await t.call("civ", "POST", REQ, { note: "exam\u202e tomorrow" });
  assert.equal(made.body.request.status, "open"); assert.equal(made.body.request.note, "exam tomorrow");
  assert.equal((await t.call("civ", "POST", REQ, {})).body.already, true);
  assert.equal((await t.call("civ", "POST", LIMITS, { request_id: made.body.request.id, decision: "approve", daily: 100 })).status, 403);
  const list = (await t.call("boss", "GET", LIMITS + "?ids=1")).body;
  assert.equal(list.requests.length, 1);
  assert.equal((await t.call("boss", "POST", LIMITS, { request_id: made.body.request.id, decision: "approve", daily: 100000 })).status, 400);
  assert.equal((await t.call("boss", "POST", LIMITS, { request_id: made.body.request.id, decision: "approve", daily: 5 })).status, 200);
  assert.equal((await t.call("civ", "POST", ASK, { question: "and again" })).body.quota.limit, 5);
  assert.equal((await t.call("boss", "POST", LIMITS, { request_id: made.body.request.id, decision: "refuse" })).body.error, "already_decided");
  await t.call("boss", "POST", LIMITS, { user_id: 1, open: true });
  const open = (await t.call("civ", "GET", "/api/assistant/me")).body.quota;
  assert.deepEqual([open.open, open.limit, open.remaining], [true, null, null]);
  await t.call("boss", "POST", LIMITS, { user_id: 1, reset: true });
  assert.equal((await t.call("civ", "GET", "/api/assistant/me")).body.quota.limit, 1);
  await t.call("boss", "POST", LIMITS, { user_id: 1, daily: 9 });
});

test("provider caps and metering apply to the gated engine; nodes view is admin only", async () => {
  const t = await setup({ ASSISTANT_V14: "1", GEMINI_DAILY_CAP: "1", START: Date.now() });
  await t.ask("civ", "explain stress"); assert.equal(t.calls.length, 1);
  const r = await t.ask("civ", "explain strain");
  assert.equal(t.calls.length, 1, "capped provider is not called");
  assert.ok(r.events.at(-1).error);
  assert.equal((await t.call("civ", "GET", "/api/assistant/nodes")).status, 403);
  const n = (await t.call("boss", "GET", "/api/assistant/nodes")).body;
  assert.equal(n.nodes[0].provider, "gemini"); assert.ok(n.nodes[0].over);
  assert.equal(n.usage[0].requests, 1);
  const plain = await setup({ GEMINI_DAILY_CAP: "1" });
  await plain.ask("civ", "explain stress"); await plain.ask("civ", "explain strain");
  assert.equal(plain.calls.length, 2, "not gated: unchanged");
});

test("model comparison: admin only, one pinned model, graded, nothing stored", async () => {
  const t = await setup();
  assert.equal((await t.call("civ", "GET", "/api/assistant/eval")).status, 403);
  const list = (await t.call("boss", "GET", "/api/assistant/eval")).body;
  assert.equal(list.list.length, evalList().list.length); assert.ok(list.targets.length > 3);
  t.ai.reply = () => "C) because";
  const r = (await t.call("boss", "POST", "/api/assistant/eval?target=gemini-lite&qid=gen-math")).body;
  assert.equal(r.item.correct, true); assert.equal(t.calls.at(-1).model, "gemini-flash-lite-latest");
  assert.equal((await t.call("boss", "POST", "/api/assistant/eval?target=groq-gpt-oss-120b&qid=gen-math")).body.skipped, "no GROQ_API_KEY");
  assert.equal((await t.call("boss", "POST", "/api/assistant/eval?target=nope&qid=gen-math")).body.ok, false);
  assert.equal((await t.call("boss", "POST", "/api/assistant/eval?target=gemini-lite&qid=gen-math", null, { origin: "https://evil.test" })).status, 403);
  for (const table of ["ai_conversations", "ai_quota_ledger"]) assert.equal((await t.env.DB.prepare("SELECT COUNT(*) AS n FROM " + table).first()).n, 0, table);
});

test("scanned files: off by default, admin only, staged until saved", async () => {
  const t = await setup(); await t.index("civ");
  await t.run("UPDATE ai_index_files SET status='empty', pages=0 WHERE file_id='civA'");
  await t.run("DELETE FROM ai_dept_chunks WHERE file_id='civA'"); await t.run("DELETE FROM ai_dept_files WHERE file_id='civA'");
  assert.equal((await t.call("civ", "GET", "/api/assistant/kb/ocr")).status, 403);
  const off = (await t.call("boss", "GET", "/api/assistant/kb/ocr")).body;
  assert.equal(off.ready, false); assert.equal(off.docs[0].id, "civA");
  assert.equal((await t.call("boss", "POST", "/api/assistant/kb/ocr?id=civA&do=read")).body.error, "disabled");
  t.env.KB_OCR = "1";
  kbDeps.ocrFile = async () => ({ text: "## Page 1\nOCRWORD shear stress in a welded joint is computed from the throat area.", model: "m", tin: 300, tout: 20, ms: 5, finish: "STOP" });
  try {
    const read = (await t.call("boss", "POST", "/api/assistant/kb/ocr?id=civA&do=read")).body;
    assert.equal(read.ok, true);
    const chunks = async () => (await t.env.DB.prepare("SELECT COUNT(*) AS n FROM ai_dept_chunks WHERE content LIKE '%OCRWORD%'").first()).n;
    assert.equal(await chunks(), 0, "nothing indexed before review");
    assert.equal((await t.call("boss", "POST", "/api/assistant/kb/ocr?id=civA&do=save")).body.ok, true);
    assert.ok(await chunks() > 0);
    assert.equal((await t.call("boss", "POST", "/api/assistant/kb/ocr?id=civA&do=exclude")).body.ok, true);
    assert.equal(await chunks(), 0);
  } finally { delete kbDeps.ocrFile; }
});
