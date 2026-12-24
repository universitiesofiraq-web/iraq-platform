// functions/_lib/assistant_agent.js — «وكيل» المساعد الذكي: النموذج يقرّر خطوة بخطوة أي أداة يستعمل على المنصة، ثم يجيب.
// الأدوات: search_lectures (بحث في نصوص كل المحاضرات مع ترتيب أدق)، read_lecture (قراءة صفحات محاضرة)،
//          list_lectures (محاضرات كورس الطالب)، make_quiz (اختبار تفاعلي أو بطاقات، وعلى نمط أسئلة الأساتذة)،
//          search_past_questions (أسئلة السنوات السابقة فقط)، make_study_sheet (ورقة مذاكرة تظهر للطالب مباشرة).
// كل خطوة تُبث للواجهة {step} حتى يرى الطالب ما يفعله الوكيل، والمصادر {sources} تتجمع وتُرقَّم [م1] [م2]…
// يعمل مع أي مزوّد يدعم استدعاء الأدوات بصيغة OpenAI (Gemini، Groq، OpenRouter) ومع Workers AI (llama-3.3-70b).
// العزل: c.scope نطاق الطالب من الخادم. النموذج لا يستطيع طلب مادة خارجه: معرّف غريب يُرفض ولا يوسّع البحث.
import { retrieve, readDoc, listDocs, docInfo, keywords, latinCount, narrow, countMentions } from "./assistant_kb.js";
import { asData } from "./assistant_prompts.js";
import { stepFetch, readSse } from "./assistant_models.js";
import { listMistakes } from "./assistant_study.js";
import { recordUsage, estTokens } from "./assistant_usage.js";

export const MAX_STEPS = 4;

const fn = (name, description, properties, required = []) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
export const AGENT_TOOLS = [
  fn("search_lectures", "Search the text of the lectures of the student's own subjects. Write the query as keywords in the language of the lectures (try the other language if nothing is found). Returns numbered excerpts [مN] with a lecture ref (L1, L2…) and page.",
    { query: { type: "string", description: "Keywords, e.g. 'bending moment simply supported beam' or 'أركان العقد'" }, course: { type: "string", description: "Optional subject id, like s12" } }, ["query"]),
  fn("read_lecture", "Read the text of one lecture (by its ref from search_lectures or list_lectures), optionally only some pages. Use it before detailed explanations or when excerpts are not enough.",
    { lecture: { type: "string", description: "Lecture ref like L2" }, from_page: { type: "integer" }, to_page: { type: "integer" } }, ["lecture"]),
  fn("list_lectures", "List the lectures available for the student's subjects (or one subject), with their refs.", { course: { type: "string", description: "Optional subject id" } }),
  fn("make_quiz", "Create an interactive quiz (multiple-choice) or flashcards from one lecture and show it to the student directly. style 'past' writes NEW questions in the style and level of the professor's past exam questions for that subject.",
    { lecture: { type: "string", description: "Lecture ref like L2" }, kind: { type: "string", enum: ["quiz", "cards"] }, count: { type: "integer", description: "3 to 10" }, style: { type: "string", enum: ["normal", "past"] } }, ["lecture"]),
  fn("search_past_questions", "Search only the past exam questions uploaded for the student's subjects. Use for 'what do they usually ask' and exam preparation.",
    { query: { type: "string", description: "Keywords" }, course: { type: "string", description: "Optional subject id" } }, ["query"]),
  fn("make_study_sheet", "Write a complete study sheet for a lecture (or a page range) and show it to the student directly. Use for 'summarize', 'لخّص', 'ورقة مذاكرة', 'explain the whole lecture'.",
    { lecture: { type: "string", description: "Lecture ref like L2" }, from_page: { type: "integer" }, to_page: { type: "integer" } }, ["lecture"]),
  fn("make_study_plan", "Gather every lecture of one subject (pages, and how often its topic appears in past exams) to build a study plan covering the WHOLE subject until the exam. Then write the plan yourself as a day-by-day table.",
    { course: { type: "string", description: "Subject id (from list_lectures or the platform data)" }, days: { type: "integer", description: "Days available, if the student said so" } }, ["course"]),
  fn("search_web", "Free general reference (Wikipedia) for facts that are NOT in the student's lectures. Use only after search_lectures found nothing relevant.",
    { query: { type: "string", description: "Keywords, English or Arabic" } }, ["query"]),
  fn("review_mistakes", "Show the student, as an interactive quiz, the questions they answered wrongly before. Use for 'راجع أخطائي', 'review my mistakes', 'what am I weak in'.", { course: { type: "string", description: "Optional subject id" } })
];
// «محاضراتي فقط»: لا مرجع من الإنترنت. يُنزع من القائمة ويُرفض تنفيذه إن طلبه النموذج
export const toolsFor = (kmode) => (kmode === "source" ? AGENT_TOOLS.filter((t) => t.function.name !== "search_web") : AGENT_TOOLS);
const clip = (s, n) => String(s == null ? "" : s).slice(0, n);

