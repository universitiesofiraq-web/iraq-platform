// functions/_lib/dm.js — الرسائل الخاصة (بأسلوب ميدكسا، بقواعد دفعتنا). الطالب يراسل زملاء قسمه وممثليه، والممثل يراسل من في نطاقه؛
// والرد مسموح دائماً في محادثة قائمة. قواعد من يراسل من في msgaccess.js (mayStart).
//   GET  /api/dm/threads            محادثاتي (المثبتة ثم الأحدث) مع غير المقروء والكتم
//   GET  /api/dm/messages?peer=ID&after=ID&since=T | &before=ID[&upto=ID]   رسائل محادثة (+ gone المحذوفة وedited المعدَّلة منذ since، rx التفاعلات)
//   GET  /api/dm/search?peer=ID&q=  بحث داخل محادثتي · people?q= بحث في قسمي (حرفان فأكثر) · staff ممثلو نطاقي · reports (مشرف)
//   POST /api/dm/send {peer, body, reply_to?, media?, forward?} · edit {message_id, body} · read {peer, upto?} · delete {message_id} · hide {message_id}
//        pinmsg {message_id, on} · pin {peer, on} · clear {peer} · quiet {peer, on} · block/unblock {peer} · report {message_id, reason}
// الخصوصية: لا يقرأ أحد محادثة غير محادثته. المشرف يرى نص الرسالة فقط إن أبلغ عنها أحد طرفيها. حذف الرسالة للطرفين يمسح نصها فعلاً.
import { currentUser } from "./auth.js";
import { isGlobalAdmin } from "./scope.js";
import { sameOriginOrAbsent } from "./origin.js";
import { notify } from "./push.js";
import { onReport } from "./msgreports.js";
import { roomOk, placeOf, mayStart, pair, COVER, cover, idOf, shortName as short } from "./msgaccess.js";
import { bump, stopTyping, dmScope, userScope, pairRef, claimMedia, purgeMessage, reactionsFor, isQuiet, mayNotify, plain, headOf, stripMarks, forwardBody, norm, searchRows, FW, RE } from "./msgcore.js";

const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra }
});
const fail = (error, status) => json({ ok: false, error }, status);
const MAX_BODY = 1000, EDIT_MS = 48 * 3600000;
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200e\u200f\u202a-\u202e]/g, "").trim().slice(0, n);
/* اسم العرض: الاسم الظاهر إن وُجد وإلا أول كلمتين من اسم حساب Google */
const NAME = "COALESCE(NULLIF(av.display_name, ''), u.name)";
const PERSON = `u.id AS id, ${NAME} AS name, CASE WHEN EXISTS (SELECT 1 FROM scopes sr WHERE sr.user_id=u.id AND sr.level='rep') THEN 'rep' ELSE 'student' END AS role, CASE WHEN av.avatar IS NULL THEN 0 ELSE av.updated_at END AS av`;
const person = (r) => r && ({ id: r.id, name: short(r.name), role: r.role || "student", av: r.av || 0 });
/* حذف رسالة خاصة عند الطرفين (من dm/delete ومن بلاغات الرسائل). msg: {a_id, b_id, body}. keep: يبقى ملفها دليلاً لبلاغ مفتوح */
export async function removeDm(env, id, msg, now, keep) {
  const db = env.DB;
  await db.prepare("UPDATE dm_messages SET deleted_at=?, body='' WHERE id=?").bind(now, id).run();
  // معاينة القائمة: إن كانت آخر رسالة فتحلّ محلها السابقة
  const th = await db.prepare("SELECT last_id FROM dm_threads WHERE a_id=? AND b_id=?").bind(msg.a_id, msg.b_id).first();
  if (th && th.last_id === id) {
    const prev = await db.prepare("SELECT id, sender_id, body, created_at FROM dm_messages WHERE a_id=? AND b_id=? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1").bind(msg.a_id, msg.b_id).first();
    if (prev) await db.prepare("UPDATE dm_threads SET last_id=?, last_at=?, last_sender=?, last_body=? WHERE a_id=? AND b_id=?").bind(prev.id, prev.created_at, prev.sender_id, plain(prev.body).slice(0, 80), msg.a_id, msg.b_id).run();
    else await db.prepare("UPDATE dm_threads SET last_body='' WHERE a_id=? AND b_id=?").bind(msg.a_id, msg.b_id).run();
  }
  await purgeMessage(env, "dm", id, msg.body, keep);
  await bump(env, dmScope(msg.a_id, msg.b_id), userScope(msg.a_id), userScope(msg.b_id));
}
/* تفضيلاتي لمحادثة: {pin, cleared, quiet} */
const prefOf = async (db, me, peer) => (await db.prepare("SELECT pin, cleared, quiet FROM dm_prefs WHERE user_id=? AND peer_id=?").bind(me, peer).first()) || { pin: 0, cleared: 0, quiet: 0 };
/* الرسائل كما أراها: غير محذوفة ولم أحذفها من عندي. ?1 = أنا */
const COLS = "SELECT m.id, m.sender_id, m.body, m.created_at, e.edited_at FROM dm_messages m LEFT JOIN dm_edits e ON e.message_id=m.id ";
const SHOWN = "m.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM msg_hidden h WHERE h.user_id=?1 AND h.scope_kind='dm' AND h.msg_id=m.id)";
const tidy = (rows) => rows.map((x) => { if (x.edited_at == null) delete x.edited_at; return x; });

