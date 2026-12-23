// functions/_lib/msg.js — التحديث الفوري للدردشة والرسائل الخاصة (انتظار طويل، بلا WebSocket).
//   GET  /api/msg/wait?room=ID | ?peer=ID [&v=..&inbox=..&ty=..]  يبقى معلّقاً حتى 20 ثانية ويعود فور حدوث تغيير: {v, inbox, typing[], typers[], online?}
//        v = إصدار المحادثة، inbox = إصدار قائمة محادثاتي. العميل يجلب الرسائل نفسها من /api/group-chat/messages و/api/dm/messages.
//   POST /api/msg/typing {room} | {peer}      «يكتب الآن» لمدة 7 ثوانٍ
//   GET  /api/msg/unread                      {chat, dm} غير المقروء في مجموعاتي ومحادثاتي (حتى 100 لكل منهما)، لعدّاد القائمة
//   GET|POST /api/msg/reports                 بلاغات الرسائل الخاصة، للمشرف العام وحده (msgreports.js)
//   /api/msgx/...                             الصور والصوت والتفاعلات (msgx.js)
// الكلفة: كل دورة تقرأ صفّين من msg_ver وصفوف «يكتب الآن» بالمفتاح فقط، ولا تلمس جداول الرسائل. حد الخطة المجانية 50 استعلاماً لكل طلب.
// العزل: المجموعة والخاص عبر msgaccess.js، والمحظور لا يرى كتابة ولا حضوراً.
import { currentUser } from "./auth.js";
import { listReports, actOnReport } from "./msgreports.js";
import { roomOk, dmOk, blockedPair, idOf, shortName } from "./msgaccess.js";
import { isGlobalAdmin } from "./scope.js";
import { sameOriginOrFetchSite } from "./origin.js";
import { handleMsgx } from "./msgx.js";
import { roomScope, dmScope, userScope } from "./msgcore.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});
const fail = (error, status) => json({ ok: false, error }, status);
const TYPING_MS = 7000, WAIT_MS = 20000, POLL_MS = 1400;
const ONLINE_MS = 90000, PRESENCE_EVERY = 60000;

