// functions/_lib/username.js — اسم المستخدم (@الاسم): فريد لكل حساب، يختاره الطالب ويغيّره.
//   GET  /api/profile/username            {username, change_at, suggestions[]}
//   GET  /api/profile/username?check=ali  {name, free, error?}
//   POST /api/profile/username            {name}
// ليس اسم الدخول ولا بديلاً عنه. يراه من سجّل الدخول فقط (دليل الرسائل الخاصة). جدول usernames من migrations/0043.
import { sameOriginOrAbsent } from "./origin.js";
import { isGlobalAdmin } from "./scope.js";
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const DAY = 864e5;
export const RULES = { min: 3, max: 20, wait: 7 * DAY, grace: 15 * 60000, hold: 30 * DAY };
// أسماء توحي بصفة رسمية: للمشرف العام فقط
const OFFICIAL = /^(?:.*(?:dofat|dufat|medixa|admin|support|official|moderator).*|(?:root|system|staff|help|info|team|bot|assistant|teacher|professor|doctor|university|college|dean|iraq|null|undefined|me|user|users|student|students|guest|anonymous|rep)\d*)$/;

export const normalize = (v) => String(v == null ? "" : v).trim().replace(/^@+/, "").toLowerCase();
export function problem(name, admin) {
  if (name.length < RULES.min) return "short";
  if (name.length > RULES.max) return "long";
  if (!/^[a-z0-9._]+$/.test(name)) return "chars";
  if (!/^[a-z]/.test(name)) return "start";
  if (/[._]{2}|[._]$/.test(name)) return "dots";
  if (!admin && OFFICIAL.test(name.replace(/[._]/g, ""))) return "reserved";
  return "";
}

const one = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).first();
async function free(env, me, name, now) {
  const row = await one(env, "SELECT user_id, released_at FROM usernames WHERE name = ?", name);
  if (row && row.user_id !== me.id && (row.released_at == null || row.released_at > now - RULES.hold)) return false;
  // اسم دخول حساب آخر (google_sub = "pw:<الاسم>") لا يُنتحل
  return !(await one(env, "SELECT 1 AS x FROM users WHERE google_sub = ? AND id <> ?", "pw:" + name, me.id));
}
// اقتراحات من الاسم اللاتيني في الحساب، ومن رقم الحساب إن كان الاسم بغير اللاتينية أو كانت كلها مأخوذة
export function ideas(fullName, id) {
  const w = String(fullName || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const first = w[0] || "", last = w.length > 1 ? w[w.length - 1] : "", num = String(id || "").replace(/\D/g, "").slice(0, 8);
  const list = first ? [last && first + "." + last, last && first + "_" + last, last && first + last.charAt(0), last && first.charAt(0) + last, first, num && first.slice(0, 12) + num] : [num && "st" + num, num && "st." + num];
  return [...new Set(list.filter(Boolean).map((s) => s.slice(0, RULES.max).replace(/[._]+$/, "")))].filter((s) => !problem(s));
}

export async function handleUsername(req, env, me, now) {
  const url = new URL(req.url);
  try {
    const admin = await isGlobalAdmin(me, env);
    const cur = await one(env, "SELECT name, created_at FROM usernames WHERE user_id = ? AND released_at IS NULL", me.id);
    const wait = cur && now - cur.created_at > RULES.grace ? cur.created_at + RULES.wait : 0; // دقائق السماح لتصحيح خطأ الكتابة
    const changeAt = wait > now ? wait : 0;
    if (req.method === "GET") {
      if (url.searchParams.has("check")) {
        const name = normalize(url.searchParams.get("check")), bad = problem(name, admin);
        return json(bad ? { ok: true, name, free: false, error: bad } : { ok: true, name, free: (cur && cur.name === name) || await free(env, me, name, now) });
      }
      const suggestions = [];
      if (!cur) {
        for (const s of ideas(me.name, me.id)) { if (suggestions.length < 3 && await free(env, me, s, now)) suggestions.push(s); }
      }
      return json({ ok: true, username: cur ? cur.name : "", change_at: changeAt, suggestions });
    }
    if (req.method !== "POST") return json({ ok: false, error: "not_found" }, 404);
    if (!sameOriginOrAbsent(req)) return json({ ok: false, error: "forbidden" }, 403);
    let b = null;
    try { b = await req.json(); } catch { /* فارغ */ }
    if (!b || typeof b.name !== "string") return json({ ok: false, error: "bad_request" }, 400);
    const name = normalize(b.name), bad = problem(name, admin);
    if (bad) return json({ ok: false, error: bad }, 400);
    if (cur && cur.name === name) return json({ ok: true, username: name, change_at: changeAt });
    if (changeAt) return json({ ok: false, error: "wait", change_at: changeAt }, 429);
    if (!await free(env, me, name, now)) return json({ ok: false, error: "taken" }, 409);
    // الاسم السابق يبقى محجوزاً لصاحبه 30 يوماً؛ وما صُحّح خلال دقائق السماح يُحذف. كلها في دفعة واحدة:
    // إن سبقه غيره إلى الاسم يفشل الإدراج (مفتاح أساسي) فلا يتغير شيء.
    const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
    const batch = [q("DELETE FROM usernames WHERE name = ? AND released_at IS NOT NULL AND (user_id = ? OR released_at <= ?)", name, me.id, now - RULES.hold)];
    if (cur) batch.push(now - cur.created_at <= RULES.grace ? q("DELETE FROM usernames WHERE name = ? AND user_id = ?", cur.name, me.id) : q("UPDATE usernames SET released_at = ? WHERE name = ? AND user_id = ?", now, cur.name, me.id));
    batch.push(q("INSERT INTO usernames (name, user_id, created_at) VALUES (?, ?, ?)", name, me.id, now));
    try { await env.DB.batch(batch); }
    catch (e) { if (/unique|constraint/i.test(String(e && e.message))) return json({ ok: false, error: "taken" }, 409); throw e; }
    return json({ ok: true, username: name, change_at: 0 });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return json({ ok: false, error: "not_migrated" }, 503);
    console.error("username", String(e && e.message).slice(0, 200));
    return json({ ok: false, error: "server" }, 500);
  }
}

// للدليل: من يبدأ اسمه بـq، وأسماء مجموعة حسابات. أي خطأ (جدول غير مطبَّق) = بلا أسماء.
export async function usernameIds(env, q) {
  const n = normalize(q);
  if (!/^[a-z0-9._]{2,20}$/.test(n)) return [];
  try { return ((await env.DB.prepare("SELECT user_id FROM usernames WHERE released_at IS NULL AND substr(name, 1, ?) = ? LIMIT 50").bind(n.length, n).all()).results || []).map((r) => r.user_id); } catch { return []; }
}
export async function usernamesOf(env, ids) {
  if (!ids.length) return {};
  try {
    const out = {};
    for (let i = 0; i < ids.length; i += 50) {
      const part = ids.slice(i, i + 50);
      for (const r of (await env.DB.prepare("SELECT user_id, name FROM usernames WHERE released_at IS NULL AND user_id IN (" + part.map(() => "?").join(",") + ")").bind(...part).all()).results || []) out[r.user_id] = r.name;
    }
    return out;
  } catch { return {}; }
}
