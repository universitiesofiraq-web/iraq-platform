// functions/_lib/msgaccess.js — من يدخل أي محادثة: مصدر واحد تستعمله كل مسارات المراسلة (رسائل، انتظار، وسائط، تفاعل، تصويت، بحث، توجيه).
// المجموعة: عضو في chat_members، والمجموعة فعّالة، ومرحلته الحالية مرحلتها أو يديرها بنطاقه.
// الخاص: للطرفين فقط؛ محادثة قائمة أو من يحق له بدؤها (زميل القسم، ممثل يغطّيه، أو ممثل يغطّي مكان الطالب).
import { policy as scopePolicy } from "./scope.js";

export const idOf = (v) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
export const shortName = (n) => String(n || "طالب").trim().split(/\s+/).slice(0, 2).join(" ");

/* صف العضوية أو null (بلا فحص المرحلة) */
export async function memberRoom(env, userId, groupId) {
  return env.DB.prepare(`SELECT g.id, g.name, g.stage_id, g.created_by, p.stage_id AS profile_stage_id, m.last_read_id, m.muted
    FROM chat_groups g JOIN chat_members m ON m.group_id=g.id AND m.user_id=?
    LEFT JOIN user_profile p ON p.user_id=m.user_id
    WHERE g.id=? AND g.active=1`).bind(userId, groupId).first();
}
/* { stage_id, ... } إن كان يحق له قراءة المجموعة الآن، وإلا null */
export async function groupAccess(env, user, groupId, opts = {}) {
  const id = idOf(groupId);
  const g = id && await memberRoom(env, user.id, id);
  if (!g) return null;
  if (g.profile_stage_id === g.stage_id) return g;
  return (await canManageStage(env, user, g.stage_id, opts)) ? g : null;
}
export async function canManageStage(env, user, stageId, opts = {}) {
  return (await (opts.policy || scopePolicy)(env, user)).manage("stage", stageId);
}
export const roomOk = async (env, user, groupId, opts) => !!(await groupAccess(env, user, groupId, opts));

/* ---------- الخاص ---------- */
export async function placeOf(db, uid) {
  return db.prepare(`SELECT p.stage_id AS st, s.department_id AS d, dp.college_id AS c, cl.university_id AS u
    FROM user_profile p LEFT JOIN stages s ON s.id=p.stage_id LEFT JOIN departments dp ON dp.id=s.department_id
    LEFT JOIN colleges cl ON cl.id=dp.college_id WHERE p.user_id=?`).bind(uid).first();
}
export const COVER = "(s.type='stage' AND s.node_id=?) OR (s.type='department' AND s.node_id=?) OR (s.type='college' AND s.node_id=?) OR (s.type='university' AND s.node_id=?)";
export const cover = (pl) => [pl && pl.st || -1, pl && pl.d || -1, pl && pl.c || -1, pl && pl.u || -1];

/* هل يحق لي بدء محادثة جديدة مع peer؟ زميل في قسمي، أو ممثل يغطّيني، أو أنا ممثل يغطّي مكانه (نطاقي فقط، لا المنصة كلها). */
export async function mayStart(db, meId, myPlace, peer) {
  const pp = await placeOf(db, peer);
  if (myPlace && pp && myPlace.d && myPlace.d === pp.d) return true;
  const rep = (who, place) => db.prepare(`SELECT 1 AS x FROM scopes s WHERE s.user_id=? AND s.level='rep' AND (${COVER}) LIMIT 1`).bind(who, ...cover(place)).first();
  if (await rep(peer, myPlace)) return true;
  return !!(pp && await rep(meId, pp));
}
export const pair = (x, y) => (x < y ? [x, y] : [y, x]);
export const hasThread = async (db, a, b) => !!(await db.prepare("SELECT 1 AS x FROM dm_threads WHERE a_id=? AND b_id=?").bind(...pair(a, b)).first());
export const dmOk = async (db, meId, peer) => (await hasThread(db, meId, peer)) || mayStart(db, meId, await placeOf(db, meId), peer);
export const blockedPair = async (db, a, b) => !!(await db.prepare("SELECT 1 AS x FROM dm_blocks WHERE (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1)").bind(a, b).first());

/* أعضاء المجموعة الذين يحق لهم قراءتها الآن (لقائمة «@» وإشعاراتها): الاسم الظاهر والصورة فقط */
export async function membersOf(env, groupId, ids) {
  const some = ids ? ` AND u.id IN (${ids.map((_, i) => "?" + (i + 2)).join(",")})` : "";
  const rows = (await env.DB.prepare(`SELECT u.id, COALESCE(NULLIF(a.display_name,''), u.name) AS name, CASE WHEN a.avatar IS NULL THEN 0 ELSE a.updated_at END AS av, m.muted
    FROM chat_members m JOIN chat_groups g ON g.id=m.group_id AND g.active=1 JOIN users u ON u.id=m.user_id AND u.active=1
    JOIN stages st ON st.id=g.stage_id JOIN departments d ON d.id=st.department_id JOIN colleges c ON c.id=d.college_id
    LEFT JOIN user_profile p ON p.user_id=u.id LEFT JOIN user_avatars a ON a.user_id=u.id
    WHERE m.group_id=?1 AND (p.stage_id=g.stage_id OR EXISTS (SELECT 1 FROM scopes s WHERE s.user_id=u.id AND s.level='rep' AND
      ((s.type='stage' AND s.node_id=st.id) OR (s.type='department' AND s.node_id=d.id) OR (s.type='college' AND s.node_id=c.id) OR (s.type='university' AND s.node_id=c.university_id))))${some}
    ORDER BY name LIMIT 500`).bind(groupId, ...(ids || [])).all()).results || [];
  return rows.map((r) => ({ id: r.id, name: shortName(r.name), av: r.av, muted: r.muted }));
}
