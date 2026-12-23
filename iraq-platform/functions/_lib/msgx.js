// functions/_lib/msgx.js — صور الرسائل والتفاعلات والتثبيت، للدردشة الجماعية (room) والخاصة (dm).
//   POST /api/msgx/photo?w=&h=   جسم الطلب = الصورة نفسها (JPEG/PNG/WebP حتى 500 كيلوبايت؛ المتصفح يصغّرها). يعيد id يُرسل في send كحقل photo
//   POST /api/msgx/voice?d=&w=   رسالة صوتية حتى 500 كيلوبايت (نحو دقيقتين): d المدة بالثواني، وw شكل الموجة (حتى 48 حرفاً 0-9a-v). يعيد id يُرسل كحقل media
//   GET  /api/msgx/photo/<id>    الصورة أو الصوت (مع Range)، لأعضاء المحادثة فقط (وللمشرف إن أُبلغ عنها)
//   POST /api/msgx/react {kind, id, emoji}   تفاعل واحد لكل حساب؛ emoji فارغ أو نفسه = إزالة
// الحدود: 30 صورة و60 رسالة صوتية و12 ميغا يومياً لكل حساب، و200 ميغا لكل المنصة (D1 المجانية 500 ميغا).
import { currentUser } from "./auth.js";
import { roomOk, canManageStage, blockedPair, idOf } from "./msgaccess.js";
import { isGlobalAdmin } from "./scope.js";
import { sameOriginOrFetchSite } from "./origin.js";
import { bump, roomScope, dmScope, mediaRoom, newId } from "./msgcore.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});
const fail = (error, status) => json({ ok: false, error }, status);
const MAX_FILE = 500 * 1024;
export const REACTIONS = ["👍", "❤️", "😂", "🔥", "👏", "😮", "😢", "🙏"];

