// functions/_lib/call.js — إشارة المكالمات بين شخصين (WebRTC). لا يمرّ صوت ولا صورة من الخادم.
//   POST /api/call/start  {peer, video, offer}  يبدأ الرنين ويعيد {id}
//   GET  /api/call/incoming                     المكالمة التي ترنّ لي الآن (مع العرض) أو null
//   POST /api/call/answer {id, answer}          الرد (المطلوب فقط)
//   GET  /api/call/state?id=                    {state, answer} لطرفي المكالمة
//   POST /api/call/end    {id}                  رفض أو إنهاء (أي من الطرفين)
// من يستطيع الاتصال: من ردّ عليه الطرف الآخر في الخاص من قبل (لا رنين من غريب)، وغير المحظور. 20 اتصالاً في الساعة.
import { currentUser } from "./auth.js";
import { bump, userScope, pairRef, newId, isQuiet } from "./msgcore.js";
import { notify } from "./push.js";
import { sameOriginOrAbsent } from "./origin.js";
import { shortName } from "./msgaccess.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});
const fail = (error, status) => json({ ok: false, error }, status);
export const RING_MS = 45000, PER_HOUR = 20, MAX_SDP = 30000;
const sdp = (v) => (typeof v === "string" && v.length <= MAX_SDP && v.startsWith("v=0") ? v : null);
const nameOf = async (db, id) => shortName(((await db.prepare("SELECT COALESCE(NULLIF(a.display_name,''), u.name) AS name FROM users u LEFT JOIN user_avatars a ON a.user_id=u.id WHERE u.id=?").bind(id).first()) || {}).name);
const blocked = async (db, a, b) => !!(await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1)").bind(a, b).first());

export async function handleCall(req, env, opts = {}) {
  const url = new URL(req.url);
  const m = /^\/api\/call\/(start|incoming|answer|state|end)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  if (env.DM_ENABLED === "0") return fail("not_found", 404);
  if (!env.DB) return fail("not_configured", 503);
  const op = m[1], get = op === "incoming" || op === "state";
  if (get !== (req.method === "GET")) return fail("not_found", 404);
  const now = (opts.now || Date.now)();
  const me = await (opts.currentUser || currentUser)(req, env, now);
  if (!me) return fail("unauthorized", 401);
  const db = env.DB;
  let b = {};
  if (!get) {
    if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
    try { b = (await req.json()) || {}; } catch { return fail("bad_request", 400); }
  }
  try {
    if (op === "incoming") {
      const c = await db.prepare("SELECT id, caller_id, video, offer FROM dm_calls WHERE callee_id=? AND state='ringing' AND created_at>? ORDER BY created_at DESC LIMIT 1").bind(me.id, now - RING_MS).first();
      if (!c || (await blocked(db, me.id, c.caller_id))) return json({ ok: true, call: null });
      return json({ ok: true, call: { id: c.id, peer: c.caller_id, name: await nameOf(db, c.caller_id), video: !!c.video, offer: c.offer } });
    }
    if (op === "start") {
      const peer = Number(b.peer), offer = sdp(b.offer);
      if (!Number.isSafeInteger(peer) || peer <= 0 || peer === me.id || !offer) return fail("bad_request", 400);
      if (!(await db.prepare("SELECT 1 AS x FROM users WHERE id=? AND active=1").bind(peer).first())) return fail("not_found", 404);
      if (await blocked(db, me.id, peer)) return fail("cant_message", 403);
      const [a, c] = pairRef(me.id, peer).split("-").map(Number);
      if (!(await db.prepare("SELECT 1 AS x FROM dm_messages WHERE a_id=? AND b_id=? AND sender_id=? LIMIT 1").bind(a, c, peer).first())) return fail("no_reply_yet", 403);
      const n = await db.prepare("SELECT COUNT(*) AS n FROM dm_calls WHERE caller_id=? AND created_at>?").bind(me.id, now - 3600000).first();
      if (n.n >= PER_HOUR) return fail("slow_down", 429);
      await db.prepare("DELETE FROM dm_calls WHERE created_at<?").bind(now - 86400000).run();
      // مكالمة سابقة لم تُغلق (أُغلقت الصفحة): تنتهي الآن
      await db.prepare("UPDATE dm_calls SET state='ended', offer=NULL, answer=NULL WHERE caller_id=? AND state<>'ended'").bind(me.id).run();
      const id = newId(), video = b.video ? 1 : 0;
      await db.prepare("INSERT INTO dm_calls(id,caller_id,callee_id,video,state,offer,created_at) VALUES(?,?,?,?,'ringing',?,?)").bind(id, me.id, peer, video, offer, now).run();
      await bump(env, userScope(peer)); // يوقظ صفحة الدردشة عند المطلوب
      if (!(await isQuiet(env, peer, me.id))) {
        const task = (async () => notify(env, { kind: "message", title: video ? "اتصال مرئي" : "اتصال صوتي", body: (await nameOf(db, me.id)) + " يتصل بك الآن", url: "dm.html?u=" + me.id, tag: "call-" + me.id, audience: { user_ids: [peer] } }))().catch(() => null);
        if (opts.waitUntil) opts.waitUntil(task); else await task;
      }
      return json({ ok: true, id }, 201);
    }
    const id = String((get ? url.searchParams.get("id") : b.id) || "");
    const c = /^[0-9a-f]{32}$/.test(id) ? await db.prepare("SELECT caller_id, callee_id, state, answer, created_at FROM dm_calls WHERE id=?").bind(id).first() : null;
    if (!c || (c.caller_id !== me.id && c.callee_id !== me.id)) return fail("not_found", 404);
    const state = c.state === "ringing" && c.created_at <= now - RING_MS ? "ended" : c.state;
    if (op === "state") return json({ ok: true, state, answer: c.caller_id === me.id ? c.answer : null });
    if (op === "answer") {
      const answer = sdp(b.answer);
      if (c.callee_id !== me.id || !answer) return fail("bad_request", 400);
      const r = state === "ringing" ? await db.prepare("UPDATE dm_calls SET state='active', answer=? WHERE id=? AND state='ringing'").bind(answer, id).run() : null;
      return r && r.meta && r.meta.changes === 1 ? json({ ok: true }) : fail("ended", 409); // رُدّ عليها من جهاز آخر أو انتهت
    }
    await db.prepare("UPDATE dm_calls SET state='ended', offer=NULL, answer=NULL WHERE id=?").bind(id).run();
    return json({ ok: true });
  } catch (e) {
    console.error("call", String(e && e.message).slice(0, 200));
    return fail("server", 500);
  }
}
