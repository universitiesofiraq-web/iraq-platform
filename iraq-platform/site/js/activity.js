/* js/activity.js — وقت الاستخدام: نبضة عند الفتح ثم كل 5 دقائق والصفحة ظاهرة. لا يُرسل اسم صفحة ولا محتوى.
   الخادم (admin_center.js) يحسب الوقت بين نبضتين متتاليتين. موعد آخر نبضة مشترك بين التبويبات. */
(function () {
  "use strict";
  if (window.IqActivity) return;
  window.IqActivity = 1;
  var KEY = "iq.act.t", GAP = 295000, study = /\/(study|pdf-notes)(\.html)?$/.test(location.pathname), timer = 0;
  function tick() {
    if (document.hidden || navigator.onLine === false) return;
    var last = 0; try { last = Number(localStorage.getItem(KEY)) || 0; } catch (e) { return; }
    if (Math.abs(Date.now() - last) < GAP) return;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { return; }
    fetch("/api/activity", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: study ? "study" : "site" }) })
      .then(function (r) { if (r.status === 401) clearInterval(timer); }).catch(function () { /* النبضة التالية */ });
  }
  timer = setInterval(tick, 15000);
  setTimeout(tick, 2500);
})();
