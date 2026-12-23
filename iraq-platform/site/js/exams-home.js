/* js/exams-home.js — بطاقة «الامتحان القادم» في الرئيسية (خلال 30 يوماً)، تُركَّب داخل <section id="examsHome" hidden></section>.
   امتحانات مرحلة صاحب الحساب فقط (/api/exams). لا يظهر شيء للزائر أو إن لم يوجد امتحان قريب. */
(function () {
  "use strict";
  var box = document.getElementById("examsHome");
  if (!box || !window.fetch) return;
  var t = function (s) { return window.SchedT ? SchedT(s) : s; };
  function css() {
    if (document.querySelector('link[href^="css/exams.css"]')) return Promise.resolve();
    return new Promise(function (ok) { var l = document.createElement("link"), last = document.querySelector('link[href^="css/dfa.css"]'); l.rel = "stylesheet"; l.href = "css/exams.css?v=1"; l.onload = l.onerror = function () { ok(); }; if (last) last.before(l); else document.head.appendChild(l); });
  }
  function words() {
    if (window.SchedT) return Promise.resolve();
    return new Promise(function (ok) { var s = document.createElement("script"); s.src = "js/schedule-i18n.js?v=1"; s.onload = s.onerror = function () { ok(); }; document.head.appendChild(s); });
  }
  var lang = function () { return (document.documentElement.lang || "ar").slice(0, 2); };
  var KIND = { theory: "نظري", practical: "عملي", quiz: "اختبار قصير", other: "أخرى" };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(d, o) { var loc = { ar: "ar-IQ-u-nu-latn", fa: "fa-IR-u-nu-latn", en: "en-GB" }[lang()] || "ar"; try { return d.toLocaleDateString(loc, o); } catch (e) { return iso(d); } }
  function countdown(n) {
    var L = lang();
    if (n === 0) return L === "en" ? "Today" : L === "fa" ? "امروز" : "اليوم";
    if (n === 1) return L === "en" ? "Tomorrow" : L === "fa" ? "فردا" : "غداً";
    return L === "en" ? "In " + n + " days" : L === "fa" ? n + " روز دیگر" : n === 2 ? "بعد يومين" : "بعد " + n + (n % 100 >= 3 && n % 100 <= 10 ? " أيام" : " يوماً");
  }
  var IC = {
    cal: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  fetch("api/exams/access", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (a) {
    return a && a.stage ? Promise.all([fetch("api/exams", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }), css(), words()]) : null;
  }).then(function (all) {
    var d = all && all[0];
    if (!d || !d.ok) return;
    var today = iso(new Date()), now = parse(today);
    var next = (d.items || []).filter(function (x) { var n = Math.round((parse(x.date) - now) / 864e5); return n >= 0 && n <= 30; })[0];
    if (!next) return;
    var n = Math.round((parse(next.date) - now) / 864e5), when = parse(next.date);
    var sec = el("div", "container"); box.setAttribute("aria-label", t("الامتحان القادم"));
    var a = el("a", "ex-card ex-home-card k-" + next.kind); a.href = "exams.html";
    var dt = el("div", "ex-date"); dt.appendChild(el("b", "", String(when.getDate()))); dt.appendChild(el("span", "", fmt(when, { month: "short" })));
    var info = el("div", "ex-info"), top = el("div", "ex-top");
    var ttl = el("strong", "ex-title"), tb = document.createElement("bdi"); tb.setAttribute("data-i18n-skip", ""); tb.textContent = next.subject; ttl.appendChild(tb);
    var tags = el("div", "ex-tags");
    tags.appendChild(el("span", "ex-kind", t("الامتحان القادم") + " · " + t(KIND[next.kind] || KIND.other)));
    tags.appendChild(el("span", "ex-count" + (n <= 3 ? " is-soon" : ""), countdown(n)));
    top.appendChild(ttl); top.appendChild(tags); info.appendChild(top);
    var dl = el("dl", "ex-details");
    function row(ic, label, val) {
      var r = el("div", "ex-row" + (val ? "" : " is-empty")), chip = el("span", "ex-chipico"), sv = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      sv.setAttribute("viewBox", "0 0 24 24"); sv.setAttribute("aria-hidden", "true"); sv.setAttribute("class", "ex-ico"); sv.innerHTML = IC[ic]; chip.appendChild(sv); r.appendChild(chip);
      var box = el("div", "ex-rowtxt"); box.appendChild(el("dt", "", t(label)));
      var dd = el("dd", "", val || t("لم يُحدَّد بعد")); if (val) { dd.setAttribute("dir", "auto"); dd.setAttribute("data-i18n-skip", ""); } box.appendChild(dd); r.appendChild(box); dl.appendChild(r);
    }
    row("cal", "اليوم والتاريخ", fmt(when, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    row("clock", "وقت البدء", next.start);
    row("pin", "مكان الامتحان", next.room);
    info.appendChild(dl);
    a.appendChild(dt); a.appendChild(info);
    sec.appendChild(a); box.textContent = ""; box.appendChild(sec); box.hidden = false;
  }).catch(function () {});
})();
