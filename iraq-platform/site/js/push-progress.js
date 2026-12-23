/* js/push-progress.js — بعد نشر تبليغ: يكمل إرسال الإشعار دفعةً دفعة ويعرض كم جهازاً وصله.
   push = {job, devices} من ردّ النشر، أو غائب إن كانت الإشعارات غير مفعّلة على المنصة. */
(function () {
  "use strict";
  window.IqPushProgress = function (push, say) {
    if (!push || !push.job) return Promise.resolve();
    if (!push.devices) { say("لا يوجد جهاز فعّل الإشعارات بعد؛ التبليغ ظاهر داخل الموقع."); return Promise.resolve(); }
    var tries = 0, stuck = 0, last = -1;
    say("جارٍ إرسال الإشعار إلى " + push.devices + " جهاز…");
    function step() {
      return fetch("/api/push/drain", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ job: push.job }) })
        .then(function (r) { return r.ok ? r.json() : {}; }, function () { return {}; }).then(function (d) {
          var j = d.job, sum = j ? j.sent + j.failed : -1;
          stuck = sum === last ? stuck + 1 : 0; last = sum;
          if (j && j.done) return say("وصل الإشعار إلى خدمة الإرسال لـ " + j.sent + " من " + (j.sent + j.failed) + " جهاز.");
          if (stuck > 4 || ++tries > 300) return say("توقف الإرسال مؤقتاً، ويُستكمل تلقائياً أثناء استخدام المنصة.");
          if (j) say("جارٍ إرسال الإشعار: " + j.sent + " من " + push.devices + " جهاز. لا تغلق الصفحة.");
          return new Promise(function (ok) { setTimeout(ok, 700); }).then(step);
        });
    }
    return step();
  };
})();