/* ---------- سجل المصادر ومراجع المحاضرات ---------- */
export function makeRegistry(scope) {
  const sources = [], sIdx = new Map(), docs = [], dIdx = new Map();
  const cname = (id) => (scope && scope.subjects.has(id) ? scope.subjects.get(id).name : "");
  return {
    cname,
    ref(id) { if (!dIdx.has(id)) { docs.push(id); dIdx.set(id, "L" + docs.length); } return dIdx.get(id); },
    docOf(ref) { const m = /^L?(\d+)$/i.exec(String(ref || "").trim()); return m ? docs[Number(m[1]) - 1] || null : null; },
    add(x) {
      const key = x.docId + "#" + (x.page == null ? "" : x.page);
      if (!sIdx.has(key)) { sources.push(x); sIdx.set(key, sources.length); }
      return sIdx.get(key);
    },
    cards() {
      return sources.map((x, i) => ({
        n: i + 1, courseId: x.courseId, course: cname(x.courseId), number: Number.isInteger(x.number) ? x.number : null, title: clip(x.title, 120), page: x.page || null,
        file: "api/file/" + x.docId, href: "course.html?id=" + encodeURIComponent(x.courseId) + (scope && scope.ctx ? "&dept=" + scope.ctx.department_id + "&stage=" + scope.ctx.stage : "") + (Number.isInteger(x.number) && x.number > 0 ? "#lec-" + x.number : "")
      }));
    },
    get size() { return sources.length; }
  };
}
const head = (reg, x) => reg.ref(x.docId) + " · " + reg.cname(x.courseId) + (Number.isInteger(x.number) ? " — lecture " + x.number : "") + (x.title ? ": " + clip(x.title, 100) : "");
export function formatResults(reg, found, maxText = 700) {
  return asData("lecture_excerpts", found.map((x) => "[م" + reg.add(x) + "] " + head(reg, x) + (x.page ? " (p." + x.page + ")" : "") + "\n" + clip(x.text, maxText)).join("\n\n"));
}
const oneFile = (items) => { const f = items.map((x) => x.file).filter(Boolean); return f.length === items.length && f.every((x) => x === f[0]) ? f[0] : null; };

