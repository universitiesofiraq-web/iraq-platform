// functions/_lib/assistant_models.js — مزوّدو النماذج للمساعد الذكي (منقول من assistant.js في ميدكسا).
// الترتيب: Gemini ← Groq ← OpenRouter (لمن له مفتاح) ← Workers AI. كل نموذج بمحاولة ومهلة خاصة به، والمتعطل يُتخطى
// حتى وقته في كل الطلبات (جدول ai_cooldown) لأن نسخ الخادم قصيرة العمر فلا تتذكر وحدها.
// env.AI_METERED=1 (يضعه المعالج للمساعد المحسَّن ولمن له حد خاص): حدود المزوّدين اليومية وعدّ الاستهلاك (assistant_usage.js).
import { loadUsage, overCap, recordUsage, estTokens } from "./assistant_usage.js";

export function aiText(out) {
  if (!out) return "";
  if (typeof out === "string") return out.trim();
  if (typeof out.response === "string" && out.response.trim()) return out.response.trim();
  const c = out.choices && out.choices[0];
  if (c) { const t = (c.message && c.message.content) || c.text; if (typeof t === "string" && t.trim()) return t.trim(); }
  if (typeof out.output_text === "string" && out.output_text.trim()) return out.output_text.trim();
  if (Array.isArray(out.output)) {
    const parts = [];
    for (const it of out.output) if (it && it.type === "message" && Array.isArray(it.content)) for (const x of it.content) if (x && typeof x.text === "string") parts.push(x.text);
    if (parts.join("").trim()) return parts.join("").trim();
  }
  return "";
}

// مزوّدون بواجهة متوافقة مع OpenAI، كلها بخطط مجانية. المفاتيح أسرار في Cloudflare فقط.
const PROVIDERS = {
  gemini: { key: "GEMINI_API_KEY", model: "GEMINI_MODEL", def: "gemini-flash-latest", lite: "GEMINI_LITE_MODEL", liteDef: "gemini-flash-lite-latest", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions" },
  // Groq المجاني: gpt-oss-120b نحو 100 طلب في اليوم و8 آلاف كلمة في الدقيقة؛ عند 429 ننتقل إلى llama-3.3-70b-versatile
  groq: { key: "GROQ_API_KEY", model: "GROQ_MODEL", def: "openai/gpt-oss-120b", lite: "GROQ_FALLBACK_MODEL", liteDef: "llama-3.3-70b-versatile", url: "https://api.groq.com/openai/v1/chat/completions" },
  openrouter: { key: "OPENROUTER_API_KEY", model: "OPENROUTER_MODEL", def: "deepseek/deepseek-chat-v3-0324:free", url: "https://openrouter.ai/api/v1/chat/completions" }
};

export function providerChain(env) {
  const order = String(env.AI_PROVIDERS || "gemini,groq,openrouter,workers").split(",").map((s) => s.trim()).filter(Boolean);
  const out = [];
  // WORKERS_CHAT=0 (مقارنة النماذج فقط): Workers AI يبقى للبحث بالمعنى، ولا يجيب بدل النموذج المختبَر
  const chatWorkers = !!env.AI && String(env.WORKERS_CHAT == null ? "1" : env.WORKERS_CHAT) !== "0";
  for (const name of order) {
    if (name === "workers") { if (chatWorkers) out.push({ name: "workers" }); continue; }
    const p = PROVIDERS[name];
    if (p && env[p.key]) out.push({ name, url: p.url, key: env[p.key], model: env[p.model] || p.def, ...(p.lite ? { lite: env[p.lite] || p.liteDef } : {}) });
  }
  if (chatWorkers && !out.some((x) => x.name === "workers")) out.push({ name: "workers" });
  return out;
}

// نماذج Gemini 3: الحرارة الافتراضية 1.0، والتفكير يُحسب من حد الكلمات فنرفعه كي لا يُقطع الجواب
export function bodyFor(p, model, messages, maxTokens, env, extra = {}) {
  const gem = /^gemini/.test(p.name);
  return { model, messages, max_tokens: gem ? Math.max(maxTokens, 4096) : maxTokens, ...(gem ? {} : { temperature: 0.3 }), ...extraParams({ ...p, model }, env), ...extra };
}
// نماذج تفكّر قبل الجواب على Workers AI: تفكير أقل كي لا ينفد حد الكلمات قبل أن تكتب
export function workersParams(model, env = {}) {
  if (String(env.AI_REASONING || "") === "default") return {};
  if (/gemma-4/.test(model)) return { chat_template_kwargs: { enable_thinking: false } };
  if (/qwen3\.8/.test(model)) return { reasoning_effort: "low" };
  return {};
}
// Workers AI بلا مهلة قد يعلّق الجواب دقائق؛ 25 ثانية ثم ننتقل
export const aiRun = (env, model, input, ms = 25000) => {
  let t;
  input = { ...workersParams(model, env), ...input };
  const lim = Math.min(ms, Number(env.AI_TIMEOUT_MS) || ms);
  return Promise.race([env.AI.run(model, input), new Promise((_, bad) => { t = setTimeout(() => bad(new Error("workers timeout")), lim); })]).finally(() => clearTimeout(t));
};

// تفكير أقصر = جواب أسرع: لنماذج gpt-oss على Groq ونماذج Gemini فقط (يمكن إيقافه بـ AI_REASONING=default).
export function extraParams(p, env) {
  if (String(env.AI_REASONING || "") === "default") return {};
  if ((p.name === "groq" && /gpt-oss/.test(p.model)) || (p.name === "gemini" && /gemini/.test(p.model || ""))) return { reasoning_effort: env.AI_EFFORT === "medium" ? "medium" : "low" }; // طلب الشرح يفكّر أكثر
  return {};
}

export async function readSse(body, onData) {
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try { onData(JSON.parse(data)); } catch { /* سطر ناقص */ }
    }
  }
}
export function deltaOf(o) {
  if (!o || typeof o !== "object") return "";
  if (typeof o.response === "string") return o.response;
  if (o.type === "response.output_text.delta" && typeof o.delta === "string") return o.delta; // صيغة Responses (gpt-oss على Workers AI)
  const c = o.choices && o.choices[0];
  if (c && c.delta && typeof c.delta.content === "string") return c.delta.content;
  if (c && typeof c.text === "string") return c.text;
  return "";
}