export async function handleMsg(req, env, opts = {}) {
  const url = new URL(req.url);
  const m = /^\/api\/msg\/(wait|typing|unread|reports)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return handleMsgx(req, env, opts);
  if (!env.DB) return fail("not_configured", 503);
  const op = m[1];
  if (op !== "reports" && (op !== "typing") !== (req.method === "GET")) return fail("not_found", 404);
  const clock = opts.now || Date.now;
  const me = await (opts.currentUser || currentUser)(req, env, clock());
  if (!me) return fail("unauthorized", 401);
  const db = env.DB;
  let b = null;
  if (req.method !== "GET") {
    if (!sameOriginOrFetchSite(req)) return fail("forbidden", 403);
    try { b = await req.json(); } catch { /* فارغ */ }
    if (!b) return fail("bad_request", 400);
  }
  if (op === "reports") { // المشرف العام وحده
    if (!(await isGlobalAdmin(me, env))) return fail("forbidden", 403);
    try {
      if (!b) return json({ ok: true, ...(await listReports(env, url.searchParams.get("done") === "1")) });
      const bad = await actOnReport(env, me, b, clock());
      return bad ? fail(...bad) : json({ ok: true });
    } catch (e) { console.error("msg reports", String(e && e.message).slice(0, 200)); return fail("server", 500); }
  }
  if (op === "unread") {
    const one = async (sql, ...a) => { try { return ((await db.prepare(sql).bind(...a).first()) || {}).n || 0; } catch { return 0; } };
    // مجموعات مرحلته الحالية وحدها، والمكتومة لا تُحسب
    const chat = env.GROUP_CHAT_ENABLED !== "1" ? 0 : await one(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM chat_members c JOIN chat_groups g ON g.id=c.group_id AND g.active=1
      JOIN user_profile p ON p.user_id=c.user_id AND p.stage_id=g.stage_id
      JOIN chat_messages x ON x.group_id=c.group_id AND x.id>c.last_read_id
      WHERE c.user_id=?1 AND c.muted=0 AND x.sender_id<>?1 AND x.deleted_at IS NULL LIMIT 100)`, me.id);
    // الخاص: المحذوف من عندي لا يُحسب
    const PEER = "CASE WHEN t.a_id=?1 THEN t.b_id ELSE t.a_id END";
    const dm = env.DM_ENABLED === "0" ? 0 : await one(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM dm_threads t LEFT JOIN dm_reads r ON r.user_id=?1 AND r.peer_id=${PEER}
      LEFT JOIN dm_prefs k ON k.user_id=?1 AND k.peer_id=${PEER}
      JOIN dm_messages d ON d.a_id=t.a_id AND d.b_id=t.b_id AND d.id>MAX(COALESCE(r.last_read,0), COALESCE(k.cleared,0))
      WHERE (t.a_id=?1 OR t.b_id=?1) AND COALESCE(k.quiet,0)=0 AND d.sender_id<>?1 AND d.deleted_at IS NULL LIMIT 100)`, me.id);
    return json({ ok: true, chat, dm });
  }
  const src = b || { room: url.searchParams.get("room"), peer: url.searchParams.get("peer") };
  const room = idOf(src.room), peer = idOf(src.peer);
  if ((room && peer) || peer === me.id || (op === "typing" && !room && !peer)) return fail("bad_request", 400);
  if (room && env.GROUP_CHAT_ENABLED !== "1") return fail("not_found", 404);
  if (!room && env.DM_ENABLED === "0") return fail("not_found", 404);

  try {
    if (room && !(await roomOk(env, me, room))) return fail("forbidden", 403);
    if (peer && !(await dmOk(db, me.id, peer))) return fail("not_found", 404); // لا يُكشف وجود الحساب
    const hidden = peer ? await blockedPair(db, me.id, peer) : false;
    const scope = room ? roomScope(room) : peer ? dmScope(me.id, peer) : "";

    if (op === "typing") {
      if (hidden) return json({ ok: true }); // لا يُخزَّن شيء ولا يُكشف السبب
      await db.prepare("INSERT INTO msg_typing(scope,user_id,until_at) VALUES(?,?,?) ON CONFLICT(scope,user_id) DO UPDATE SET until_at=excluded.until_at")
        .bind(scope, me.id, clock() + TYPING_MS).run();
      return json({ ok: true });
    }

    const vIn = url.searchParams.get("v"), inIn = url.searchParams.get("inbox"), tyIn = url.searchParams.get("ty") || "";
    const inbox = userScope(me.id);
    const probe = async () => {
      const rows = (await db.prepare(
        "SELECT 'v' AS k, scope AS s, v AS n FROM msg_ver WHERE scope IN (?1, ?2) UNION ALL " +
        "SELECT 't', NULL, user_id FROM msg_typing WHERE scope=?1 AND until_at>?3 AND user_id<>?4 ORDER BY 1, 3 LIMIT 20"
      ).bind(scope || "-", inbox, clock(), me.id).all()).results || [];
      const out = { v: 0, inbox: 0, typers: [] };
      for (const r of rows) { if (r.k === "t") { if (!hidden) out.typers.push(r.n); } else if (r.s === inbox) out.inbox = r.n; else out.v = r.n; }
      return out;
    };
    const waitMs = opts.waitMs ?? WAIT_MS, pollMs = opts.pollMs ?? POLL_MS;
    const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    // الحضور: كتابة واحدة في الدقيقة على الأكثر لكل مستخدم
    await db.prepare("INSERT INTO msg_presence(user_id,at) VALUES(?1,?2) ON CONFLICT(user_id) DO UPDATE SET at=excluded.at WHERE msg_presence.at<?2-?3").bind(me.id, clock(), PRESENCE_EVERY).run().catch(() => null);
    let s = await probe();
    const same = () => vIn !== null && String(s.v) === vIn && (inIn === null || String(s.inbox) === inIn) && s.typers.join(",") === tyIn;
    for (let i = 0, n = Math.min(Math.floor(waitMs / pollMs), 20); i < n && same(); i++) { await sleep(pollMs); s = await probe(); }

    const out = { ok: true, v: s.v, inbox: s.inbox, typers: s.typers, typing: [] };
    if (s.typers.length) {
      const ids = s.typers.slice(0, 3);
      const rows = (await db.prepare("SELECT u.id, COALESCE(NULLIF(a.display_name,''), u.name) AS name FROM users u LEFT JOIN user_avatars a ON a.user_id=u.id WHERE u.id IN (" + ids.map(() => "?").join(",") + ")").bind(...ids).all()).results || [];
      out.typing = rows.map((r) => shortName(r.name));
    }
    if (peer && !hidden) {
      const a = await db.prepare("SELECT at FROM msg_presence WHERE user_id=?").bind(peer).first().catch(() => null);
      out.lastSeen = (a && a.at) || 0; out.online = out.lastSeen > clock() - ONLINE_MS;
    }
    return json(out);
  } catch (e) {
    console.error("msg", String(e && e.message).slice(0, 200));
    return fail("server", 500);
  }
}