function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}
/* الصوت كما يسجّله المتصفح: MP4 (سفاري وكروم الحديث) أو WebM أو Ogg */
function sniffAudio(b) {
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "audio/mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "audio/webm";
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg";
  return null;
}
function toB64(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(s) { const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

export async function handleMsgx(req, env, opts = {}) {
  const url = new URL(req.url);
  const m = /^\/api\/msgx\/(?:(photo|voice|react)|photo\/([0-9a-f]{32}))$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  if (!env.DB) return fail("not_configured", 503);
  const now = (opts.now || Date.now)();
  const me = await (opts.currentUser || currentUser)(req, env, now);
  if (!me) return fail("unauthorized", 401);
  const db = env.DB;
  try {
    if (m[2]) {
      if (req.method !== "GET") return fail("not_found", 404);
      const x = await db.prepare("SELECT owner_id, mime, scope_kind, scope_ref FROM msg_media WHERE id=?").bind(m[2]).first();
      if (!x) return fail("not_found", 404);
      // المجموعة: من يقرؤها الآن، أو مسؤول مرحلتها (لمراجعة البلاغات). الخاص: الطرفان، أو المشرف العام إن أُبلغ عن الرسالة.
      const kind = String(x.scope_kind || "");
      let ok = kind === "" && x.owner_id === me.id;
      if (kind === "room") ok = await roomOk(env, me, Number(x.scope_ref));
      if (kind === "dm") ok = String(x.scope_ref).split("-").map(Number).includes(me.id);
      if (!ok && kind.endsWith("room")) {
        const g = await db.prepare("SELECT stage_id FROM chat_groups WHERE id=?").bind(Number(x.scope_ref)).first();
        ok = !!g && await canManageStage(env, me, g.stage_id) && !!(await db.prepare("SELECT 1 AS y FROM chat_reports r JOIN chat_messages m ON m.id=r.message_id LEFT JOIN chat_message_archive a ON a.message_id=m.id WHERE m.group_id=?1 AND (instr(m.body, ?2)>0 OR instr(a.body, ?2)>0) LIMIT 1").bind(Number(x.scope_ref), '"id":"' + m[2] + '"').first());
      }
      if (!ok && kind.endsWith("dm") && await isGlobalAdmin(me, env)) ok = !!(await db.prepare("SELECT 1 AS y FROM dm_reports WHERE instr(body, ?)>0 LIMIT 1").bind('"id":"' + m[2] + '"').first());
      if (!ok) return fail("not_found", 404); // لا يُكشف وجودها
      const c = (await db.prepare("SELECT data FROM msg_media_chunks WHERE media_id=? ORDER BY seq").bind(m[2]).all()).results || [];
      if (!c.length) return fail("not_found", 404);
      const bytes = fromB64(c[0].data), headers = { "content-type": x.mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'", "accept-ranges": "bytes" };
      const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || ""); // سفاري لا يشغّل الصوت بلا Range
      if (rg && (rg[1] || rg[2])) {
        const from = rg[1] ? Number(rg[1]) : Math.max(0, bytes.length - Number(rg[2])), to = rg[1] && rg[2] ? Math.min(Number(rg[2]), bytes.length - 1) : bytes.length - 1;
        if (from > to) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + bytes.length } });
        return new Response(bytes.slice(from, to + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${from}-${to}/${bytes.length}` } });
      }
      return new Response(bytes, { headers });
    }

    if (req.method !== "POST") return fail("not_found", 404);
    if (!sameOriginOrFetchSite(req)) return fail("forbidden", 403);

    if (m[1] === "photo" || m[1] === "voice") {
      const voice = m[1] === "voice";
      if (Number(req.headers.get("content-length")) > MAX_FILE) return fail("too_big", 413);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.length > MAX_FILE) return fail("too_big", 413);
      const mime = bytes.length > 32 ? (voice ? sniffAudio : sniff)(bytes) : null;
      if (!mime) return fail(voice ? "bad_audio" : "bad_image", 400);
      const dim = (k) => Math.min(Math.max(Math.round(Number(url.searchParams.get(k))) || 1, 1), 4096);
      // ما رُفع ولم يُرسل خلال ساعة: يُحذف
      const stale = "SELECT id FROM msg_media WHERE scope_kind IS NULL AND created_at<?";
      await db.prepare("DELETE FROM msg_media_chunks WHERE media_id IN (" + stale + ")").bind(now - 3600000).run();
      await db.prepare("DELETE FROM msg_media WHERE scope_kind IS NULL AND created_at<?").bind(now - 3600000).run();
      const full = await mediaRoom(env, me.id, m[1], bytes.length, now);
      if (full) return fail(full, full === "storage_full" ? 507 : 429);
      const id = newId();
      await db.prepare("INSERT INTO msg_media_chunks(media_id,seq,owner_id,data) VALUES(?,0,?,?)").bind(id, me.id, toB64(bytes)).run();
      if (voice) {
        const d = Math.min(Math.max(Math.round(Number(url.searchParams.get("d"))) || 1, 1), 300), w = String(url.searchParams.get("w") || "").replace(/[^0-9a-v]/g, "").slice(0, 48);
        await db.prepare("INSERT INTO msg_media(id,owner_id,kind,name,mime,size,dur,created_at) VALUES(?,?,'voice',?,?,?,?,?)").bind(id, me.id, w, mime, bytes.length, d, now).run();
        return json({ ok: true, id, d, w }, 201);
      }
      await db.prepare("INSERT INTO msg_media(id,owner_id,kind,name,mime,size,w,h,created_at) VALUES(?,?,'photo','',?,?,?,?,?)").bind(id, me.id, mime, bytes.length, dim("w"), dim("h"), now).run();
      return json({ ok: true, id, w: dim("w"), h: dim("h") }, 201);
    }

    let b = null;
    try { b = await req.json(); } catch { /* فارغ */ }
    const kind = b && b.kind, id = b && idOf(b.id);
    if (!id || (kind !== "room" && kind !== "dm")) return fail("bad_request", 400);
    let scope;
    if (kind === "room") {
      const x = await db.prepare("SELECT group_id AS room_id, deleted_at FROM chat_messages WHERE id=?").bind(id).first();
      if (!x || x.deleted_at || !(await roomOk(env, me, x.room_id))) return fail("not_found", 404);
      const sil = await db.prepare("SELECT until_at FROM chat_silence WHERE group_id=? AND user_id=?").bind(x.room_id, me.id).first();
      if (sil && sil.until_at > now) return fail("silenced", 403);
      scope = roomScope(x.room_id);
    } else {
      const x = await db.prepare("SELECT a_id, b_id, deleted_at FROM dm_messages WHERE id=?").bind(id).first();
      if (!x || x.deleted_at || (x.a_id !== me.id && x.b_id !== me.id)) return fail("not_found", 404);
      const other = x.a_id === me.id ? x.b_id : x.a_id;
      if (await blockedPair(db, me.id, other)) return fail("cant_message", 403);
      scope = dmScope(me.id, other);
    }

    if (m[1] === "react") {
      const e = String(b.emoji || "");
      if (e && !REACTIONS.includes(e)) return fail("bad_request", 400);
      const cur = await db.prepare("SELECT emoji, created_at FROM msg_reactions WHERE scope_kind=? AND msg_id=? AND user_id=?").bind(kind, id, me.id).first();
      const last = await db.prepare("SELECT COUNT(*) AS n FROM msg_reactions WHERE user_id=? AND created_at>?").bind(me.id, now - 60000).first();
      if (last.n >= 40) return fail("slow_down", 429);
      if (!e || (cur && cur.emoji === e)) await db.prepare("DELETE FROM msg_reactions WHERE scope_kind=? AND msg_id=? AND user_id=?").bind(kind, id, me.id).run();
      else await db.prepare("INSERT INTO msg_reactions(scope_kind,msg_id,user_id,emoji,created_at) VALUES(?,?,?,?,?) ON CONFLICT(scope_kind,msg_id,user_id) DO UPDATE SET emoji=excluded.emoji, created_at=excluded.created_at").bind(kind, id, me.id, e, now).run();
      const rows = (await db.prepare("SELECT emoji AS e, COUNT(*) AS n, MAX(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS me FROM msg_reactions WHERE scope_kind=? AND msg_id=? GROUP BY emoji ORDER BY MIN(created_at)").bind(me.id, kind, id).all()).results || [];
      await bump(env, scope);
      return json({ ok: true, rx: rows.map((r) => [r.e, r.n, r.me]) });
    }
    return fail("not_found", 404);
  } catch (e) {
    console.error("msgx", String(e && e.message).slice(0, 200));
    return fail("server", 500);
  }
}
