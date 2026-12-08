// functions/_lib/origin.js — فحص «نفس الأصل» (حماية CSRF) في مكان واحد.
// ثلاثة أنماط كما كانت في المسارات قبل التوحيد؛ لا تغيّر نمط مسار دون قرار المالك.
// الكوكي HttpOnly; SameSite=Lax (auth.js) خط حماية إضافي.

const ownOrigin = (req) => new URL(req.url).origin;

/* متساهل: Origin غائب أو فارغ مقبول، وإن وُجد يجب أن يطابق أصل الطلب. */
export function sameOriginOrAbsent(req) {
  const o = req.headers.get("origin");
  return !o || o === ownOrigin(req);
}

/* صارم: Origin مطلوب ويجب أن يطابق أصل الطلب. */
export function sameOriginStrict(req) {
  return req.headers.get("origin") === ownOrigin(req);
}

/* Origin مطابق، أو بلا Origin مع Sec-Fetch-Site = same-origin/none؛ cross-site مرفوض دائماً. */
export function sameOriginOrFetchSite(req) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if (origin && origin !== ownOrigin(req)) return false;
  if (site === "cross-site") return false;
  return !!origin || site === "same-origin" || site === "none";
}
