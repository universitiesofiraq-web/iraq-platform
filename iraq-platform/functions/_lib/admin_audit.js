// functions/_lib/admin_audit.js — سجل ما يفعله الإداريون بالحسابات والبلاغات. لا يُكتب فيه نص بلاغ ولا بريد.
export async function adminAudit(env, actorId, targetId, action, detail, now = Date.now()) {
  try {
    await env.DB.prepare("INSERT INTO admin_audit (at,actor_id,target_id,action,detail) VALUES (?,?,?,?,?)")
      .bind(now, actorId, targetId || null, action, detail ? JSON.stringify(detail).slice(0, 500) : null).run();
  } catch (e) { console.error("admin_audit", String(e && e.message).slice(0, 120)); }
}
