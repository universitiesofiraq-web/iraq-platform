/* js/exams.js — التقويم والامتحانات لمرحلة الطالب. الصلاحية تُفحص في الخادم (/api/exams): الطالب مرحلته فقط،
   والمسؤول أي مرحلة في نطاقه بـ?stage_id=، ولكل امتحان can إن كان له تعديله. */
(function () {
  "use strict";
  var t = function (s) { return window.SchedT ? SchedT(s) : s; };
  var lang = function () { return (document.documentElement.lang || "ar").slice(0, 2); };
  var DOW = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"]; // الأسبوع الجامعي يبدأ السبت
  var KIND = { theory: "نظري", practical: "عملي", quiz: "اختبار قصير", other: "أخرى" };
  var items = [], admin = false, canAll = false, view = null, STAGE = null, subjects = null;
  var asked = new URLSearchParams(location.search).get("stage_id") || "";
  var q = function () { return /^\d+$/.test(asked) ? "?stage_id=" + asked : ""; };
  function skip(n) { n.setAttribute("data-i18n-skip", ""); return n; } // نص كتبه المسؤول: لا يُترجم

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function locale() { return { ar: "ar-IQ-u-nu-latn", fa: "fa-IR-u-nu-latn", en: "en-GB" }[lang()] || "ar"; }
  function fmt(d, o) { try { return d.toLocaleDateString(locale(), o); } catch (e) { return iso(d); } }
  function daysFrom(s, today) { return Math.round((parse(s) - parse(today)) / 864e5); }
  function countdown(n) {
    var L = lang();
    if (n === 0) return L === "en" ? "Today" : L === "fa" ? "امروز" : "اليوم";
    if (n === 1) return L === "en" ? "Tomorrow" : L === "fa" ? "فردا" : "غداً";
    return L === "en" ? "In " + n + " days" : L === "fa" ? n + " روز دیگر" : n === 2 ? "بعد يومين" : "بعد " + n + (n % 100 >= 3 && n % 100 <= 10 ? " أيام" : " يوماً");
  }

  /* ---------- إضافة الامتحان إلى تقويم الجهاز (ملف .ics) ---------- */
  function ics(x) {
    var d = x.date.replace(/-/g, ""), esc = function (s) { return String(s).replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"); };
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dufatna//Exams//AR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", "UID:exam-" + x.id + "@dufatna", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"];
    if (x.start) {
      var h = x.start.replace(":", ""), end = ("0" + ((+x.start.slice(0, 2) + 2) % 24)).slice(-2) + x.start.slice(3);
      L.push("DTSTART:" + d + "T" + h + "00", "DTEND:" + d + "T" + end + "00");
    } else {
      var nx = parse(x.date); nx.setDate(nx.getDate() + 1);
      L.push("DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + iso(nx).replace(/-/g, ""));
    }
    L.push("SUMMARY:" + esc(x.subject + " — " + (KIND[x.kind] || KIND.other)));
    if (x.room) L.push("LOCATION:" + esc(x.room));
    if (x.note) L.push("DESCRIPTION:" + esc(x.note));
    L.push("BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:" + esc(x.subject), "END:VALARM", "END:VEVENT", "END:VCALENDAR");
    return L.join("\r\n");
  }
  function download(x) {
    var blob = new Blob([ics(x)], { type: "text/calendar;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "exam-" + x.date + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  function fetchJson(url, opts) {
    return fetch(url, Object.assign({ credentials: "same-origin", cache: "no-store" }, opts || {})).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; });
    }, function () { return { __status: 0, error: "network" }; });
  }
  function post(path, body) {
    return fetchJson("api/exams" + (path ? "/" + path : ""), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  }

  /* ---------- بطاقة امتحان ---------- */
  var IC = {
    cal: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/>'
  };
  function icon(name) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "ex-ico");
    s.innerHTML = IC[name]; return s;
  }
  function card(x, today, past) {
    var c = el("article", "ex-card k-" + x.kind); c.id = "ex-" + x.id;
    var d = parse(x.date), dt = el("div", "ex-date");
    dt.appendChild(el("b", "", String(d.getDate())));
    dt.appendChild(el("span", "", fmt(d, { month: "short" })));
    c.appendChild(dt);

    var info = el("div", "ex-info");
    var top = el("div", "ex-top");
    var ttl = el("strong", "ex-title"); var tb = skip(document.createElement("bdi")); tb.textContent = x.subject; ttl.appendChild(tb);
    var tag = el("div", "ex-tags");
    tag.appendChild(el("span", "ex-kind", t(KIND[x.kind] || KIND.other)));
    if (!past) { var n = daysFrom(x.date, today); tag.appendChild(el("span", "ex-count" + (n <= 3 ? " is-soon" : ""), countdown(n))); }
    top.appendChild(ttl); top.appendChild(tag);
    info.appendChild(top);

    var dl = el("dl", "ex-details");
    function row(ic, label, val) {
      var r = el("div", "ex-row" + (val ? "" : " is-empty"));
      var chip = el("span", "ex-chipico"); chip.appendChild(icon(ic)); r.appendChild(chip);
      var box = el("div", "ex-rowtxt");
      box.appendChild(el("dt", "", t(label)));
      var dd = el("dd", "", val || t("لم يُحدَّد بعد")); if (val) { dd.setAttribute("dir", "auto"); skip(dd); }
      box.appendChild(dd); r.appendChild(box); dl.appendChild(r);
    }
    if (!x.stage) tag.appendChild(el("span", "ex-kind", t("كل المراحل")));
    row("cal", "اليوم والتاريخ", fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    row("clock", "وقت البدء", x.start);
    row("pin", "مكان الامتحان", x.room);
    info.appendChild(dl);
    if (x.note) {
      var nt = el("div", "ex-note"); var ni = el("span", "ex-chipico"); ni.appendChild(icon("note")); nt.appendChild(ni);
      var nb = el("div", "ex-rowtxt"); nb.appendChild(el("dt", "", t("ملاحظات الامتحان"))); var nd = el("dd", "", x.note); nd.setAttribute("dir", "auto"); skip(nd); nb.appendChild(nd);
      nt.appendChild(nb); info.appendChild(nt);
    }

    var foot = el("div", "ex-foot");
    var links = el("div", "ex-links");
    if (x.course) { var a = el("a", "ex-link", t("محاضرات المادة")); a.href = "course.html?id=" + encodeURIComponent(x.course) + "&dept=" + STAGE.department_id + "&stage=" + STAGE.number; links.appendChild(a); }
    if (!past) { var cb = el("button", "ex-link", t("إضافة إلى التقويم")); cb.type = "button"; cb.onclick = function () { download(x); }; links.appendChild(cb); }
    foot.appendChild(links);
    if (x.can) {
      var ad = el("div", "ex-admin");
      var e = el("button", "ex-btn is-sm", t("تعديل")); e.type = "button"; e.onclick = function () { openForm(x); };
      var r = el("button", "ex-btn is-sm is-danger", t("حذف")); r.type = "button"; r.onclick = function () { remove(x); };
      if (!past) ad.appendChild(e); ad.appendChild(r);
      if (!past) { var m = el("button", "ex-btn is-sm", t("إرسال تذكير")); m.type = "button"; m.onclick = function () { remind(x, m); }; ad.appendChild(m); }
      foot.appendChild(ad);
    }
    if (links.childNodes.length || x.can) info.appendChild(foot);
    c.appendChild(info);
    return c;
  }

  function renderLists() {
    var today = iso(new Date()), up = $("exList"), past = $("exPast");
    up.textContent = ""; past.textContent = "";
    var coming = items.filter(function (x) { return x.date >= today; });
    var gone = items.filter(function (x) { return x.date < today; }).reverse();
    if (!coming.length) up.appendChild(el("p", "ex-empty", t("لا امتحانات قادمة.")));
    coming.forEach(function (x) { up.appendChild(card(x, today, false)); });
    gone.forEach(function (x) { past.appendChild(card(x, today, true)); });
    $("exPastBox").hidden = !gone.length;
  }

  /* ---------- التقويم الشهري (الأسبوع يبدأ السبت) ---------- */
  function renderCal() {
    var cal = $("exCal"), today = iso(new Date());
    cal.textContent = "";
    var first = new Date(view.y, view.m, 1);
    $("exMonthLabel").textContent = fmt(first, { month: "long", year: "numeric" });
    DOW.forEach(function (d) { cal.appendChild(el("div", "ex-dow", t(d))); });
    var lead = (first.getDay() + 1) % 7, total = Math.ceil((lead + new Date(view.y, view.m + 1, 0).getDate()) / 7) * 7;
    var by = {};
    items.forEach(function (x) { (by[x.date] = by[x.date] || []).push(x); });
    for (var i = 0; i < total; i++) {
      var d = new Date(view.y, view.m, 1 - lead + i), key = iso(d);
      var cell = el("div", "ex-day" + (d.getMonth() !== view.m ? " is-out" : "") + (key === today ? " is-today" : ""));
      cell.appendChild(el("span", "ex-num", String(d.getDate())));
      (by[key] || []).forEach(function (x) {
        var chip = el("button", "ex-chip k-" + x.kind, x.subject);
        chip.type = "button"; skip(chip); chip.setAttribute("aria-label", x.subject + "، " + fmt(d, { day: "numeric", month: "long" })); chip.title = x.subject + " — " + t(KIND[x.kind] || KIND.other);
        chip.onclick = function () { var c = $("ex-" + x.id); if (!c) return; if ($("exPast").contains(c)) $("exPastBox").open = true; c.scrollIntoView({ behavior: "smooth", block: "center" }); c.tabIndex = -1; c.focus({ preventScroll: true }); };
        cell.appendChild(chip);
      });
      cal.appendChild(cell);
    }
  }

  /* ---------- الإضافة والتعديل والحذف (المشرف) ---------- */
  /* مواد المرحلة للاختيار: تُطلب مرة واحدة عند فتح النموذج */
  function loadSubjects() {
    if (!subjects) subjects = fetchJson("api/catalog/subjects?department_id=" + STAGE.department_id).then(function (d) {
      if (!d.ok) { subjects = null; return []; }
      return (d.items || []).filter(function (s) { return s.stage === STAGE.number; });
    });
    return subjects;
  }
  function openForm(x) {
    var f = $("exForm"); f.reset(); $("exErr").hidden = true;
    f.dataset.id = x ? x.id : ""; f.dataset.course = x && x.subject_id || "";
    $("exDlgTitle").textContent = t(x ? "تعديل امتحان" : "إضافة امتحان");
    var st = f.stage; st.textContent = "";
    [[STAGE.number, t("المرحلة") + " " + STAGE.number], ["", t("كل المراحل")]].forEach(function (o) { var n = el("option", "", o[1]); n.value = o[0]; st.appendChild(n); });
    $("exStageRow").hidden = !canAll;
    f.date.min = iso(new Date());
    if (x) { f.subject.value = x.subject; f.kind.value = x.kind; f.date.value = x.date; f.start.value = x.start || ""; f.room.value = x.room || ""; f.note.value = x.note || ""; st.value = x.stage || ""; }
    else f.date.value = iso(new Date());
    var s = f.subject_id; skip(s); s.textContent = ""; var none = el("option", "", t("بلا مادة محددة")); none.value = ""; s.appendChild(none);
    loadSubjects().then(function (list) {
      if (s.options.length > 1) return;
      list.forEach(function (c) { var o = el("option", "", c.name_ar); o.value = c.id; s.appendChild(o); });
      s.value = f.dataset.course; if (s.selectedIndex < 0) s.value = "";
    });
    $("exDlg").showModal();
  }
  function save(ev) {
    ev.preventDefault();
    var f = $("exForm"), id = f.dataset.id ? +f.dataset.id : null, btn = f.querySelector('[type="submit"]');
    var body = { title: f.subject.value, subject_id: f.subject_id.value ? +f.subject_id.value : +f.dataset.course && f.subject_id.options.length < 2 ? +f.dataset.course : null, kind: f.kind.value, exam_date: f.date.value, exam_time: f.start.value, place: f.room.value, note: f.note.value, stage: f.stage.value ? +f.stage.value : null, department_id: STAGE.department_id, notify: f.notify.checked };
    if (id) body.id = id;
    btn.disabled = true;
    post(id ? "update" : "", body).then(function (d) {
      btn.disabled = false;
      if (d.__status === 200 && d.ok) { $("exDlg").close(); if (window.MS) MS.toast(t("حُفظ الامتحان")); load(); return; }
      var e = $("exErr"), M = { bad_date: "التاريخ غير صحيح أو قديم.", bad_time: "الوقت غير صحيح.", bad_request: "اكتب اسم الامتحان.", bad_subject: "هذه المادة ليست من هذه المرحلة.", forbidden: "هذه المرحلة خارج نطاق صلاحيتك.", unauthorized: "انتهت الجلسة. سجّل الدخول مرة أخرى.", too_many: "وصلت امتحانات القسم إلى الحد الأقصى.", network: "لا اتصال بالإنترنت." };
      e.hidden = false; e.textContent = t(M[d.error] || "تعذّر الحفظ. حاول لاحقاً.");
    });
  }
  function remind(x, btn) {
    if (!window.confirm(t("إرسال تذكير بهذا الامتحان إلى الطلاب؟") + "\n" + x.subject)) return;
    btn.disabled = true;
    post("remind", { id: x.id }).then(function (d) {
      btn.disabled = false;
      window.alert(t(d.ok ? "أُرسل التذكير لمن فعّل الإشعارات." : d.error === "too_soon" ? "أُرسل تذكير بهذا الامتحان قبل قليل. حاول بعد ساعات." : "تعذّر إرسال التذكير. حاول لاحقاً."));
    });
  }
  function remove(x) {
    if (!window.confirm(t("حذف هذا الامتحان؟") + "\n" + x.subject)) return;
    post("delete", { id: x.id }).then(function (d) { if (d.__status === 200 && d.ok) load(); else window.alert(t("تعذّر الحذف. حاول لاحقاً.")); });
  }

  function gate(kind) {
    $("exBody").hidden = true; $("exAdd").hidden = true; $("exLoad").hidden = true;
    var g = $("exGate"); g.hidden = false;
    var h = g.querySelector("h2"), p = g.querySelector("p"), a = g.querySelector("a"); a.onclick = null;
    if (kind === "guest") { h.textContent = t("سجّل الدخول لرؤية الامتحانات"); p.textContent = t("تظهر لك امتحانات مرحلتك بعد تسجيل الدخول."); a.textContent = t("تسجيل الدخول"); a.href = "login.html?next=" + encodeURIComponent("exams.html" + location.search); }
    else if (kind === "no_stage") { h.textContent = t("اختر قسمك ومرحلتك أولاً"); p.textContent = t("تظهر الامتحانات لطلاب كل مرحلة بعد اختيارها في الحساب."); a.textContent = t("اختيار القسم والمرحلة"); a.href = "join.html"; }
    else if (kind === "forbidden") { h.textContent = t("هذه الامتحانات لمرحلة أخرى"); p.textContent = t("يمكنك رؤية امتحانات مرحلتك فقط."); a.textContent = t("افتح امتحانات مرحلتي"); a.href = "exams.html"; }
    else { h.textContent = t("تعذّر تحميل الامتحانات"); p.textContent = t("تحقق من اتصالك ثم أعد المحاولة."); a.textContent = t("إعادة المحاولة"); a.href = "#"; a.onclick = function (e) { e.preventDefault(); g.hidden = true; $("exLoad").hidden = false; load(); }; }
  }

  function load() {
    return fetchJson("api/exams" + q()).then(function (d) {
      if (d.__status === 401) return gate("guest");
      if (d.__status !== 200 || !d.ok) return gate(d.error);
      items = d.items || []; STAGE = d.stage; admin = !!d.canManage; canAll = !!d.canAll;
      skip($("exSem")).textContent = STAGE.department + " · " + t("المرحلة") + " " + STAGE.number;
      $("exBody").hidden = false; $("exGate").hidden = true; $("exLoad").hidden = true; $("exAdd").hidden = !admin;
      renderLists(); renderCal();
    });
  }

  function init() {
    $("exSem").textContent = "";
    var now = new Date(); view = { y: now.getFullYear(), m: now.getMonth() };
    $("exPrev").onclick = function () { view.m--; if (view.m < 0) { view.m = 11; view.y--; } renderCal(); };
    $("exNext").onclick = function () { view.m++; if (view.m > 11) { view.m = 0; view.y++; } renderCal(); };
    $("exForm").addEventListener("submit", save);
    $("exDlg").addEventListener("click", function (e) { if (e.target.hasAttribute("data-close") || e.target === $("exDlg")) $("exDlg").close(); });
    $("exAdd").onclick = function () { openForm(null); };
    load().then(function () { if (admin) stagePicker(); });
  }
  /* مسؤول عن أكثر من مرحلة: يختار المرحلة (القائمة من نطاقه في الخادم) */
  function stagePicker() {
    fetchJson("api/timetable/admin/stages").then(function (d) {
      if (!d.ok || (d.items || []).length < 2) return;
      var bar = $("exStageBar"), lab = el("label", "ex-stage", t("المرحلة") + ": "), sel = skip(el("select", "ex-field"));
      d.items.forEach(function (s) { var o = el("option", "", s.department + " · " + s.number); o.value = s.id; sel.appendChild(o); });
      if (!d.items.some(function (s) { return s.id === STAGE.id; })) { var o = el("option", "", STAGE.department + " · " + STAGE.number); o.value = STAGE.id; sel.insertBefore(o, sel.firstChild); }
      sel.value = STAGE.id;
      sel.onchange = function () { asked = sel.value; subjects = null; history.replaceState(null, "", "?stage_id=" + asked); load(); };
      lab.appendChild(sel); bar.replaceChildren(lab); bar.hidden = false;
    });
  }
  if (window.MS && MS.initHeader) { MS.initShared(); MS.initHeader(); } // الرأس والقائمة والشريط السفلي
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
