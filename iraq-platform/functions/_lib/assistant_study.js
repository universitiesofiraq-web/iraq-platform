// functions/_lib/assistant_study.js — نقاط ضعف الطالب (أسئلة أخطأ فيها) وتقييم الأجوبة.
//   GET  /api/assistant/mistakes[?course=&limit=]   → أسئلة لم تُتقن بعد (الأكثر خطأً أولاً)
//   POST /api/assistant/mistakes {item, file?, course?, right}  → right=false يسجّل خطأ، right=true يسجّل إجابة صحيحة في المراجعة
//        (إجابتان صحيحتان متتاليتان في المراجعة ← «أُتقن» ولا يعود)
//   PATCH /api/assistant/conversations/<id>/messages/<mid> {rating: 1|-1|0}  → تقييم جواب في محادثتي
// كل طالب يرى بياناته فقط، وتُحذف مع حسابه.

import { sameOriginOrAbsent } from "./origin.js";

const clip = (s, n) => String(s == null ? "" : s).slice(0, n);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (error, status, message) => json({ ok: false, error, message }, status);
const MAX_ROWS = 300;

export const qkeyOf = (q) => {
  const s = String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
  let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + ":" + s.length;
};
// سؤال اختيار من متعدد صالح فقط (النص كما جاء من النموذج، بحدود)
export function cleanItem(it) {
  if (!it || typeof it !== "object") return null;
  const q = clip(it.q, 600).trim();
  const options = Array.isArray(it.options) ? it.options.slice(0, 6).map((o) => clip(o, 300).trim()) : [];
  const correct = Number(it.correct);
  if (!q || options.length < 2 || options.some((o) => !o) || !Number.isInteger(correct) || correct < 0 || correct >= options.length) return null;
  const page = Number.isInteger(it.page) && it.page > 0 && it.page < 5000 ? it.page : null;
  return { q, options, correct, why: clip(it.why, 600), page };
}

export async function listMistakes(env, userId, { course = null, limit = 10 } = {}) {
  let sql = "SELECT id, item, file, course, misses FROM ai_mistakes WHERE user_id = ? AND resolved = 0";
  const args = [String(userId)];
  if (course) { sql += " AND course = ?"; args.push(course); }
  const rows = (await env.DB.prepare(sql + " ORDER BY misses DESC, updated_at ASC LIMIT ?").bind(...args, Math.max(1, Math.min(20, limit))).all()).results || [];
  return rows.map((r) => { let it = null; try { it = JSON.parse(r.item); } catch { /* تالف */ } return it ? { mid: r.id, ...it, file: r.file, course: r.course, misses: r.misses } : null; }).filter(Boolean);
}
export async function countMistakes(env, userId) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_mistakes WHERE user_id = ? AND resolved = 0").bind(String(userId)).first();
  return Number((r && r.n) || 0);
}

export async function handleStudy(p, req, env, user, now) {
  const uid = String(user.id), sameOrigin = () => sameOriginOrAbsent(req);
  const readBody = async () => { try { const t = await req.text(); if (t.length > 20000) return {}; const b = JSON.parse(t); return b && typeof b === "object" ? b : {}; } catch { return {}; } };
  try {
    if (p === "/api/assistant/mistakes") {
      if (req.method === "GET") {
        const u = new URL(req.url);
        const course = clip(u.searchParams.get("course"), 80).trim() || null;
        const items = await listMistakes(env, uid, { course, limit: Number(u.searchParams.get("limit")) || 10 });
        return json({ ok: true, items, total: await countMistakes(env, uid) });
      }
      if (req.method !== "POST") return fail("not_found", 404);
      if (!sameOrigin()) return fail("forbidden", 403);
      const b = await readBody();
      const it = cleanItem(b.item);
      if (!it) return fail("bad_item", 400, "سؤال غير صالح.");
      const key = qkeyOf(it.q);
      if (b.right === true) {
        // إجابة صحيحة: تُحتسب فقط لسؤال مسجّل؛ إجابتان صحيحتان ← أُتقن
        await env.DB.prepare("UPDATE ai_mistakes SET rights = rights + 1, resolved = CASE WHEN rights + 1 >= 2 THEN 1 ELSE 0 END, updated_at = ? WHERE user_id = ? AND qkey = ?").bind(now, uid, key).run();
      } else {
        await env.DB.prepare("INSERT INTO ai_mistakes(user_id, qkey, item, file, course, misses, rights, resolved, created_at, updated_at) VALUES(?,?,?,?,?,1,0,0,?,?) ON CONFLICT(user_id, qkey) DO UPDATE SET misses = misses + 1, rights = 0, resolved = 0, item = excluded.item, updated_at = excluded.updated_at")
          .bind(uid, key, JSON.stringify(it), clip(b.file, 300) || null, clip(b.course, 80) || null, now, now).run();
        // سقف لكل طالب: نحذف الأقدم مما أُتقن ثم الأقدم عموماً
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_mistakes WHERE user_id = ?").bind(uid).first();
        if (Number(n && n.n) > MAX_ROWS) await env.DB.prepare("DELETE FROM ai_mistakes WHERE id IN (SELECT id FROM ai_mistakes WHERE user_id = ? ORDER BY resolved DESC, updated_at ASC LIMIT ?)").bind(uid, Number(n.n) - MAX_ROWS).run();
      }
      return json({ ok: true, total: await countMistakes(env, uid) });
    }
    const m = /^\/api\/assistant\/conversations\/([A-Za-z0-9-]{8,40})\/messages\/([A-Za-z0-9-]{8,40})$/.exec(p);
    if (m) {
      if (req.method !== "PATCH") return fail("not_found", 404);
      if (!sameOrigin()) return fail("forbidden", 403);
      const b = await readBody();
      const rating = [1, -1, 0].includes(b.rating) ? b.rating : null;
      if (rating === null) return fail("bad_rating", 400);
      const r = await env.DB.prepare("UPDATE ai_messages SET rating = ? WHERE id = ? AND conversation_id = ? AND user_id = ? AND role = 'assistant'").bind(rating || null, m[2], m[1], uid).run();
      if (r && r.meta && r.meta.changes === 0) return fail("not_found", 404);
      return json({ ok: true });
    }
    return null;
  } catch { return fail("not_ready", 503, "الخدمة غير جاهزة بعد."); }
}
