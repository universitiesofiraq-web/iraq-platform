/* عامل الخدمة: المنصة تفتح بسرعة على شبكة ضعيفة وتعمل بلا إنترنت.
   V  الصفحات (HTML وبيانات عامة): الشبكة بمهلة قصيرة ثم آخر نسخة؛ يُمسح القديم عند كل إصدار (غيّر V).
   S  الثابت: ملفات برقم إصدار (?v=) وصور وخطوط ومكتبات؛ يبقى بين الإصدارات فلا يُعاد تنزيله.
   U  ملفات المحاضرات العامة: الخادم يقرّر الصلاحية في كل فتح (ETag)، والمحفوظ يُفتح بلا اتصال.
   FILES ما حفظه الطالب بنفسه من صفحة المادة.
   لا يُحفظ أبداً: ‎/api/*‎ عدا ملفات المحاضرات المصرّح بها public، ولا القارئ ودفتري.
   A  ملفات مختبر التشريح: لا يطلبها إلا من وافق الخادم على حسابه (anatomy/index.html)، وتُمسح عند الخروج أو الرفض. */
var V = "ms-v73";
var S = "ms-static-1";
var U = "ms-uploads-1";
var A = "ms-anatomy-1";
var FILES = "ms-files-public";
var PAGE_TIMEOUT = 4000;
var SHELL = ["css/convert.css?v=1", "js/convert.js?v=1", "js/publish.js?v=1", "js/tour.js?v=1", "css/tour.css?v=1", "platform.html", "course.html", "semester.html", "study.html", "catalog.html", "offline.html", "profile.html", "timetable.html", "exams.html", "workspace.html", "assistant.html", "js/ai-chat.js?v=as2", "js/assistant-more.js?v=nf1", "js/assistant-page.js?v=as2", "css/ai-modal.css?v=as2", "assets/logo.png", "assets/brand.svg"];
var HEAVY = /^\/(?:assets|fonts|vendor)\/|\.(?:woff2?|ttf|pfb|bcmap|webp|avif|png|jpe?g|svg|ico)$/i;

