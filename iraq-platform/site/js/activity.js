/* js/activity.js — وقت استعمال المنصة لصاحب الحساب (يراه في ملفه الشخصي).
   يعدّ الثواني والصفحة ظاهرة فقط، ويرسلها كل خمس دقائق وعند إخفاء الصفحة. الخادم لا يقبل أكثر من الوقت المنقضي. */
(function () {
  "use strict";
  if (window.IqActivity) return;
  window.IqActivity = true;
  var STUDY = /\/(pdf-notes|dafter|study|study-assistant|assistant|qbank)(\.html)?$/.test(location.pathname);
  var seconds = 0, last = Date.now(), off = false;
  function tick() {
    var now = Date.now(), d = (now - last) / 1000;
    last = now;
    if (document.visibilityState === "visible" && d < 90) seconds += d; // قفزة أطول = الجهاز كان نائماً
  }
  function send() {
    if (off || seconds < 20 || navigator.onLine === false) return;
    var s = Math.min(330, Math.round(seconds)); seconds = 0;
    fetch("/api/auth/ping", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ site: s, study: STUDY ? s : 0 }) })
      .then(function (r) { if (r.status === 401) off = true; }, function () { /* يُهمل */ });
  }
  setInterval(function () { tick(); if (seconds >= 300) send(); }, 15000);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { seconds += Math.min(90, (Date.now() - last) / 1000); last = Date.now(); send(); } else last = Date.now();
  });
})();