/* ---------- تنفيذ الأدوات ---------- */
const NOT_YOURS = { out: "This subject is not one of the student's subjects. Call list_lectures to see the available subject ids." };
async function exec(name, args, c) {
  const { env, reg } = c;
  // مادة طلبها النموذج: من مواد الطالب أو رفض؛ لا توسيع أبداً
  const scope = args.course ? narrow(c.scope, clip(args.course, 40)) : c.scope;
  if (!scope) return NOT_YOURS;
  const from = Number.isInteger(args.from_page) && args.from_page > 0 ? args.from_page : null;
  const to = Number.isInteger(args.to_page) && args.to_page >= (from || 1) ? args.to_page : null;
  if (name === "search_lectures" || name === "search_past_questions") {
    const past = name === "search_past_questions", q = clip(args.query, 300);
    let words = keywords(q);
    if (!words.length && c.expand) words = await c.expand(env, q);
    if (!words.length) return { out: "No usable keywords." };
    const r = await retrieve(env, scope, { query: q, words, utype: past ? "exam" : null, expand: c.expand || null });
    const own = c.kmode === "source" ? "do not answer that from your own knowledge" : "answer from your own knowledge"; // «محاضراتي فقط»
    if (!r.items.length) return { out: past ? "No past exam questions matched (they may not be uploaded for this subject). Say so plainly." : "No lecture text matched. Try other keywords once; if still nothing, say it was not found in their lectures and " + own + ".", n: 0 };
    return { out: formatResults(reg, r.items) + (r.weak ? "\n(weak match: these excerpts may not answer the question. If they don't, say so, " + own + " and don't cite them.)" : ""), n: r.items.length };
  }
  if (name === "search_web") {
    const got = await searchWeb(clip(args.query, 200), c.fetchImpl).catch(() => []);
    if (!got.length) return { out: "Nothing found on Wikipedia. Answer from your own knowledge if you are sure, or say you don't know.", n: 0 };
    return { out: asData("tool_result", "Wikipedia (general reference, not the student's lectures):\n" + got.map((g) => "• " + g.title + ": " + g.text).join("\n")) + "\nSay that this part is from Wikipedia (<title>) and give no [مN] number for it.", n: got.length };
  }
  if (name === "list_lectures") {
    const rows = await listDocs(env, scope);
    const names = "Subjects: " + [...scope.subjects].map(([id, s]) => s.name + " (" + id + ")").join(", ");
    if (!rows.length) return { out: names + "\nNo readable lectures yet for these subjects.", n: 0 };
    return { out: asData("tool_result", names + "\n" + rows.map((r) => reg.ref(r.id) + " · " + reg.cname(r.courseId) + " (" + r.courseId + ")" + (Number.isInteger(r.number) ? " — lecture " + r.number : "") + (r.title ? ": " + clip(r.title, 90) : "") + (r.type === "exam" ? " [past exam questions]" : "")).join("\n")), n: rows.length };
  }
  if (name === "review_mistakes") {
    if (c.quizShown.mistakes) return { out: "Already shown to the student." };
    const items = await listMistakes(env, c.userId, { course: args.course ? clip(args.course, 40) : null, limit: 8 }).catch(() => []);
    if (!items.length) return { out: "The student has no unmastered mistakes saved. Tell them so in one line and offer a new quiz.", n: 0 };
    c.quizShown.mistakes = true;
    c.emit({ quiz: { mode: "quiz", review: true, items: items.map((w) => ({ mid: w.mid, q: w.q, options: w.options, correct: w.correct, why: w.why, page: w.page, course: w.course, file: w.file })), file: oneFile(items) } });
    return { out: "Shown " + items.length + " questions the student got wrong before, as a quiz. Each counts as mastered after two correct answers. Encourage them briefly; do not repeat the questions.", n: items.length };
  }
  if (name === "make_study_plan") {
    if (!args.course) return { out: "Which subject? Call list_lectures first and use the subject id shown in parentheses, or ask the student." };
    const id = [...scope.subjects.keys()][0], all = await listDocs(env, scope, { limit: 120 }), lectures = all.filter((r) => r.type === "lecture").slice(0, 25);
    if (!lectures.length) return { out: "No readable lectures for this subject yet." };
    const exams = all.filter((r) => r.type === "exam").length;
    // وزن كل محاضرة في أسئلة السنوات السابقة: كم مقطعاً منها يذكر كلمات عنوانها
    const hits = await Promise.all(lectures.map((r) => (exams ? countMentions(env, scope, keywords(r.title).slice(0, 5)) : 0)));
    const days = Number.isInteger(args.days) && args.days > 0 && args.days <= 120 ? args.days : null;
    const weak = await listMistakes(env, c.userId, { course: id, limit: 8 }).catch(() => []);
    return {
      out: asData("tool_result", "Subject: " + reg.cname(id) + ", " + lectures.length + " lectures, " + exams + " past-exam files.\n" + lectures.map((r, i) => reg.ref(r.id) + " · lecture " + (Number.isInteger(r.number) ? r.number : "?") + (r.title ? ": " + clip(r.title, 80) : "") + " — " + (r.pages || "?") + " pages — past-exam mentions: " + hits[i]).join("\n") +
        (weak.length ? "\nWeak points (questions they got wrong, not yet mastered):\n" + weak.map((w) => "- " + clip(w.q, 160) + " — missed " + w.misses + "x").join("\n") : "")) +
        "\nWrite the plan now: " + (days ? days + " days" : "from today until this subject's exam date in the platform data (if no date, 14 days)") + ". Rules: cover EVERY lecture above; give more time and earlier review to lectures with more past-exam mentions and more pages" + (weak.length ? "; add short review sessions for the weak points" : "") +
        "; one light review day every 4-5 days; the last day is a mock exam. Output a markdown table | اليوم | المحاضرات | المهمة | (headers in the student's language) then 3 short tips.", n: lectures.length
    };
  }
  // ما بقي يحتاج محاضرة معروفة المرجع
  const docId = reg.docOf(args.lecture), d = docId ? await docInfo(env, c.scope, docId) : null;
  if (!d) return { out: "Unknown lecture ref. Use a ref (L1, L2…) returned by search_lectures or list_lectures." };
  const src = { docId, courseId: d.courseId, number: d.number, title: d.title }, what = clip(d.title, 60) || (d.number ? "#" + d.number : "");
  if (name === "read_lecture") {
    const r = await readDoc(env, c.scope, docId, from, to, 9000);
    if (!r.text) return { out: "This lecture has no readable text (scanned images) or the pages are out of range." };
    const n = reg.add({ ...src, page: from });
    return { out: "[م" + n + "] " + head(reg, src) + "\n" + asData("lecture_file", r.text) + (r.truncated ? "\n[…truncated: read later pages with from_page]" : ""), what };
  }
  if (name === "make_study_sheet") {
    if (c.sheetShown[docId]) return { out: "Already shown to the student." };
    const r = await readDoc(env, c.scope, docId, from, to, 14000);
    if (!r.text) return { out: "This lecture has no readable text, so no study sheet can be made from it." };
    const gen = await c.runChain(env, [{ role: "system", content: c.sheetPrompt + "\n\n" + asData("lecture_file", r.text) }, { role: "user", content: c.lang === "en" ? "Write the study sheet." : "اكتب ورقة المذاكرة." }], 3500, c.fetchImpl);
    const text = String(gen.text || "").trim();
    if (!text) return { out: "Study sheet generation failed; tell the student to try again." };
    c.sheetShown[docId] = true;
    const n = reg.add({ ...src, page: from });
    c.emit({ sheet: { text, source: reg.cards()[n - 1] } });
    return { out: "Shown a study sheet from [م" + n + "] to the student" + (r.truncated ? " (the first part of a long file: tell them they can ask for the later pages)" : "") + ". Do not repeat it; reply with one or two short lines and offer a quiz on it.", what };
  }
  if (name === "make_quiz") {
    const kind = args.kind === "cards" ? "cards" : "quiz";
    if (c.quizShown[docId + kind]) return { out: "Already shown to the student." };
    const r = await readDoc(env, c.scope, docId, null, null, 12000);
    if (!r.text) return { out: "This lecture has no readable text, so no quiz can be made from it." };
    const count = Math.min(10, Math.max(3, Number.isInteger(args.count) ? args.count : kind === "cards" ? 8 : 5));
    let ask = "Write " + count + (kind === "cards" ? " flashcards." : " multiple-choice questions."), past = "";
    if (args.style === "past" && kind === "quiz") {
      for (const x of await listDocs(env, narrow(c.scope, d.courseId), { limit: 6, utype: "exam" })) { if (past.length > 5000) break; past += (await readDoc(env, c.scope, x.id, null, null, 5000 - past.length)).text + "\n"; }
      if (past.trim()) ask += " Write new questions (don't copy) in the style, level and wording of the past questions below, with content from the lecture text.";
    }
    const gen = await c.runChain(env, [{ role: "system", content: c.systemPrompt(kind) + "\n\n" + asData("lecture_file", r.text) + (past.trim() ? "\n\n" + asData("past_questions", past.slice(0, 5000)) : "") }, { role: "user", content: ask }], 3000, c.fetchImpl);
    const items = c.parseItems(gen.text, kind);
    if (!items.length) return { out: "Quiz generation failed; tell the student to try again." };
    c.quizShown[docId + kind] = true;
    const n = reg.add({ ...src, page: null });
    c.emit({ quiz: { mode: kind, items, file: "api/file/" + docId, course: d.courseId, source: reg.cards()[n - 1] } });
    return { out: "Shown " + items.length + (kind === "cards" ? " flashcards" : " interactive questions") + (past.trim() ? " in the style of past questions" : "") + " to the student from [م" + n + "]. Do not repeat them; reply with one short encouraging line in the student's language.", n: items.length, what };
  }
  return { out: "Unknown tool." };
}

