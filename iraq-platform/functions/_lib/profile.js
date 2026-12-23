// functions/_lib/profile.js — الملف الشخصي: GET /api/profile/overview وGET|POST /api/profile/username.
// الصورة والاسم الظاهر في avatar.js، والقسم والمرحلة في catalog.js (بمدة الانتظار بين تغييرين).
import { overview } from "./overview.js";
import { handleUsername } from "./username.js";

const fail = (error, status) => new Response(JSON.stringify({ ok: false, error }), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export async function handleProfile(req, env, opts = {}) {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (path !== "/api/profile/overview" && path !== "/api/profile/username") return null;
  if (!env.DB) return fail("not_configured", 503);
  const now = (opts.now || Date.now)();
  const user = await opts.currentUser(req, env, now);
  if (!user) return fail("unauthorized", 401);
  if (path === "/api/profile/username") return handleUsername(req, env, user, now);
  if (req.method !== "GET") return fail("not_found", 404);
  return new Response(JSON.stringify(await overview(env, user, now)), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
