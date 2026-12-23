// functions/_lib/assistant_usage.js — حدود يومية ومراقبة لكل مزوّد (ميزانية صفر). منقول من ميدكسا.
// الحصص المجانية: Workers AI ‏10,000 neuron يومياً (تتجدد 00:00 UTC)، وGemini وGroq حدود يومية لكل نموذج.
// نتوقف قبل الحد بهامش، فلا فاتورة ولا انتظار لطلب سيُرفض. الجدول ai_usage أعداد فقط: لا طالب ولا سؤال.
export const dayUTC = (now) => new Date(now).toISOString().slice(0, 10);

// neurons لكل مليون كلمة (دخل، خرج) من صفحة أسعار Workers AI
const NEURONS = { "@cf/openai/gpt-oss-120b": [31818, 68182], "@cf/openai/gpt-oss-20b": [18182, 27273], "@cf/meta/llama-3.3-70b-instruct-fp8-fast": [26668, 204805], "@cf/meta/llama-4-scout-17b-16e-instruct": [24545, 77273], "@cf/meta/llama-3.1-8b-instruct-fp8": [13778, 26128], "@cf/meta/llama-3.1-8b-instruct-fp8-fast": [4119, 34868], "@cf/qwen/qwen3-30b-a3b-fp8": [4625, 30475], "@cf/google/gemma-4-26b-a4b-it": [9091, 27273], "@cf/qwen/qwen3.8-27b": [40909, 290909] };
export const neuronsFor = (model, tin, tout) => { const r = NEURONS[model] || [31818, 204805]; return (tin * r[0] + tout * r[1]) / 1e6; }; // نموذج غير معروف: الأغلى احتياطاً
export const estTokens = (x) => Math.ceil(String(typeof x === "string" ? x : JSON.stringify(x || "")).length / 4);

export function dailyCap(env, provider) {
  const n = (k, d) => (env[k] != null && env[k] !== "" && Number(env[k]) >= 0 ? Number(env[k]) : d);
  if (provider === "workers") return { neurons: n("WORKERS_AI_DAILY_NEURONS", 7000) }; // يبقى نحو 3000 للبحث بالمعنى وقراءة الملفات
  if (provider === "gemini") return { requests: n("GEMINI_DAILY_CAP", 450) };
  if (provider === "groq") return { requests: n("GROQ_DAILY_CAP", 90) };
  return { requests: n(provider.toUpperCase() + "_DAILY_CAP", 50) };
}
export async function loadUsage(env, now) {
  const m = new Map();
  try { for (const r of (await env.DB.prepare("SELECT provider, SUM(requests) AS requests, SUM(errors) AS errors, SUM(neurons) AS neurons, SUM(ms_total) AS ms FROM ai_usage WHERE day = ? GROUP BY provider").bind(dayUTC(now)).all()).results || []) m.set(r.provider, r); } catch { /* الجدول لم يُنشأ بعد */ }
  return m;
}
export function overCap(env, provider, usage) {
  const u = usage.get(provider), cap = dailyCap(env, provider);
  if (cap.requests != null && (u ? u.requests : 0) >= cap.requests) return "daily cap " + (u ? u.requests : 0) + "/" + cap.requests + " requests";
  if (cap.neurons != null && (u ? u.neurons : 0) >= cap.neurons) return "daily cap " + Math.round(u ? u.neurons : 0) + "/" + cap.neurons + " neurons";
  return false;
}
export async function recordUsage(env, now, provider, a, tin, tout) {
  if (!env.DB || !a || !a.model || /^skipped/.test(a.why || "")) return;
  const ok = !a.why && (a.status == null || a.status === 200);
  const model = a.served || a.model, neurons = provider === "workers" ? neuronsFor(model, tin, ok ? tout : 0) : 0;
  try {
    await env.DB.prepare("INSERT INTO ai_usage (day, provider, model, requests, errors, ms_total, tokens_in, tokens_out, neurons) VALUES (?,?,?,1,?,?,?,?,?) ON CONFLICT(day, provider, model) DO UPDATE SET requests = requests + 1, errors = errors + excluded.errors, ms_total = ms_total + excluded.ms_total, tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out, neurons = neurons + excluded.neurons")
      .bind(dayUTC(now), provider, String(model).slice(0, 80), ok ? 0 : 1, Math.round(a.ms || 0), tin, ok ? tout : 0, neurons).run();
  } catch { /* الجدول لم يُنشأ بعد */ }
}
// كل المزوّدين انتهت حصتهم أو في انتظار تجددها: رسالة واضحة بدل «حاول بعد قليل»
export const quotaGone = (attempts) => Array.isArray(attempts) && attempts.length > 0 && attempts.every((a) => /^skipped|daily cap|429/.test(String(a.why || "") + (a.status === 429 ? " 429" : "")));
