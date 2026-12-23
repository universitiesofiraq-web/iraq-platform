/* js/timetable-home.js — قسم «الجدول الأسبوعي» في الرئيسية، يُركَّب داخل <section id="ttHome" hidden></section>.
   يعرض محاضرات اليوم حتى تنتهي، ثم الغد، ثم أقرب يوم فيه محاضرات. بلا محاضرات منشورة: سطر واحد ينزل تحت «أحدث المحاضرات».
   لا يظهر للزائر ولا لمن لا مرحلة له. يحمّل css/timetable.css وjs/timetable.js (window.MTT) عند الحاجة فقط. */
(function () {
  "use strict";
  var box = document.getElementById("ttHome");
  if (!box || !window.fetch) return;
  function flag(k, on) {
    try { if (on === undefined) return localStorage.getItem(k) === "1"; if (on) localStorage.setItem(k, "1"); else localStorage.removeItem(k); } catch (e) { /* التخزين ممنوع */ }
    return false;
  }
  function css(href) {
    return new Promise(function (ok) {
      if (document.querySelector('link[href^="' + href + '"]')) return ok();
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href + "?v=1"; l.onload = l.onerror = function () { ok(); };
      var last = document.querySelector('link[href^="css/dfa.css"]'); if (last) last.before(l); else document.head.appendChild(l);
    });
  }
  function js(src, has) {
    return new Promise(function (ok, no) {
      if (has()) return ok();
      var s = document.createElement("script"); s.src = src + "?v=1"; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  fetch("api/timetable/access", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (a) {
    if (!a || !a.allowed) return;
    return Promise.all([css("css/timetable.css"), js("js/schedule-i18n.js", function () { return window.SchedT; }).then(function () { return js("js/timetable.js", function () { return window.MTT; }); })]).then(function () { start(a); });
  }).catch(function () { /* بلا اتصال: لا يظهر القسم */ });

  function start(a) {
    var M = window.MTT, el = M.el, t = M.t, timer = null;
    function link(cls, id, text, href) { var x = el("a", cls, t(text)); x.id = id; x.href = href; return x; }
    box.classList.add("tt"); box.setAttribute("aria-labelledby", "ttTitle"); box.textContent = "";
    var wrap = el("div", "container"), panel = el("div", "tt-panel"), head = el("div", "tt-head"), title = el("div", "tt-title"), tile = el("span", "tt-tile"), words = el("div");
    var h2 = el("h2", "", t("الجدول الأسبوعي")), sub = el("p", "tt-sub"), when = el("span"), stage = M.skip(el("span", "tt-sub-more", " • " + M.stageName(a.stage)));
    h2.id = "ttTitle"; sub.id = "ttSub"; sub.appendChild(when); sub.appendChild(stage); tile.appendChild(M.svg("calendar"));
    words.appendChild(h2); words.appendChild(sub); title.appendChild(tile); title.appendChild(words);
    var bar = el("div", "tt-toolbar"), hide = el("button", "tt-btn", t("إخفاء الجدول")), week = link("tt-btn tt-arrow", "ttWeekLink", "عرض الأسبوع كامل", "timetable.html");
    var arrow = el("span"); arrow.appendChild(M.svg("arrow")); week.insertBefore(arrow, week.firstChild); week.setAttribute("aria-label", t("عرض الأسبوع كامل"));
    hide.id = "ttHide"; hide.type = "button"; hide.setAttribute("aria-label", t("إخفاء الجدول"));
    if (a.canManage) bar.appendChild(link("tt-btn", "ttManage", "إدارة الجدول", "timetable-admin.html?stage_id=" + a.stage.id));
    bar.appendChild(hide); bar.appendChild(week);
    var note = el("p", "tt-note"), cards = el("div", "tt-cards"); note.hidden = true; cards.setAttribute("aria-live", "polite");
    head.appendChild(title); head.appendChild(bar); panel.appendChild(head); panel.appendChild(note); panel.appendChild(cards); wrap.appendChild(panel); box.appendChild(wrap);

    /* «إخفاء الجدول» يُحفظ على هذا الجهاز فقط، ويظهر زر صغير لإعادته */
    var restore = el("div", "container tt-restore-row"), show = el("button", "tt-btn tt-restore", t("إظهار الجدول الأسبوعي")); show.type = "button"; restore.classList.add("tt"); restore.appendChild(show);
    var spot = document.createComment("tt"); box.before(spot); box.after(restore);
    function place(empty) {
      box.classList.toggle("is-empty", empty);
      var latest = document.getElementById("latest"), ref = empty && latest ? latest : spot;
      if (ref.nextSibling !== box) { ref.after(box); box.after(restore); }
      flag("ms.ttEmpty", empty); // حتى لا تقفز الصفحة عند الفتح التالي
    }
    function paint() { var h = flag("ms.ttHide"); box.hidden = h; restore.hidden = !h; }
    hide.onclick = function () { flag("ms.ttHide", true); paint(); show.focus(); };
    show.onclick = function () { flag("ms.ttHide", false); paint(); hide.focus(); };
    if (flag("ms.ttEmpty")) place(true);
    paint(); load(true);

    function load(first) {
      var old = panel.querySelector(".tt-empty"); if (old) old.remove(); cards.hidden = false;
      if (first) { cards.textContent = ""; for (var s = 0; s < 3; s++) cards.appendChild(el("div", "tt-skel")); }
      var now = new Date(), today = M.iso(now);
      M.range(today, M.add(today, 8)).then(function (d) {
        cards.textContent = "";
        if (d.__status !== 200) {
          place(false); cards.hidden = true; when.textContent = t("تعذّر تحميل الجدول");
          var e = el("div", "tt-empty"), again = el("button", "tt-btn", t("إعادة المحاولة")); again.type = "button"; again.onclick = function () { load(true); }; e.appendChild(again); cards.after(e); return;
        }
        var list = d.items || [], pick = M.pickDay(list, now);
        note.hidden = !pick.next;
        if (pick.next) note.textContent = t("لا محاضرات غداً. هذه أقرب محاضرات:") + " " + M.dayName(pick.day) + " " + M.fmtDate(pick.day);
        place(!list.length);
        when.textContent = t(list.length ? pick.when : "لا محاضرات منشورة خلال الأسبوع القادم.");
        week.href = "timetable.html?date=" + pick.day;
        if (list.length && !pick.items.length) { cards.hidden = true; cards.after(el("div", "tt-empty", t("لا محاضرات غداً."))); }
        else pick.items.forEach(function (o, i) { cards.appendChild(M.card(o, i, true)); });
        cards.classList.add("tt-in");
        clearTimeout(timer); // بعد انتهاء آخر محاضرة اليوم (أو عند منتصف الليل) يتحوّل القسم وحده
        var at = new Date(now); if (pick.until) at.setHours(+pick.until.slice(0, 2), +pick.until.slice(3), 0, 0); else at.setHours(24, 0, 5, 0);
        timer = setTimeout(function () { load(false); }, Math.min(Math.max(at - Date.now(), 1000), 6 * 3600 * 1000));
      });
    }
  }
})();
