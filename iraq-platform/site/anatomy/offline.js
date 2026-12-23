/* مختبر التشريح بلا إنترنت (2026-12-09): بعد أن تُفتح اللعبة ويهدأ الجهاز يحمّل ملفاتها في الخلفية ملفاً ملفاً
   (sw.js يحفظها في ms-anatomy-1 فتعمل لاحقاً بلا إنترنت). لا يبدأ إن كان توفير البيانات مفعّلاً أو الاتصال 2G
   أو التخزين فوق 75٪ أو أُطفئ «العمل بلا إنترنت» (ms.autoOffline = "0"). يتوقف عند أول فشل ويكمل في الزيارة التالية. */
(function () {
  "use strict";
  if (!("serviceWorker" in navigator) || !window.fetch) return;
  // يسجَّل العامل هنا أيضاً: من فتح المختبر برابط مباشر لم يمرّ بالرئيسية فلا يكون عنده
  if (/^https?:/.test(location.protocol)) navigator.serviceWorker.register("/sw.js").catch(function () {});
  var asked = "";
  try { asked = localStorage.getItem("ms.autoOffline") || ""; } catch (e) {}
  if (asked === "0") return;
  var c = navigator.connection || {};
  // 85 ميغا: سفاري لا يخبرنا هل الشبكة Wi-Fi أم بيانات الهاتف، فلا تحميل تلقائي عند الجهل إلا إن فعّله الطالب بنفسه
  if (asked !== "1" && c.type !== "wifi" && c.type !== "ethernet") return;
  if (c.saveData || c.type === "cellular" || /(^|-)2g$/.test(c.effectiveType || "")) return; // 85 ميغا: على Wi-Fi فقط حين يُعرف نوع الشبكة

  function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function idle() { return new Promise(function (ok) { (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(ok, { timeout: 8000 }); }); }
  function roomy() {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(true);
    return navigator.storage.estimate().then(function (e) { return !e.quota || e.usage / e.quota < 0.75; }, function () { return true; });
  }
  function onlineNow() { return navigator.onLine !== false && document.visibilityState !== "hidden"; }

  function list() {
    return Promise.all([
      fetch("game/manifest.json").then(function (r) { return r.json(); }),
      fetch("offline-files.json").then(function (r) { return r.json(); }).catch(function () { return []; })
    ]).then(function (x) {
      var v = x[0].versions || {}, urls = [];
      // الشيفرة والبيانات أولاً (تحمل ?v= كما تطلبها اللعبة ليتطابق الحفظ)، ثم الصور
      Object.keys(v).forEach(function (k) {
        if (/^data\//.test(k)) urls.push("/anatomy/game/" + k + "?v=" + v[k]);
      });
      return urls.concat(x[1].map(function (f) { return "/anatomy/game/" + f; }));
    });
  }

  function run() {
    return list().then(function (urls) {
      var i = 0, fails = 0;
      function next() {
        if (i >= urls.length || fails >= 3) return;
        if (!onlineNow()) return sleep(5000).then(next);
        return roomy().then(function (ok) {
          if (!ok) return;
          var u = urls[i++];
          return fetch(u).then(function (r) { if (!r.ok) fails++; return r.arrayBuffer(); }).catch(function () { fails++; })
            .then(function () { return sleep(150); }).then(next);
        });
      }
      return next();
    });
  }

  navigator.serviceWorker.ready.then(function () { return sleep(6000); }).then(idle).then(function () {
    try { if (sessionStorage.getItem("anatomyWarm")) return; sessionStorage.setItem("anatomyWarm", "1"); } catch (e) {}
    return run();
  }).catch(function () {});
})();