export async function handleDm(req, env, opts = {}) {
  const url = new URL(req.url);
  const m = /^\/api\/dm\/(threads|messages|send|read|people|staff|block|unblock|report|delete|reports|edit|search|quiet|pin|clear|hide|pinmsg)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  if (env.DM_ENABLED === "0") return fail("not_found", 404);
  if (!env.DB) return fail("not_configured", 503);
  const op = m[1];
  const now = (opts.now || Date.now)();
  const me = await (opts.currentUser || currentUser)(req, env, now);
  if (!me) return fail("unauthorized", 401);
  const db = env.DB;
  const getUser = (id) => db.prepare(`SELECT ${PERSON}, u.active AS active FROM users u LEFT JOIN user_avatars av ON av.user_id=u.id WHERE u.id=?`).bind(id).first();
  const mod = await isGlobalAdmin(me, env).catch(() => false);
  const myPlace = await placeOf(db, me.id);
  const iAmRep = !!(await db.prepare("SELECT 1 AS x FROM scopes WHERE user_id=? AND level='rep' LIMIT 1").bind(me.id).first());

  try {
    if (req.method === "GET") {
      if (op === "threads") {
        const rows = (await db.prepare(
          `SELECT t.a_id, t.b_id, t.last_id, t.last_at, t.last_sender, t.last_body,
                  COALESCE((SELECT last_read FROM dm_reads r2 WHERE r2.peer_id=?1 AND r2.user_id=CASE WHEN t.a_id=?1 THEN t.b_id ELSE t.a_id END),0) AS peer_read,
                  (SELECT COUNT(*) FROM dm_messages d WHERE d.a_id=t.a_id AND d.b_id=t.b_id AND d.sender_id!=?1 AND d.deleted_at IS NULL
                     AND d.id>MAX(COALESCE((SELECT last_read FROM dm_reads r WHERE r.user_id=?1 AND r.peer_id=CASE WHEN t.a_id=?1 THEN t.b_id ELSE t.a_id END),0),
                                  COALESCE((SELECT cleared FROM dm_prefs k WHERE k.user_id=?1 AND k.peer_id=CASE WHEN t.a_id=?1 THEN t.b_id ELSE t.a_id END),0))) AS unread
           FROM dm_threads t WHERE t.a_id=?1 OR t.b_id=?1 ORDER BY t.last_at DESC LIMIT 60`
        ).bind(me.id).all()).results || [];
        const prefs = new Map(((await db.prepare("SELECT peer_id, pin, cleared, quiet FROM dm_prefs WHERE user_id=?").bind(me.id).all()).results || []).map((x) => [x.peer_id, x]));
        const peerOf = (t) => (t.a_id === me.id ? t.b_id : t.a_id);
        const live = rows.filter((t) => t.last_id > ((prefs.get(peerOf(t)) || {}).cleared || 0)); // المحذوفة من عندي تعود مع أول رسالة جديدة
        const ids = live.map(peerOf).filter(Number.isSafeInteger); // استعلام واحد لكل الأشخاص (حد استعلامات الخطة المجانية)
        const people = new Map(ids.length ? ((await db.prepare(`SELECT ${PERSON} FROM users u LEFT JOIN user_avatars av ON av.user_id=u.id WHERE u.id IN (${ids.join(",")})`).all()).results || []).map((p) => [p.id, p]) : []);
        const out = [];
        for (const t of live) {
          const pid = peerOf(t), p = people.get(pid), mine = t.last_sender === me.id;
          if (p) out.push({ peer: person(p), last: { id: t.last_id, body: t.last_body, at: t.last_at, mine }, lastMine: mine, lastSeen: mine && (t.peer_read || 0) >= t.last_id, unread: t.unread || 0, pin: (prefs.get(pid) || {}).pin || 0, quiet: !!(prefs.get(pid) || {}).quiet });
        }
        out.sort((x, y) => y.pin - x.pin || y.last.at - x.last.at);
        return json({ ok: true, items: out, me: { id: me.id, mod: mod } });
      }
      if (op === "messages") {
        const peer = idOf(url.searchParams.get("peer"));
        if (!peer || peer === me.id) return fail("bad_request", 400);
        const [a, b] = pair(me.id, peer);
        const after = Number(url.searchParams.get("after")) || 0, since = Number(url.searchParams.get("since")) || 0;
        const before = idOf(url.searchParams.get("before"));
        const { pin: top, cleared, quiet } = await prefOf(db, me.id, peer);
        if (before) { // رسائل أقدم عند التمرير للأعلى
          const upto = idOf(url.searchParams.get("upto")), max = upto ? 600 : 50; // upto: القفز إلى رسالة بعيدة دفعة واحدة
          const old = (await db.prepare(COLS + "WHERE m.a_id=?2 AND m.b_id=?3 AND m.id<?4 AND m.id>=?5 AND " + SHOWN + " ORDER BY m.id DESC LIMIT ?6").bind(me.id, a, b, before, Math.max(upto ? upto - 15 : 0, cleared + 1), max + 1).all()).results || [];
          const page = old.slice(0, max).reverse();
          const older = old.length > max || !!(upto && await db.prepare("SELECT 1 AS x FROM dm_messages WHERE a_id=? AND b_id=? AND id<? AND id>? AND deleted_at IS NULL LIMIT 1").bind(a, b, page[0] ? page[0].id : before, cleared).first());
          return json({ ok: true, items: tidy(page), older, rx: page.length ? await reactionsFor(env, "dm", "m.a_id=? AND m.b_id=?", [a, b], me.id, page[0].id, before - 1) : {} });
        }
        const items = ((await db.prepare(COLS + "WHERE m.a_id=?2 AND m.b_id=?3 AND m.id>?4 AND " + SHOWN + " ORDER BY m.id DESC LIMIT 60").bind(me.id, a, b, Math.max(after, cleared)).all()).results || []).reverse();
        // قراءة الطرفين (استعلام واحد، بلا كتابة): peerRead = ما رآه الطرف الآخر، myRead = ما رأيتُه
        if (!items.length && !mod && !(await db.prepare("SELECT 1 AS x FROM dm_threads WHERE a_id=? AND b_id=?").bind(a, b).first()) && !(await mayStart(db, me.id, myPlace, peer))) return fail("not_found", 404); // لا يُكشف اسم حساب لا يحق لي مراسلته
        const rd = (await db.prepare("SELECT user_id, last_read FROM dm_reads WHERE (user_id=?1 AND peer_id=?2) OR (user_id=?2 AND peer_id=?1)").bind(me.id, peer).all()).results || [];
        let myRead = 0, peerRead = 0;
        for (const x of rd) { if (x.user_id === me.id) myRead = x.last_read || 0; else peerRead = x.last_read || 0; }
        const unreadRow = await db.prepare("SELECT COUNT(*) AS n FROM dm_messages WHERE a_id=? AND b_id=? AND sender_id!=? AND deleted_at IS NULL AND id>?").bind(a, b, me.id, Math.max(myRead, cleared)).first();
        const gone = since ? ((await db.prepare("SELECT id FROM dm_messages WHERE a_id=? AND b_id=? AND id>? AND deleted_at>? LIMIT 100").bind(a, b, Math.max(after - 1000, 0), since).all()).results || []).map((x) => x.id) : [];
        const edited = since ? ((await db.prepare("SELECT m.id, m.body, e.edited_at FROM dm_edits e JOIN dm_messages m ON m.id=e.message_id AND m.deleted_at IS NULL WHERE e.a_id=? AND e.b_id=? AND e.edited_at>? ORDER BY e.edited_at LIMIT 100").bind(a, b, since).all()).results || []) : [];
        const p = await getUser(peer);
        if (!p) return fail("not_found", 404);
        const blocked = !!(await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE blocker_id=? AND blocked_id=?").bind(me.id, peer).first());
        const out = items.map((x) => { const y = x.sender_id === me.id ? { ...x, seen: peerRead >= x.id } : { ...x }; if (y.edited_at == null) delete y.edited_at; return y; });
        const rxFrom = Math.max(idOf(url.searchParams.get("from")) || (out[0] ? out[0].id : after), after - 2000, 1);
        const rx = await reactionsFor(env, "dm", "m.a_id=? AND m.b_id=?", [a, b], me.id, rxFrom, 9e15);
        const pin = await db.prepare("SELECT m.id, m.body FROM dm_pins p JOIN dm_messages m ON m.id=p.message_id WHERE p.a_id=?2 AND p.b_id=?3 AND " + SHOWN).bind(me.id, a, b).first();
        return json({ ok: true, older: !after && items.length === 60, rx, rxFrom, pinned: !!top, pin: pin && pin.id > cleared && { id: pin.id, t: clean(plain(pin.body).replace(/\s+/g, " "), 80) }, items: out, gone, edited, now: Date.now(), peer: person(p), blocked, quiet: !!quiet, me: me.id, peerRead, myRead, unread: (unreadRow && unreadRow.n) || 0 });
      }
      if (op === "search") { // داخل محادثتي مع peer فقط، في آخر 2000 رسالة
        const peer = idOf(url.searchParams.get("peer")), q = norm(clean(url.searchParams.get("q"), 60));
        if (!peer || peer === me.id || q.length < 2) return fail("bad_request", 400);
        const rows = (await db.prepare("SELECT m.id, m.sender_id AS by, m.body, m.created_at FROM dm_messages m WHERE m.a_id=?2 AND m.b_id=?3 AND m.id>?4 AND " + SHOWN + " ORDER BY m.id DESC LIMIT 2000").bind(me.id, ...pair(me.id, peer), (await prefOf(db, me.id, peer)).cleared).all()).results || [];
        return json({ ok: true, items: searchRows(rows, q) });
      }
      if (op === "staff") { // ممثلو نطاقي: المرحلة ثم القسم ثم الكلية ثم الجامعة
        const rows = (await db.prepare(`SELECT DISTINCT ${PERSON} FROM scopes s JOIN users u ON u.id=s.user_id LEFT JOIN user_avatars av ON av.user_id=u.id
          WHERE s.level='rep' AND u.active=1 AND u.id!=? AND (${COVER}) LIMIT 30`).bind(me.id, ...cover(myPlace)).all()).results || [];
        return json({ ok: true, items: rows.map(person) });
      }
      if (op === "people") {
        const q = clean(url.searchParams.get("q"), 40).replace(/[%_\\]/g, "");
        if (q.length < 2) return json({ ok: true, items: [] });
        const like = "%" + q + "%";
        if (!myPlace || !myPlace.d) return json({ ok: true, items: [] }); // البحث داخل قسمي فقط
        const rows = (await db.prepare(`SELECT ${PERSON} FROM user_profile p JOIN stages s ON s.id=p.stage_id JOIN users u ON u.id=p.user_id LEFT JOIN user_avatars av ON av.user_id=u.id
          WHERE s.department_id=? AND u.active=1 AND u.id!=? AND NOT EXISTS (SELECT 1 FROM dm_blocks k WHERE (k.blocker_id=? AND k.blocked_id=u.id) OR (k.blocker_id=u.id AND k.blocked_id=?)) AND (u.name LIKE ? OR av.display_name LIKE ?) ORDER BY u.id LIMIT 20`).bind(myPlace.d, me.id, me.id, me.id, like, like).all()).results || [];
        return json({ ok: true, items: rows.map(person) });
      }
      if (op === "reports") {
        if (!mod) return fail("forbidden", 403);
        const rows = (await db.prepare("SELECT r.id, r.body, r.reason, r.created_at, r.sender_id, r.reporter_id, su.name AS sender_name, ru.name AS reporter_name FROM dm_reports r LEFT JOIN users su ON su.id=r.sender_id LEFT JOIN users ru ON ru.id=r.reporter_id ORDER BY r.id DESC LIMIT 50").all()).results || [];
        return json({ ok: true, items: rows.map((r) => ({ ...r, sender_name: short(r.sender_name), reporter_name: short(r.reporter_name) })) });
      }
      return fail("not_found", 404);
    }

    if (req.method !== "POST") return fail("not_found", 404);
    if (!sameOriginOrAbsent(req)) return fail("forbidden", 403);
    let b = null;
    try { b = await req.json(); } catch { /* فارغ */ }
    if (!b) return fail("bad_request", 400);

    if (op === "send") {
      const peer = idOf(b.peer);
      let body = stripMarks(clean(b.body, MAX_BODY));
      const media = b.media || b.photo, fwd = b.forward;
      if (!peer || peer === me.id || (!body && !media && !fwd) || (fwd && (body || media || b.reply_to))) return fail("bad_request", 400);
      const p = await getUser(peer);
      if (!p || !p.active) return fail("not_found", 404);
      const iBlocked = await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE blocker_id=? AND blocked_id=?").bind(me.id, peer).first();
      if (iBlocked) return fail("you_blocked", 403);
      const theyBlocked = await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE blocker_id=? AND blocked_id=?").bind(peer, me.id).first();
      if (theyBlocked) return fail("cant_message", 403);
      const recent = await db.prepare("SELECT created_at FROM dm_messages WHERE sender_id=? ORDER BY id DESC LIMIT 1").bind(me.id).first();
      if (recent && now - recent.created_at < 1200) return fail("slow_down", 429);
      const hourly = await db.prepare("SELECT COUNT(*) AS n FROM dm_messages WHERE sender_id=? AND created_at>?").bind(me.id, now - 3600000).first();
      if (hourly && hourly.n >= 60) return fail("slow_down", 429);
      const [a, c] = pair(me.id, peer);
      // محادثة جديدة: زميل في القسم، أو ممثل يغطّي المرسل، أو ممثل يراسل من في نطاقه فقط. المشرف العام وحده بلا قيد.
      const exists = await db.prepare("SELECT 1 AS x FROM dm_threads WHERE a_id=? AND b_id=?").bind(a, c).first();
      if (!exists && !mod && !(await mayStart(db, me.id, myPlace, peer))) return fail("cant_message", 403);
      let head = "";
      if (b.reply_to) { // الرد: الرسالة الأصلية من هذه المحادثة نفسها وغير محذوفة
        const rid = idOf(b.reply_to);
        const src = rid && await db.prepare("SELECT d.id, d.sender_id, d.body, " + NAME + " AS name FROM dm_messages d JOIN users u ON u.id=d.sender_id LEFT JOIN user_avatars av ON av.user_id=u.id WHERE d.id=? AND d.a_id=? AND d.b_id=? AND d.deleted_at IS NULL").bind(rid, a, c).first();
        if (!src) return fail("bad_request", 400);
        head = RE + JSON.stringify({ id: src.id, n: short(src.name), t: clean(plain(src.body).replace(/\s+/g, " "), 80) }) + "\n";
      }
      if (!exists && !mod && !iAmRep) { // منع الإزعاج: عدد المحادثات الجديدة يومياً للطالب
        const fresh = await db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM dm_messages WHERE sender_id=? AND created_at>? GROUP BY a_id, b_id)").bind(me.id, now - 86400000).first();
        if (fresh && fresh.n >= 15) return fail("slow_down", 429);
      }
      if (fwd) {
        const f = await forwardBody(env, me, fwd, { kind: "dm", ref: pairRef(me.id, peer) }, roomOk, url.origin, now);
        if (f.error) return fail(f.error, f.status);
        body = f.body;
      }
      if (media) {
        const line = await claimMedia(env, media, me.id, "dm", pairRef(me.id, peer));
        if (!line) return fail("bad_request", 400);
        head += line + (body ? "\n" : "");
      }
      body = head + body;
      const r = await db.prepare("INSERT INTO dm_messages(a_id,b_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").bind(a, c, me.id, body, now).run();
      const id = Number(r.meta.last_row_id);
      await db.prepare("INSERT INTO dm_threads(a_id,b_id,last_id,last_at,last_sender,last_body) VALUES(?,?,?,?,?,?) ON CONFLICT(a_id,b_id) DO UPDATE SET last_id=excluded.last_id,last_at=excluded.last_at,last_sender=excluded.last_sender,last_body=excluded.last_body")
        .bind(a, c, id, now, me.id, plain(body).slice(0, 80)).run();
      await db.prepare("INSERT INTO dm_reads(user_id,peer_id,last_read) VALUES(?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET last_read=MAX(last_read, excluded.last_read)").bind(me.id, peer, id).run();
      await stopTyping(env, dmScope(me.id, peer), me.id);
      await bump(env, dmScope(me.id, peer), userScope(peer), userScope(me.id));
      // إشعار للمستلم وحده، بلا نص الرسالة، ومرة في الدقيقة على الأكثر لكل محادثة
      const task = (async () => {
        if (await isQuiet(env, peer, me.id) || !(await mayNotify(env, peer, dmScope(me.id, peer), now))) return;
        const from = (await getUser(me.id)) || me;
        await notify(env, { kind: "message", title: "رسالة خاصة جديدة", body: "من " + short(from.name), url: "dm.html?u=" + me.id, tag: "dm-" + me.id, audience: { user_ids: [peer] } });
      })().catch(() => null);
      if (opts.waitUntil) opts.waitUntil(task); else await task;
      return json({ ok: true, item: { id, sender_id: me.id, body, created_at: now } }, 201);
    }
    if (op === "read") {
      // يتقدّم للأمام فقط، ولا يتجاوز آخر رسالة حقيقية في محادثتي أنا والطرف (طرف ثالث لا يؤثر في شيء)
      const peer = idOf(b.peer); if (!peer || peer === me.id) return fail("bad_request", 400);
      const [a, c] = pair(me.id, peer);
      const last = await db.prepare("SELECT MAX(id) AS m FROM dm_messages WHERE a_id=? AND b_id=? AND deleted_at IS NULL").bind(a, c).first();
      const top = (last && last.m) || 0;
      const upto = idOf(b.upto);
      const target = upto ? Math.min(upto, top) : top;
      if (target > 0) await db.prepare("INSERT INTO dm_reads(user_id,peer_id,last_read) VALUES(?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET last_read=MAX(last_read, excluded.last_read)").bind(me.id, peer, target).run();
      if (target > 0) await bump(env, dmScope(me.id, peer), userScope(peer)); // ✓✓ تظهر عند الطرف فوراً
      return json({ ok: true, read: target });
    }
    if (op === "edit") {
      // صاحب الرسالة فقط، خلال 48 ساعة؛ سطر الرد يبقى. يحدّث معاينة القائمة إن كانت آخر رسالة
      const id = idOf(b.message_id), text = stripMarks(clean(b.body, MAX_BODY));
      if (!id || !text) return fail("bad_request", 400);
      const msg = await db.prepare("SELECT a_id, b_id, sender_id, body, created_at, deleted_at FROM dm_messages WHERE id=?").bind(id).first();
      if (!msg || msg.deleted_at || (msg.a_id !== me.id && msg.b_id !== me.id)) return fail("not_found", 404);
      if (msg.sender_id !== me.id || now - msg.created_at > EDIT_MS || headOf(msg.body).includes(FW)) return fail("forbidden", 403);
      const other = msg.a_id === me.id ? msg.b_id : msg.a_id;
      if (await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1)").bind(me.id, other).first()) return fail("cant_message", 403);
      const body = headOf(msg.body) + text;
      if (body === msg.body) return json({ ok: true, item: { id, body, edited_at: null } });
      await db.batch([
        db.prepare("UPDATE dm_messages SET body=? WHERE id=?").bind(body, id),
        db.prepare("INSERT INTO dm_edits(message_id,a_id,b_id,edited_at) VALUES(?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET edited_at=excluded.edited_at").bind(id, msg.a_id, msg.b_id, now)
      ]);
      await db.prepare("UPDATE dm_threads SET last_body=? WHERE a_id=? AND b_id=? AND last_id=?").bind(plain(body).slice(0, 80), msg.a_id, msg.b_id, id).run();
      await bump(env, dmScope(msg.a_id, msg.b_id), userScope(msg.a_id), userScope(msg.b_id));
      return json({ ok: true, item: { id, body, edited_at: now } });
    }
    if (op === "pin" || op === "clear") { // لي وحدي: تثبيت المحادثة أعلى القائمة، أو حذفها من عندي (تبقى عند الطرف الآخر)
      const peer = idOf(b.peer); if (!peer || peer === me.id) return fail("bad_request", 400);
      if (op === "pin") {
        if (b.on) { const n = await db.prepare("SELECT COUNT(*) AS n FROM dm_prefs WHERE user_id=? AND pin>0 AND peer_id<>?").bind(me.id, peer).first(); if (n.n >= 5) return fail("pin_limit", 409); }
        await db.prepare("INSERT INTO dm_prefs(user_id,peer_id,pin) VALUES(?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET pin=excluded.pin").bind(me.id, peer, b.on ? now : 0).run();
      } else {
        const last = await db.prepare("SELECT MAX(id) AS n FROM dm_messages WHERE a_id=? AND b_id=?").bind(...pair(me.id, peer)).first();
        await db.prepare("INSERT INTO dm_prefs(user_id,peer_id,pin,cleared) VALUES(?,?,0,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET pin=0, cleared=excluded.cleared").bind(me.id, peer, (last && last.n) || 0).run();
      }
      return json({ ok: true });
    }
    if (op === "quiet") { // كتم إشعارات هذه المحادثة لي وحدي؛ الطرف لا يعرف
      const peer = idOf(b.peer); if (!peer || peer === me.id) return fail("bad_request", 400);
      await db.prepare("INSERT INTO dm_prefs(user_id,peer_id,quiet) VALUES(?,?,?) ON CONFLICT(user_id,peer_id) DO UPDATE SET quiet=excluded.quiet").bind(me.id, peer, b.on ? 1 : 0).run();
      return json({ ok: true, quiet: !!b.on });
    }
    if (op === "block" || op === "unblock") {
      const peer = idOf(b.peer); if (!peer || peer === me.id) return fail("bad_request", 400);
      if (op === "block") await db.prepare("INSERT OR IGNORE INTO dm_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)").bind(me.id, peer, now).run();
      else await db.prepare("DELETE FROM dm_blocks WHERE blocker_id=? AND blocked_id=?").bind(me.id, peer).run();
      return json({ ok: true });
    }
    if (op === "hide" || op === "pinmsg") { // hide: من عندي وحدي. pinmsg: رسالة مثبتة واحدة يراها الطرفان
      const id = idOf(b.message_id); if (!id) return fail("bad_request", 400);
      const msg = await db.prepare("SELECT a_id, b_id FROM dm_messages WHERE id=? AND deleted_at IS NULL").bind(id).first();
      if (!msg || (msg.a_id !== me.id && msg.b_id !== me.id)) return fail("not_found", 404);
      if (op === "hide") {
        await db.prepare("INSERT OR IGNORE INTO msg_hidden(user_id,scope_kind,msg_id) VALUES(?,'dm',?)").bind(me.id, id).run();
        return json({ ok: true });
      }
      if (await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1)").bind(msg.a_id, msg.b_id).first()) return fail("cant_message", 403);
      if (b.on) await db.prepare("INSERT INTO dm_pins(a_id,b_id,message_id,pinned_by,created_at) VALUES(?,?,?,?,?) ON CONFLICT(a_id,b_id) DO UPDATE SET message_id=excluded.message_id, pinned_by=excluded.pinned_by, created_at=excluded.created_at").bind(msg.a_id, msg.b_id, id, me.id, now).run();
      else await db.prepare("DELETE FROM dm_pins WHERE a_id=? AND b_id=? AND message_id=?").bind(msg.a_id, msg.b_id, id).run();
      await bump(env, dmScope(msg.a_id, msg.b_id));
      return json({ ok: true });
    }
    if (op === "delete") {
      const id = idOf(b.message_id); if (!id) return fail("bad_request", 400);
      const msg = await db.prepare("SELECT a_id, b_id, body, sender_id, deleted_at FROM dm_messages WHERE id=?").bind(id).first();
      if (!msg || msg.deleted_at) return fail("not_found", 404);
      if (msg.sender_id !== me.id) return fail("forbidden", 403);
      const open = await db.prepare("SELECT 1 AS x FROM dm_reports r WHERE r.message_id=? AND NOT EXISTS (SELECT 1 FROM dm_report_done d WHERE d.message_id=r.message_id) LIMIT 1").bind(id).first();
      await removeDm(env, id, msg, now, !!open);
      return json({ ok: true });
    }
    if (op === "report") {
      const id = idOf(b.message_id), reason = clean(b.reason, 300);
      if (!id || !reason) return fail("bad_request", 400);
      const msg = await db.prepare("SELECT a_id, b_id, sender_id, body FROM dm_messages WHERE id=? AND deleted_at IS NULL").bind(id).first();
      if (!msg || (msg.a_id !== me.id && msg.b_id !== me.id) || msg.sender_id === me.id) return fail("not_found", 404);
      const rc = await db.prepare("SELECT COUNT(*) AS n FROM dm_reports WHERE reporter_id=? AND created_at>?").bind(me.id, now - 86400000).first();
      if (rc && rc.n >= 20) return fail("slow_down", 429);
      const had = await db.prepare("SELECT 1 AS x FROM dm_reports WHERE message_id=? AND reporter_id=?").bind(id, me.id).first();
      await db.prepare("INSERT OR IGNORE INTO dm_reports(message_id,reporter_id,sender_id,body,reason,created_at) VALUES(?,?,?,?,?,?)").bind(id, me.id, msg.sender_id, msg.body, reason, now).run();
      if (!had) await onReport(env, "dm", id, opts);
      return json({ ok: true });
    }
  } catch (e) {
    console.error("dm", String(e && e.message).slice(0, 200));
    return fail("server", 500);
  }
  return fail("not_found", 404);
}