/* ---------- خطوة واحدة مع مزوّد ---------- */
const parseArgs = (a) => { if (a && typeof a === "object") return a; try { return JSON.parse(a || "{}") || {}; } catch { return {}; } };

// Workers AI لا يفهم رسائل role:"tool": نحوّل نتائج الأدوات إلى رسالة نصية.
function plainMessages(msgs) {
  return msgs.map((m) => {
    if (m.role === "tool") return { role: "user", content: "Tool result:\n" + m.content };
    if (m.role === "assistant" && m.tool_calls) return { role: "assistant", content: (m.content || "") + "\n[called " + m.tool_calls.map((t) => t.function.name + " " + t.function.arguments).join("; ") + "]" };
    return { role: m.role, content: m.content };
  });
}

export async function chatStep(p, c, msgs, tools, onDelta) {
  const { env } = c;
  let content = "";
  const calls = [];
  if (p.name === "workers") {
    const model = env.CF_AI_TOOL_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast", t0 = Date.now();
    const out = await c.aiRun(c.env, model, {
      messages: plainMessages(msgs), max_tokens: 1800, ...(tools ? { tools: tools.map((t) => t.function) } : {})
    });
    if (env.AI_METERED === "1") await recordUsage(env, Date.now(), "workers", { model, ms: Date.now() - t0 }, estTokens(msgs), estTokens(c.aiText(out) || (out && out.tool_calls) || ""));
    for (const t of (out && out.tool_calls) || []) calls.push({ id: "w" + calls.length, name: t.name || (t.function && t.function.name), args: parseArgs(t.arguments || (t.function && t.function.arguments)) });
    content = c.aiText(out) || "";
    if (!calls.length && content) onDelta(content);
    return { content, calls };
  }
  const ctl = new AbortController();
  let idle = setTimeout(() => ctl.abort(), 20000);
  const total = setTimeout(() => ctl.abort(), 90000);
  try {
    const extra = { stream: true, ...(tools ? { tools, tool_choice: "auto" } : {}) };
    const r = await stepFetch(env, p, c.cd, msgs, 1800, extra, c.fetchImpl, ctl.signal);
    const acc = [];
    const take = (list) => {
      (list || []).forEach((t, k) => {
        const i = Number.isInteger(t.index) ? t.index : k;
        const a = acc[i] || (acc[i] = { id: "", name: "", args: "" });
        if (t.id) a.id = t.id;
        if (t.function && t.function.name) a.name = t.function.name;
        if (t.function && t.function.arguments != null) a.args += typeof t.function.arguments === "string" ? t.function.arguments : JSON.stringify(t.function.arguments);
      });
    };
    if (/event-stream/.test(r.headers.get("content-type") || "") && r.body) {
      await readSse(r.body, (o) => {
        clearTimeout(idle); idle = setTimeout(() => ctl.abort(), 20000);
        const ch = o.choices && o.choices[0];
        if (!ch || !ch.delta) return;
        if (typeof ch.delta.content === "string" && ch.delta.content) { content += ch.delta.content; onDelta(ch.delta.content); }
        if (ch.delta.tool_calls) take(ch.delta.tool_calls);
      });
    } else {
      const j = await r.json();
      const m = j && j.choices && j.choices[0] && j.choices[0].message;
      if (m && typeof m.content === "string") { content = m.content; if (content && !(m.tool_calls && m.tool_calls.length)) onDelta(content); }
      if (m && m.tool_calls) take(m.tool_calls);
    }
    acc.filter((a) => a && a.name).forEach((a, k) => calls.push({ id: a.id || "c" + k, name: a.name, args: parseArgs(a.args) }));
    return { content, calls };
  } finally { clearTimeout(idle); clearTimeout(total); }
}