/* الإشعارات في ملف مستقل: غيابه أو خطأ فيه لا يعطّل العمل بلا إنترنت */
try { if (typeof importScripts === "function") importScripts("/js/sw-push.js"); } catch (e) { /* بلا إشعارات */ }

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(V).then(function (c) { /* no-cache: نسأل الخادم دائماً، فلا تُثبَّت نسخة أبقاها المتصفح من منتصف نشر (ملف قديم تحت ?v= جديد) */
    return Promise.all(SHELL.map(function (u) { return Promise.resolve().then(function () { return c.add(new Request(u, { cache: "no-cache" })); }).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k === "ms-files" || (/^ms-v\d+$/.test(k) && k !== V); }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || req.cache === "no-store" || req.headers.has("range")) return;
  var url = new URL(req.url), path = url.pathname;
  if (url.origin !== location.origin) return;
  if (/^\/(?:dafter|pdf-notes)(?:\.html)?\/?$/.test(path) || path === "/sw.js") return;
  var uploadFile = /^\/api\/file\/[^/]+$/.test(path);
  if (/^\/api(?:\/|$)/.test(path) && !uploadFile) return;
  if (uploadFile) { e.respondWith(upload(req, url)); return; }
  if (/^\/anatomy\/(?:game\/manifest|offline-files)\.json$/.test(path)) { e.respondWith(networkFirst(req, url)); return; }
  if (/^\/anatomy\/game\//.test(path)) { e.respondWith(cacheFirst(req, A)); return; }
  if (/\.pdf$/i.test(path) || HEAVY.test(path)) { e.respondWith(cacheFirst(req, S)); return; }
  if (/\.(?:js|css)$/i.test(path) && url.search) { e.respondWith(savedThenRefresh(req, e)); return; }
  e.respondWith(networkFirst(req, url));
});

function open(name) { return caches.open(name).catch(function () { return null; }); }
function publicReply(res) {
  return res.status === 200 && !res.redirected && !/\b(?:private|no-store)\b/i.test(res.headers.get("cache-control") || "");
}
/* المضيف يرد بصفحة HTML على الملف المفقود: لا تُحفظ مكان سكربت أو صورة */
function wrongType(req, res) {
  return /\.(?!html)[a-z0-9]+$/i.test(new URL(req.url).pathname) && /text\/html/i.test(res.headers.get("content-type") || "");
}
function keep(name, req, res) {
  if (!publicReply(res) || wrongType(req, res)) return Promise.resolve();
  var copy = res.clone();
  return open(name).then(function (c) {
    if (!c) return;
    return c.put(req, copy).then(function () { return name === S || name === A ? dropOlder(c, req) : null; });
  }).catch(function () {});
}
/* إصدار جديد من ملف (?v= مختلف) يحذف نسخه السابقة */
function dropOlder(c, req) {
  var u = new URL(req.url);
  if (!u.search || !c.keys) return;
  return c.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { var o = new URL(k.url); return o.pathname === u.pathname && o.search !== u.search ? c.delete(k) : null; }));
  });
}
function cacheFirst(req, name) {
  return open(name).then(function (c) { return c && c.match(req); }).catch(function () {}).then(function (hit) {
    return hit || fetch(req).then(function (res) { keep(name, req, res); return res; });
  });
}
function savedThenRefresh(req, ev) {
  return open(S).then(function (c) { return c && c.match(req); }).catch(function () {}).then(function (hit) {
    var net = fetch(req, { cache: "no-cache" }).then(function (res) { var done = keep(S, req, res); return hit ? done : res; });
    if (!hit) return net.catch(function () { return anyVersion(req); });
    if (ev && ev.waitUntil) ev.waitUntil(net.catch(function () {}));
    return hit;
  });
}
/* بلا اتصال: صفحة محفوظة قد تطلب إصداراً لم يُحفظ؛ أقرب إصدار أفضل من صفحة بلا تنسيق */
function anyVersion(req) {
  return open(S).then(function (c) { return c && c.match(req, { ignoreSearch: true }); }).then(function (hit) { return hit || Response.error(); });
}
/* الصفحات: الأحدث من الشبكة، فإن تأخرت أو انقطعت فالنسخة المحفوظة */
function networkFirst(req, url) {
  var saved = function () { return open(V).then(function (c) { return c && c.match(req, { ignoreSearch: true }); }); };
  var net = fetch(req, { cache: "no-cache" }).then(function (res) { keep(V, req, res); return res; });
  return new Promise(function (ok, bad) {
    var settled = false, t = null;
    function done(fn, v) { if (settled) return; settled = true; if (t) clearTimeout(t); fn(v); }
    net.then(function (res) { done(ok, res); }, function () {
      saved().then(function (hit) { return hit || fallback(req, url); }).then(function (r) { done(ok, r); }, function (er) { done(bad, er); });
    });
    if (typeof setTimeout === "function") t = setTimeout(function () { saved().then(function (hit) { if (hit) done(ok, hit); }).catch(function () {}); }, PAGE_TIMEOUT);
  });
}
function fallback(req, url) {
  if (req.mode !== "navigate") return Promise.resolve(Response.error());
  return open(V).then(function (c) {
    if (!c) return null;
    var alt = /\.html$/.test(url.pathname) ? url.pathname.replace(/\.html$/, "") : url.pathname.replace(/\/$/, "") + ".html";
    return c.match(url.origin + alt, { ignoreSearch: true }).then(function (hit) { return hit || c.match(url.origin + "/offline.html"); });
  }).then(function (hit) { return hit || Response.error(); });
}

/* ملف محاضرة: نسأل الخادم «هل تغيّر؟» بالبصمة. 304 = المحفوظ صالح ويُفتح فوراً بلا تنزيل؛
   والملف الذي صار خاصاً أو حُذف يُمسح من الجهاز. */
function upload(req, url) {
  return open(U).then(function (c) {
    return Promise.resolve(c && c.match(req)).catch(function () {}).then(function (hit) {
      var tag = hit && hit.headers && hit.headers.get("etag"), ask = req;
      if (tag) { var h = new Headers(req.headers); h.set("if-none-match", tag); ask = new Request(req.url, { method: "GET", headers: h, credentials: req.credentials || "same-origin" }); }
      return fetch(ask, { cache: "no-cache" }).then(function (res) {
        if (tag && res.status === 304) return hit;
        if (publicReply(res) && /\bpublic\b/i.test(res.headers.get("cache-control") || "")) {
          var copy = res.clone();
          if (c) Promise.resolve(c.put(req, copy)).catch(function () {});
        } else if (res.status < 500) {
          if (c) Promise.resolve(c.delete(req)).catch(function () {});
          caches.open(FILES).then(function (f) { return f.delete(req); }).catch(function () {});
        }
        return res;
      }, function () {
        if (hit) return hit;
        if (url.search) return Response.error();
        return caches.open(FILES).then(function (f) { return f.match(req); }).then(function (saved) { return saved || Response.error(); });
      });
    });
  });
}