/* ---------- Workers AI ---------- */
// بالترتيب. CF_AI_STRICT=1 (مقارنة النماذج فقط): النموذج المطلوب وحده، حتى لا يُنسب جواب نموذج احتياطي إليه.
// llama-3.1-8b-instruct-fp8 أوقفته Cloudflare (يرد 410)، فحلّ محله gpt-oss-20b
export const workersModels = (env) => (String(env.CF_AI_STRICT || "") === "1" ? [env.CF_AI_MODEL || "@cf/openai/gpt-oss-120b"]
  : [env.CF_AI_MODEL || "@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/openai/gpt-oss-20b"].filter((m, i, a) => a.indexOf(m) === i));
async function streamWorkers(p, env, messages, maxTokens, emit, info) {
  let text = "";
  const push = (d) => { if (d) { text += d; emit(d); } };
  const models = p.vision ? [env.CF_AI_VISION_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct"]
    : workersModels(env);
  let last = new Error("empty_response");
  for (const model of models) {
    try {
      let out; info.model = model;
      try { out = await aiRun(env, model, { messages, max_tokens: maxTokens, stream: true }, 15000); }
      catch { out = await aiRun(env, model, { messages, max_tokens: maxTokens }); } // نموذج لا يدعم البث: جواب كامل دفعة واحدة
      if (out && typeof out.getReader === "function") await readSse(out, (o) => push(deltaOf(o)));
      else push(aiText(out));
      if (text) return text;
    } catch (e) { last = e; if (text) throw e; }
  }
  throw last;
}

export const firstByteMs = (p, env) => Number(env.AI_FIRST_BYTE_MS) > 0 ? Number(env.AI_FIRST_BYTE_MS) : p.vision ? 40000 : p.name === "gemini" ? 30000 : 15000;
export async function streamModel(p, model, env, messages, maxTokens, fetchImpl, push, att) {
  const ctl = new AbortController(), t0 = Date.now();
  let idle = setTimeout(() => { att.why = "no first byte in " + Math.round((Date.now() - t0) / 1000) + "s"; ctl.abort(); }, firstByteMs(p, env));
  const total = setTimeout(() => { att.why = att.why || "over 120s"; ctl.abort(); }, 120000);
  let got = false;
  try {
    const r = await fetchImpl(p.url, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", authorization: "Bearer " + p.key }, body: JSON.stringify(bodyFor(p, model, messages, maxTokens, env, { stream: true })) });
    att.status = r.status; att.head = Date.now() - t0;
    if (!r.ok) { let why = ""; try { why = (await r.text()).replace(/\s+/g, " "); } catch { /* بلا نص */ } quotaHints(att, why); att.why = "HTTP " + r.status + (why ? " " + why.slice(0, 300) : ""); return ""; }
    let text = "";
    const take = (o) => {
      if (o && o.model && !att.served) att.served = String(o.model).slice(0, 60); // الاسم الذي أجاب فعلاً (مهم لـ «-latest»)
      if (o && o.error) { att.why = "stream error " + JSON.stringify(o.error).slice(0, 200); return; }
      const d = deltaOf(o);
      if (d) { if (!got) { got = true; att.first = Date.now() - t0; } text += d; push(d); }
      if (o && o.choices && o.choices[0] && o.choices[0].finish_reason) att.finish = o.choices[0].finish_reason;
      clearTimeout(idle); idle = setTimeout(() => { att.why = "stalled 30s"; ctl.abort(); }, 30000);
    };
    if (/event-stream/.test(r.headers.get("content-type") || "") && r.body) await readSse(r.body, take);
    else { const j = await r.json(); take(j); const t = aiText(j); if (t && !text) { text = t; push(t); att.first = Date.now() - t0; } }
    if (!text && !att.why) att.why = "empty" + (att.finish ? " (finish " + att.finish + ")" : "");
    return text;
  } catch (e) {
    if (!att.why) att.why = String(e && e.name === "AbortError" ? "aborted" : (e && e.message) || e).slice(0, 200);
    if (got) throw e; // انقطع بعد أن بدأ يكتب: يبدأ التالي من جديد
    return "";
  } finally { clearTimeout(idle); clearTimeout(total); att.ms = Date.now() - t0; }
}
/* تخطّي النموذج المتعطل في كل الطلبات (جدول ai_cooldown)، لأن نسخ الخادم قصيرة العمر فلا تتذكر وحدها:
   429 بحصة اليوم ← حتى بداية يوم Google (منتصف الليل بتوقيت المحيط الهادئ)، 429 بالدقيقة ← دقيقتان،
   لا يرسل أول كلمة في مهلته ← 10 دقائق، اسم نموذج غير موجود ← 6 ساعات، رفض آخر ← 10 دقائق، خطأ خادم ← دقيقة. */
// نص خطأ 429 كاملاً قبل قصّه: «PerDay» و«retry in 9h» يأتيان في آخره، فكان Flash يُجرَّب كل دقيقتين بعد نفاد حصته اليومية
export function quotaHints(att, body) {
  const b = String(body || "");
  if (/PerDay|per ?day|daily/i.test(b)) att.daily = true;
  const m = b.match(/retry in ([\d.]+)\s*(ms|s|m|h)\b/i) || b.match(/"retryDelay"\s*:\s*"([\d.]+)(s)"/i);
  if (m) att.retryMs = Math.round(parseFloat(m[1]) * ({ ms: 1, s: 1000, m: 60000, h: 3600000 })[m[2].toLowerCase()]);
}
export function cooldownFor(att, now) {
  const why = String(att.why || "");
  if (att.status === 429) {
    if (att.retryMs > 2 * 60000) return now + Math.min(att.retryMs, 24 * 3600000);
    if (att.daily || /per ?day|PerDay|daily/i.test(why)) { const d = new Date(now); const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8); return next > now ? next : next + 86400000; }
    return now + 2 * 60000;
  }
  if (/no first byte/.test(why)) return now + 10 * 60000;
  if (att.status === 404) return now + 6 * 3600000;
  if (att.status === 400 || att.status === 401 || att.status === 403) return now + 10 * 60000;
  if (att.status >= 500) return now + 60000;
  return 0;
}
export async function loadCooldown(env, now) {
  const m = new Map();
  try { for (const r of (await env.DB.prepare("SELECT k, until, why FROM ai_cooldown WHERE until > ?").bind(now).all()).results || []) m.set(r.k, r); } catch { /* الجدول لم يُنشأ بعد */ }
  return m;
}
async function saveCooldown(env, k, until, why) {
  try { await env.DB.prepare("INSERT OR REPLACE INTO ai_cooldown(k, until, why) VALUES(?,?,?)").bind(k, until, String(why || "").slice(0, 200)).run(); } catch { /* لا شيء */ }
}
async function streamOne(p, env, messages, maxTokens, fetchImpl, emit, info) {
  if (p.name === "workers") { const a = { model: "workers" }; info.attempts.push(a); const t0 = Date.now(); try { const t = await streamWorkers(p, env, messages, maxTokens, emit, info); a.model = info.model; a.ms = Date.now() - t0; return t; } catch (e) { a.why = String(e && e.message || e).slice(0, 120); a.ms = Date.now() - t0; throw e; } }
  // تحية أو كلام قصير: النموذج الخفيف أولاً (أسرع بكثير، وحصته أكبر)، ويبقى الأقوى للشرح
  // قياس ميدكسا (22 ديسمبر): Flash تأخرت أول كلمة فيه 13 إلى 30 ثانية وأكثر، وFlash-Lite بين نصف ثانية و8 ثوانٍ بأجوبة جيدة.
  // فالنص يذهب إلى Lite أولاً، والصورة إلى Flash أولاً (أدق في قراءة الصور، 16 ثانية في الفحص). GEMINI_ORDER=main يعيد Flash أولاً.
  const liteFirst = p.name === "gemini" ? (String(env.GEMINI_ORDER || "") === "main" ? info.fast : !p.vision) : info.fast;
  const models = (liteFirst ? [p.lite, p.model] : [p.model, p.lite]).filter((m, i, a) => m && a.indexOf(m) === i);
  const cd = info.cd || new Map();
  for (const m of models) {
    const key = p.name + "|" + m, c = cd.get(key);
    if (c) { info.attempts.push({ model: m, why: "skipped until " + new Date(c.until).toISOString().slice(11, 16) + " UTC: " + (c.why || "") }); continue; }
    const att = { model: m }; info.attempts.push(att);
    const text = await streamModel(p, m, env, messages, maxTokens, fetchImpl, emit, att);
    if (!(text && text.trim())) { const until = p.vision && att.status === 400 ? 0 : cooldownFor(att, Date.now()); /* صورة طالب واحد غير صالحة لا توقف النموذج عن الجميع */ if (until) { cd.set(key, { until, why: attLine(att) }); await saveCooldown(env, key, until, attLine(att)); } }
    if (text && text.trim()) { info.model = att.served || m; if (att.finish === "length") info.cut = true; return text; }
  }
  return "";
}
const attLine = (a) => [a.model, a.status ? "HTTP " + a.status : null, a.head != null ? "head " + a.head + "ms" : null, a.first != null ? "first " + a.first + "ms" : null, a.why].filter(Boolean).join(" · ");

// يجرّب المزوّدين بالترتيب. إن انقطع مزوّد بعد أن بدأ يكتب نرسل reset ونبدأ من جديد مع التالي.
// مزوّدون يفهمون الصور: Gemini، ونماذج Groq البصرية، وWorkers AI (llama-4-scout).
export function visionCapable(p) {
  if (p.name === "gemini" || p.name === "workers") return true;
  if (p.name === "groq") return /llama-4|vision|scout|maverick/i.test(p.model);
  return false;
}

async function chainOnce(env, messages, maxTokens, fetchImpl, emit, reset, { vision, fast, cd, attempts }) {
  const metered = env.AI_METERED === "1" && !!env.DB, usage = metered ? await loadUsage(env, Date.now()) : null, tin = metered ? estTokens(messages) : 0;
  const note = async (name, list, out) => { if (metered) for (const a of list) await recordUsage(env, Date.now(), name, a, tin, a === list[list.length - 1] ? estTokens(out) : 0); };
  let last = new Error(vision ? "no_vision_provider" : "no_provider");
  for (const p0 of providerChain(env)) {
    if (vision && !visionCapable(p0)) continue;
    const p = vision ? { ...p0, vision: true } : p0;
    const capped = metered && overCap(env, p.name, usage);
    if (capped) { attempts.push({ provider: p.name, model: p.model || p.name, why: "skipped: " + capped }); continue; }
    let started = false, out = ""; const info = { attempts: [], cd, fast: fast && !vision };
    try {
      const text = await streamOne(p, env, messages, maxTokens, fetchImpl, (d) => { started = true; out += d; emit(d); }, info);
      await note(p.name, info.attempts, text || out);
      attempts.push(...info.attempts.map((a) => ({ provider: p.name, ...a })));
      if (text && text.trim()) return { text, via: p.name, model: info.model || null, cut: !!info.cut, fails: attempts.slice(0, -1).map((a) => a.provider + ": " + attLine(a)), attempts };
      last = new Error(p.name + " empty");
    } catch (e) { await note(p.name, info.attempts, ""); attempts.push(...info.attempts.map((a) => ({ provider: p.name, ...a }))); last = e; console.error("assistant stream", p.name, String(e && e.message).slice(0, 120)); }
    if (started) reset();
  }
  last.attempts = attempts;
  throw last;
}

// كل النماذج متوقفة بسبب عطل عابر (5xx أو بطء)؟ محاولة أخيرة بها بدل رفض الطالب؛ ما نفدت حصته أو رُفض مفتاحه يبقى متوقفاً
export async function streamChain(env, messages, maxTokens, fetchImpl, emit, reset, { vision = false, fast = false } = {}) {
  const cd = env.DB ? await loadCooldown(env, Date.now()) : new Map(), attempts = [], o = { vision, fast, cd, attempts };
  try { return await chainOnce(env, messages, maxTokens, fetchImpl, emit, reset, o); } catch (e) {
    if (!attempts.length || !attempts.every((a) => /^skipped/.test(a.why || ""))) throw e; // skipped: daily cap يبقى متوقفاً
    let freed = 0;
    for (const [k, c] of cd) if (/HTTP 5\d\d|no first byte/.test(c.why || "")) { cd.delete(k); freed++; }
    if (!freed) throw e;
    return chainOnce(env, messages, maxTokens, fetchImpl, emit, reset, o);
  }
}

// جواب كامل دفعة واحدة (اختبار، بطاقات، ورقة): السلسلة والتخطي نفسهما
export const runChain = (env, messages, maxTokens, fetchImpl = fetch) => streamChain(env, messages, maxTokens, fetchImpl, () => {}, () => {});

// طلب واحد لخطوة من خطوات الأدوات: النموذج الخفيف أولاً، مع التخطي والتسجيل نفسيهما
export async function stepFetch(env, p, cd, messages, maxTokens, extra, fetchImpl, signal) {
  const models = (p.name === "gemini" && String(env.GEMINI_ORDER || "") !== "main" ? [p.lite, p.model] : [p.model, p.lite]).filter((m, i, a) => m && a.indexOf(m) === i);
  let last = new Error(p.name + " cooling");
  for (const m of models) {
    const key = p.name + "|" + m;
    if (cd.has(key)) continue;
    const t0 = Date.now();
    const r = await fetchImpl(p.url, { method: "POST", signal, headers: { "content-type": "application/json", authorization: "Bearer " + p.key }, body: JSON.stringify(bodyFor(p, m, messages, maxTokens, env, extra)) });
    if (env.AI_METERED === "1") await recordUsage(env, Date.now(), p.name, { model: m, status: r.status, ms: Date.now() - t0, ...(r.ok ? {} : { why: "HTTP " + r.status }) }, estTokens(messages), 0); // خطوة أدوات: الخرج لا يُعرف قبل قراءته
    if (r.ok) return r;
    const att = { model: m, status: r.status }; let why = "";
    try { why = await r.text(); } catch { /* بلا نص */ }
    quotaHints(att, why); att.why = "HTTP " + r.status;
    const until = r.status === 400 ? 0 : cooldownFor(att, Date.now()); // 400 هنا قد يكون من صيغة الأدوات لا من النموذج
    if (until) { cd.set(key, { until, why: att.why }); await saveCooldown(env, key, until, att.why); }
    last = new Error(p.name + " " + r.status);
  }
  throw last;
}