/* ---------- الحلقة ---------- */
// c: { env, messages, fetchImpl, emit, scope, expand, runChain, systemPrompt, sheetPrompt, parseItems, aiText, aiRun, providerChain, cd, reg, userId, lang, deadline }
// مرجع عام مجاني بلا مفتاح: ويكيبيديا الإنجليزية (بحث ثم ملخص أول مقالتين أو ثلاث)
export async function searchWeb(q, fetchImpl = fetch) {
  if (!q || !q.trim()) return [];
  const H = { "user-agent": "study-assistant/1.0", accept: "application/json" };
  const get = (u, ms = 5000) => Promise.race([fetchImpl(u, { headers: H }), new Promise((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);
  const host = /[\u0600-\u06ff]/.test(q) ? "https://ar.wikipedia.org" : "https://en.wikipedia.org";
  const r = await get(host + "/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=" + encodeURIComponent(q));
  if (!r.ok) return [];
  const titles = (((await r.json()).query || {}).search || []).map((x) => x.title).slice(0, 3);
  if (!titles.length) return [];
  const e = await get(host + "/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exchars=1200&format=json&titles=" + encodeURIComponent(titles.join("|")));
  if (!e.ok) return [];
  const pages = Object.values(((await e.json()).query || {}).pages || {});
  return titles.map((t) => pages.find((p) => p.title === t)).filter((p) => p && p.extract).map((p) => ({ title: p.title, text: clip(p.extract.replace(/\s+/g, " "), 1200) }));
}

export async function runAgent(c) {
  c.quizShown = c.quizShown || {};
  c.sheetShown = c.sheetShown || {};
  let last = new Error("no_provider");
  const tools = toolsFor(c.kmode), names = new Set(tools.map((t) => t.function.name));
  for (const p of c.providerChain(c.env)) {
    let shown = false;
    try {
      const msgs = c.messages.slice();
      for (let step = 0; step <= MAX_STEPS; step++) {
        // وكيل بطيء (مزوّد مزدحم): نتوقف ونجيب مباشرة بدل أن ينتظر الطالب دقائق
        if (c.deadline && Date.now() > c.deadline) throw new Error("agent_slow");
        let streamed = "";
        const res = await chatStep(p, c, msgs, step < MAX_STEPS ? tools : null, (d) => { streamed += d; shown = true; c.emit({ d }); });
        if (!res.calls.length) {
          if (!res.content.trim()) throw new Error(p.name + " empty");
          return { text: res.content, via: p.name, steps: step };
        }
        if (streamed) { c.emit({ reset: 1 }); shown = false; } // كلام قبل الأداة لا يبقى في الجواب
        const todo = res.calls.slice(0, 3);
        msgs.push({ role: "assistant", ...(res.content ? { content: res.content } : {}), tool_calls: todo.map((t) => ({ id: t.id, type: "function", function: { name: t.name, arguments: JSON.stringify(t.args) } })) });
        // الأدوات المستقلة تعمل معاً (أسرع)، والنتائج تعود للنموذج بترتيب طلبها
        const outs = await Promise.all(todo.map(async (t) => {
          if (!names.has(t.name)) return { out: "Unknown tool." };
          const what = clip(t.args.query || "", 80);
          c.emit({ step: { tool: t.name, what, state: "run" } });
          let r;
          try { r = await exec(t.name, t.args, c); } catch (e) { console.error("assistant tool", t.name, clip(e && e.message, 120)); r = { out: "The tool failed. Answer without it." }; }
          c.emit({ step: { tool: t.name, what: what || r.what || "", state: "done", n: r.n == null ? null : r.n } });
          return r;
        }));
        if (c.reg.size) c.emit({ sources: c.reg.cards() });
        // Groq المجاني: 8 آلاف كلمة في الدقيقة لكل الطلبات، فنتائج الأدوات أقصر عنده
        todo.forEach((t, k) => msgs.push({ role: "tool", tool_call_id: t.id, content: clip(outs[k].out, p.name === "groq" ? 4000 : 12000) }));
      }
      throw new Error("too_many_steps");
    } catch (e) {
      last = e;
      console.error("agent", p.name, String(e && e.message).slice(0, 120));
      if (shown) c.emit({ reset: 1 });
    }
  }
  throw last;
}
