/* js/planner.js — مخطط الدراسة (workspace.html?view=planner). منقول من ميدكسا.
   شريط أسبوع واحد ← جدول اليوم المختار ← المهام ← وقت التركيز. البيانات كما كانت وتُزامن مع الحساب:
   ms.planner [{id,title,course,date,time,duration,kind,done,(lec)}] · ms.tasks [{id,title,done}] · ms.focus {remaining,end,(total,sid,label)}
   امتحانات المرحلة ومحاضراتها تأتي من الخادم لصاحب الحساب. نص الطالب يُكتب textContent فقط. */
window.IQ_VIEWS = window.IQ_VIEWS || {};
window.IQ_VIEWS.planner = function (w) {
  "use strict";
  var el = w.el, t = w.t, P = "ms.planner", T = "ms.tasks", F = "ms.focus", signed = false;
  document.body.classList.add("view-planner");

  /* ---------- أدوات صغيرة ---------- */
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function user(text) { var b = el("bdi", "", text); b.setAttribute("data-i18n-skip", ""); return b; }
  function clock(text, tag) { var b = el(tag || "bdi", "", text); b.dir = "ltr"; return b; }
  function iconBtn(cls, icon, label, fn) { var b = el("button", cls); b.type = "button"; b.setAttribute("aria-label", label); b.appendChild(typeof icon === "string" ? MS.quick.icon(icon, 20) : icon); b.addEventListener("click", fn); return b; }
  function svg(body, cls) { var s = el("span", cls || "ico"); s.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + "</svg>"; return s; }
  function pad(n) { return ("0" + n).slice(-2); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(x) { var p = String(x).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function plus(x, n) { var d = parse(x); d.setDate(d.getDate() + n); return iso(d); }
  function today() { return iso(new Date()); }
  function weekOf(x) { return plus(x, -((parse(x).getDay() + 1) % 7)); } // الأسبوع يبدأ السبت
  function fmt(x, o) { return parse(x).toLocaleDateString(t("ar-IQ-u-nu-latn", "en-GB", "fa-IR-u-ca-gregory-nu-latn"), o); }
  function mins(x) { var p = String(x || "").split(":"); return p.length === 2 ? +p[0] * 60 + +p[1] : 0; }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function many(n, one, two, few, lots) { return n === 1 ? one : n === 2 ? two : n + " " + (n % 100 >= 3 && n % 100 <= 10 ? few : lots); }
  function dur(n) {
    var h = Math.floor(n / 60), m = n % 60, parts = [];
    if (h) parts.push(t(many(h, "ساعة", "ساعتان", "ساعات", "ساعة"), h + " h", h + " ساعت"));
    if (m || !h) parts.push(h && m === 30 && MS.lang === "ar" ? "نصف" : t(many(m, "دقيقة", "دقيقتان", "دقائق", "دقيقة"), m + " min", m + " دقیقه"));
    return parts.join(t(" و", " ", " و ")).replace(/ /g, "\u00a0"); // المدة لا تنكسر على سطرين
  }
  function uid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2); }
  // القراءة من التخزين قبل كل تعديل: نافذة أخرى أو المزامنة قد تكون غيّرت القائمة
  function list(k) { var v = MS.load(k, []), seen = {}; return Array.isArray(v) ? v.filter(function (x) { if (!x || !x.id || seen[x.id]) return false; seen[x.id] = 1; return true; }) : []; } // دمج أول مزامنة قد يكرّر العنصر
  function change(k, fn) { var v = list(k); MS.save(k, fn(v) || v); }
  function byTime(a, b) { return String(a.time || "") < String(b.time || "") ? -1 : 1; }
  function patch(id, o) { change(P, function (all) { all.forEach(function (s) { if (s.id === id) Object.assign(s, o); }); }); }

  var KIND = { study: t("مذاكرة", "Study", "مطالعه"), revision: t("مراجعة", "Revision", "مرور"), exam: t("امتحان", "Exam", "امتحان") };
  var XK = { theory: t("نظري", "Theory", "نظری"), practical: t("عملي", "Practical", "عملی"), quiz: t("اختبار قصير", "Quiz", "کوییز"), other: "" };
  var day = today(), week = weekOf(day), shownToday = day, exams = [], lectures = {}, undo = null;

  /* ---------- الهيكل ---------- */
  var root = add(w.root, el("div", "pl")).lastChild, h1 = w.$("viewTitle");
  h1.textContent = t("مخطط الدراسة", "Study planner", "برنامه مطالعه"); document.title = h1.textContent + " | " + SITE.title;
  var head = el("section", "pl-week"), bar = el("div", "pl-bar"), range = el("h2", "pl-range"), score = el("p", "pl-score"), days = el("div", "pl-days");
  var back = el("button", "pl-today", t("اليوم", "Today", "امروز")); back.type = "button"; back.addEventListener("click", function () { go(today()); });
  var chev = '<path d="M9 5l7 7-7 7"/>';
  add(bar, add(el("div", "pl-when"), range, score), back,
    iconBtn("pl-step is-prev", svg(chev), t("الأسبوع السابق", "Previous week", "هفته قبل"), function () { step(-1); }),
    iconBtn("pl-step is-next", svg(chev), t("الأسبوع التالي", "Next week", "هفته بعد"), function () { step(1); }));
  days.setAttribute("role", "group"); days.setAttribute("aria-label", t("أيام الأسبوع", "Days of the week", "روزهای هفته"));
  add(head, bar, days); root.appendChild(head);
  var live = el("div", "pl-live"), dayBox = el("section", "pl-day"), side = el("div", "pl-side"), taskBox = el("section", "pl-tasks"), focusBox = el("section", "pl-focus");
  live.hidden = true; add(side, taskBox, focusBox); add(root, live, dayBox, side);

  function go(d) { day = d; week = weekOf(d); undo = null; drawWeek(); drawDay(); }
  function step(n) { go(plus(day, 7 * n)); }
  (function () { // السحب على شريط الأسبوع: الأسبوع التالي من جهة نهاية السطر
    var x0 = null, y0 = 0;
    head.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    head.addEventListener("touchend", function (e) {
      if (x0 === null) return; var c = e.changedTouches[0], dx = c.clientX - x0, dy = c.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) step((dx > 0) === (document.documentElement.dir === "rtl") ? 1 : -1);
    }, { passive: true });
  })();

  /* ---------- شريط الأسبوع ---------- */
  function examsOn(d) { return exams.filter(function (x) { return x.date === d; }); }
  function chip(cls, text) { var c = el("span", cls, text); c.dir = "auto"; c.setAttribute("data-i18n-skip", ""); return c; } // dir=auto حتى يُقصّ الاسم الإنجليزي من آخره
  function drawWeek() {
    var S = list(P), last = plus(week, 6), now = today(), inWeek = S.filter(function (s) { return s.date >= week && s.date <= last; }), done = inWeek.filter(function (s) { return s.done; }).length;
    var same = week.slice(0, 7) === last.slice(0, 7);
    range.textContent = MS.lang === "en" && same ? fmt(week, { day: "numeric" }) + " – " + fmt(last, { day: "numeric", month: "long" }) : fmt(week, same ? { day: "numeric" } : { day: "numeric", month: "long" }) + " – " + fmt(last, { day: "numeric", month: "long" });
    score.textContent = inWeek.length ? t("أُنجز " + done + " من " + inWeek.length + " هذا الأسبوع", done + " of " + inWeek.length + " done this week", done + " از " + inWeek.length + " انجام شد") : t("لا جلسات في هذا الأسبوع", "No sessions this week", "این هفته جلسه‌ای نیست");
    if (week !== weekOf(now) && inWeek.length) score.textContent = t("أُنجز " + done + " من " + inWeek.length, done + " of " + inWeek.length + " done", done + " از " + inWeek.length + " انجام شد");
    back.hidden = day === now; days.textContent = "";
    for (var i = 0; i < 7; i++) (function (d) {
      var its = inWeek.filter(function (s) { return s.date === d; }).sort(byTime), xs = examsOn(d), own = MS.load(MS.KEY.exam, "") === d;
      var b = el("button", "pl-d" + (d === day ? " is-on" : "") + (d === now ? " is-now" : "") + (d < now ? " is-past" : "")); b.type = "button";
      add(b, el("span", "pl-wd", fmt(d, { weekday: MS.lang === "en" ? "short" : "long" }).replace(/^ال/, "")), el("b", "", fmt(d, { day: "numeric" })));
      var dots = el("span", "pl-dots"), names = el("span", "pl-names");
      if (xs.length || own) dots.appendChild(el("i", "is-exam"));
      its.slice(0, xs.length || own ? 2 : 3).forEach(function (s) { dots.appendChild(el("i", (s.done ? "is-done" : "") + (s.kind === "exam" ? " is-exam" : ""))); });
      xs.slice(0, 1).forEach(function (x) { names.appendChild(chip("is-exam", x.subject)); });
      its.slice(0, 3 - Math.min(1, xs.length)).forEach(function (s) { names.appendChild(chip((s.done ? "is-done" : "") + (s.kind === "exam" ? " is-exam" : ""), s.title)); });
      dots.setAttribute("aria-hidden", "true"); names.setAttribute("aria-hidden", "true"); add(b, dots, names);
      b.setAttribute("aria-label", fmt(d, { weekday: "long", day: "numeric", month: "long" }) + "، " + t(its.length ? many(its.length, "جلسة واحدة", "جلستان", "جلسات", "جلسة") : "لا جلسات", its.length + " sessions", its.length + " جلسه") + (xs.length || own ? "، " + KIND.exam : ""));
      b.setAttribute("aria-pressed", String(d === day)); if (d === now) b.setAttribute("aria-current", "date");
      b.addEventListener("click", function () { go(d); days.children[(parse(d).getDay() + 1) % 7].focus({ preventScroll: true }); });
      days.appendChild(b);
    })(plus(week, i));
  }

  /* ---------- جدول اليوم ---------- */
  function row(kind, start, end) {
    var li = el("li", "pl-row is-" + kind), tm = el("span", "pl-time");
    if (start) tm.appendChild(clock(start, "b")); if (end) tm.appendChild(clock(end, "small"));
    return add(li, tm, el("span", "pl-node"));
  }
  function sessionRow(s, now) {
    var end = mins(s.time) + (+s.duration || 0), n = new Date(), m = n.getHours() * 60 + n.getMinutes(), current = s.date === now && !s.done && m >= mins(s.time) && m < end;
    var li = row(s.kind === "exam" ? "exam" : s.kind === "revision" ? "revision" : "study", s.time, hhmm(end)), c = MS.course(s.course);
    if (s.done) li.classList.add("is-done"); if (current) li.classList.add("is-current");
    var main = el("button", "pl-main"), sub = el("small"); main.type = "button"; main.addEventListener("click", function () { edit(s); });
    if (current) add(sub, el("em", "", t("الآن", "Now", "اکنون")), document.createTextNode(" ")); // المسافة تمنع اتصال الحروف
    sub.appendChild(document.createTextNode([KIND[s.kind] || KIND.study, c && w.name(c) !== s.title ? w.name(c) : "", dur(+s.duration || 0)].filter(Boolean).join(" · ")));
    add(main, add(el("strong"), user(s.title)), sub);
    var box = add(el("div", "pl-body"), main);
    if (c && s.lec && !s.done && c.lectures.some(function (l) { return l.number === s.lec; })) box.appendChild(w.link(t("افتح المحاضرة", "Open lecture", "باز کردن درس"), w.courseUrl(c) + "#lec-" + s.lec, "pl-open"));
    li.appendChild(box);
    if (s.date === now && !s.done && s.kind !== "exam") li.appendChild(iconBtn("pl-ic pl-play", svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'), t("ابدأ وقت التركيز: ", "Start focus: ", "شروع تمرکز: ") + s.title, function () { startFocus(+s.duration || 25, s); }));
    var ck = iconBtn("pl-ic pl-check", svg('<path d="M6.5 12.5l3.6 3.6 7.4-8"/>'), t("أُنجزت: ", "Done: ", "انجام شد: ") + s.title, function () { patch(s.id, { done: !s.done }); drawWeek(); drawDay(s.id); });
    ck.setAttribute("role", "checkbox"); ck.setAttribute("aria-checked", String(!!s.done)); ck.dataset.id = s.id; li.appendChild(ck);
    return li;
  }
  function suggestions() { // أحدث محاضرة غير مقروءة في كل مادة من كورس الطالب، وليست في المخطط
        var S = list(P), out = [];
    var cur = MS.currentSemester(); // محاضرات الكورس الحالي إن حُدِّد
    COURSES.forEach(function (c) {
      var best = null; if (cur && String(c.semester) !== String(cur)) return;
      c.lectures.forEach(function (l) {
        if (l.draft || !l.files.length || MS.progress.isRead(c.id, l.number) || S.some(function (s) { return s.course === c.id && s.lec === l.number; })) return;
        var a = l.files.map(function (f) { return f.added || ""; }).sort().pop(); if (!best || a > best.at) best = { c: c, l: l, at: a };
      });
      if (best) out.push(best);
    });
    return out.sort(function (a, b) { return a.at > b.at ? -1 : 1; }).slice(0, 3);
  }
  function drawDay(focusId) {
    var now = today(), S = list(P), its = S.filter(function (s) { return s.date === day; }).sort(byTime), xs = examsOn(day), own = MS.load(MS.KEY.exam, "") === day;
    dayBox.textContent = "";
    var hd = el("div", "pl-head"), h2 = el("h2", "", fmt(day, { weekday: "long", day: "numeric", month: "long" })), total = its.reduce(function (n, s) { return n + (+s.duration || 0); }, 0);
    var rel = day === now ? t("اليوم", "Today", "امروز") : day === plus(now, 1) ? t("غداً", "Tomorrow", "فردا") : day === plus(now, -1) ? t("أمس", "Yesterday", "دیروز") : "";
    var plusBtn = el("button", "btn btn-primary btn-sm pl-add"); plusBtn.type = "button"; add(plusBtn, MS.quick.icon("plus", 18), el("span", "", t("جلسة", "Session", "جلسه"))); plusBtn.setAttribute("aria-label", t("إضافة جلسة", "Add session", "افزودن جلسه")); plusBtn.addEventListener("click", function () { edit(); });
    add(hd, add(el("div"), h2, el("p", "", [rel, its.length ? t(many(its.length, "جلسة واحدة", "جلستان", "جلسات", "جلسة"), its.length + (its.length === 1 ? " session" : " sessions"), its.length + " جلسه") + "، " + dur(total) : ""].filter(Boolean).join(" · "))), plusBtn);
    dayBox.appendChild(hd);

    // ما لم يُنجز من الأيام السابقة (أسبوعان): نقل بضغطة مع تراجع
    if (day === now) {
      var late = S.filter(function (s) { return !s.done && s.kind !== "exam" && s.date < now && s.date >= plus(now, -14); });
      if (late.length || undo) {
        var p = el("div", "pl-late"), txt, btn;
        if (undo) {
          txt = t("نُقلت إلى اليوم", "Moved to today", "به امروز منتقل شد"); btn = w.button(t("تراجع", "Undo", "بازگردانی"), function () { undo.forEach(function (u) { patch(u.id, { date: u.date }); }); undo = null; drawWeek(); drawDay(); }, "pl-link");
        } else {
          txt = t(many(late.length, "جلسة واحدة لم تُنجز", "جلستان لم تُنجزا", "جلسات لم تُنجز", "جلسة لم تُنجز") + " قبل اليوم", late.length + " unfinished from earlier days", late.length + " جلسه از روزهای قبل مانده");
          btn = w.button(t("انقل إلى اليوم", "Move to today", "انتقال به امروز"), function () { undo = late.map(function (s) { return { id: s.id, date: s.date }; }); undo.forEach(function (u) { patch(u.id, { date: now }); }); drawWeek(); drawDay(); }, "pl-link");
        }
        add(p, el("span", "", txt), btn); dayBox.appendChild(p);
      }
    }
    var uni = (lectures[week] || []).filter(function (x) { return x.date === day; });
    if (uni.length) {
      var a = el("a", "pl-uni"); a.href = "timetable.html"; uni.sort(function (x, y) { return x.start < y.start ? -1 : 1; });
      add(a, MS.quick.icon("cap", 20), el("span", "", t(many(uni.length, "محاضرة جامعية واحدة", "محاضرتان جامعيتان", "محاضرات جامعية", "محاضرة جامعية"), uni.length + (uni.length === 1 ? " university lecture" : " university lectures"), uni.length + " کلاس دانشگاه")),
        clock(uni[0].start + " – " + uni.map(function (x) { return x.end; }).sort().pop())); dayBox.appendChild(a);
    }

    var ol = el("ol", "pl-list"), rows = [];
    xs.forEach(function (x) {
      var li = row("exam", x.start || "", ""), m = el("a", "pl-main"); m.href = "exams.html";
      rows.push({ time: x.start || "", li: add(li, add(el("div", "pl-body"), add(m, add(el("strong"), user(x.subject)), add(el("small"), document.createTextNode([KIND.exam + (XK[x.kind] ? " " + XK[x.kind] : ""), x.room].filter(Boolean).join(" · ")))))) });
    });
    if (own) {
      var li = row("exam", "", ""), m = el("div", "pl-main"); add(m, el("strong", "", t("موعد امتحانك", "Your exam date", "تاریخ امتحان شما")), el("small", "", t("حدّدته أنت", "Set by you", "خودت تعیین کردی")));
      rows.push({ time: "", li: add(li, add(el("div", "pl-body"), m), iconBtn("pl-ic", "close", t("إزالة موعد الامتحان", "Remove exam date", "حذف تاریخ امتحان"), function () { MS.save(MS.KEY.exam, ""); drawWeek(); drawDay(); })) });
    }
    its.forEach(function (s) { rows.push({ time: s.time, li: sessionRow(s, now) }); });
    if (rows.length) { rows.sort(byTime).forEach(function (r) { ol.appendChild(r.li); }); dayBox.appendChild(ol); }
    if (!its.length) {
      var sug = day >= now ? suggestions() : [], e = el("div", "pl-empty");
      if (!rows.length) e.appendChild(el("p", "", day < now ? t("لم تُسجَّل جلسات في هذا اليوم.", "No sessions were logged on this day.", "جلسه‌ای در این روز ثبت نشده است.") : sug.length ? t("اليوم فارغ. اختر محاضرة لم تقرأها وحدّد وقتها:", "Nothing planned. Pick a lecture you haven’t read and give it a time:", "برنامه‌ای نیست. یک درس نخوانده انتخاب کن و برایش زمان بگذار:") : t("لا شيء في هذا اليوم. أضف جلسة لمادة تريد مذاكرتها.", "Nothing planned. Add a session for a subject you want to study.", "برنامه‌ای نیست. برای درسی که می‌خواهی بخوانی جلسه اضافه کن.")));
      sug.forEach(function (x) {
        var b = el("button", "pl-sug"), tx = add(el("span"), add(el("strong"), user(x.l.title)), el("small", "", w.name(x.c))); b.type = "button";
        add(b, svg('<path d="M12 6v12M6 12h12"/>', "pl-plus"), tx); b.addEventListener("click", function () { edit(null, { course: x.c.id, lec: x.l.number, title: x.l.title }); }); e.appendChild(b);
      });
      if (e.childNodes.length) dayBox.appendChild(e);
    }
    if (focusId) Array.prototype.forEach.call(dayBox.querySelectorAll(".pl-check"), function (b) { if (b.dataset.id === focusId) b.focus({ preventScroll: true }); });
  }

  /* ---------- نافذة الجلسة ---------- */
  var sheet = null, f = {}, editing = null, autoTitle = "";
  function label(text, input) { return add(el("label", "pl-f"), el("span", "", text), input); }
  function group(name, items) { // اختيار واحد من أزرار: radio حقيقي حتى يعمل بلوحة المفاتيح وقارئ الشاشة
    var g = el("fieldset", "pl-seg is-" + name), lg = el("legend", "", items.label); g.appendChild(lg);
    var wrap = el("div"); g.appendChild(wrap);
    g.set = function (list, value) { wrap.textContent = ""; list.forEach(function (it) { var i = el("input"), l = el("label"); i.type = "radio"; i.name = "pl-" + name; i.value = it[0]; i.checked = String(it[0]) === String(value); add(l, i, el("span", "", it[1])); wrap.appendChild(l); }); };
    g.get = function () { var c = wrap.querySelector("input:checked"); return c ? c.value : ""; };
    g.addEventListener("change", warn); return g;
  }
  function lecturesOf() {
    var c = MS.course(f.course.value), L = c ? c.lectures.filter(function (l) { return !l.draft && l.files.length; }) : [];
    f.lec.textContent = ""; f.lecWrap.hidden = !L.length;
    [{ number: "", title: t("المادة كلها", "Whole subject", "کل درس") }].concat(L).forEach(function (l) { var o = el("option", "", l.number === "" ? l.title : "\u2066" + l.number + ". " + l.title + "\u2069"); o.value = l.number; if (l.number !== "") o.setAttribute("data-i18n-skip", ""); f.lec.appendChild(o); });
  }
  function fillTitle() { // العنوان يُكتب وحده من المحاضرة أو المادة ما لم يكتبه الطالب
    if (f.title.value.trim() && f.title.value !== autoTitle) return;
    var c = MS.course(f.course.value), n = +f.lec.value, l = c && n ? c.lectures.filter(function (x) { return x.number === n; })[0] : null;
    autoTitle = f.title.value = l ? l.title.slice(0, 120) : c ? w.name(c) : "";
  }
  function warn() {
    var a = mins(f.time.value), b = a + (+f.dur.get() || 0), hit = !f.time.value ? null : list(P).filter(function (s) { return s.date === f.date.value && s.id !== editing && a < mins(s.time) + (+s.duration || 0) && mins(s.time) < b; })[0];
    if (!hit) hit = (lectures[weekOf(f.date.value || day)] || []).filter(function (x) { return x.date === f.date.value && a < mins(x.end) && mins(x.start) < b; }).map(function (x) { return { title: x.subject, time: x.start }; })[0];
    f.warn.textContent = ""; f.warn.hidden = !hit;
    if (hit) add(f.warn, document.createTextNode(t("يتداخل مع: ", "Overlaps with: ", "تداخل با: ")), user(hit.title), document.createTextNode(" "), clock(hit.time));
  }
  function build() {
    sheet = MS.quick.panel("q-sheet pl-sheet", t("جلسة دراسة", "Study session", "جلسه مطالعه")); MS.quick.swipeDown(sheet.d);
    var hd = el("div", "q-head"), form = el("form"); f.h = el("h2"); f.h.tabIndex = -1; f.h.setAttribute("autofocus", ""); add(hd, f.h, sheet.x); form.noValidate = true;
    f.kind = group("kind", { label: t("النوع", "Type", "نوع") });
    f.course = w.select(t("المادة", "Subject", "درس"), [["", t("بلا مادة محددة", "No subject", "بدون درس")]].concat(COURSES.map(function (c) { return [c.id, w.name(c)]; })));
    f.lec = w.select(t("المحاضرة", "Lecture", "جلسه درس"), []); f.lecWrap = label(t("المحاضرة", "Lecture", "جلسه درس"), f.lec);
    f.title = w.field("text", t("ماذا ستدرس؟", "What will you study?", "چه می‌خوانی؟")); f.title.maxLength = 120; f.title.autocomplete = "off"; f.title.dir = "auto"; f.title.enterKeyHint = "done";
    f.date = w.field("date", t("اليوم", "Day", "روز")); f.time = w.field("time", t("الوقت", "Time", "زمان"));
    f.dur = group("dur", { label: t("المدة", "Duration", "مدت") }); f.warn = el("p", "pl-warn"); f.warn.setAttribute("role", "status");
    f.err = el("p", "pl-err"); f.err.setAttribute("role", "alert");
    f.save = el("button", "btn btn-primary", t("حفظ الجلسة", "Save session", "ذخیره جلسه")); f.save.type = "submit"; f.del = w.button("", remove, "btn pl-del");
    f.course.addEventListener("change", function () { lecturesOf(); fillTitle(); }); f.lec.addEventListener("change", fillTitle);
    f.date.addEventListener("change", warn); f.time.addEventListener("change", warn); form.addEventListener("submit", save);
    add(form, f.kind, label(t("المادة", "Subject", "درس"), f.course), f.lecWrap, label(t("العنوان", "Title", "عنوان"), f.title),
      add(el("div", "pl-two"), label(t("اليوم", "Day", "روز"), f.date), label(t("الوقت", "Time", "زمان"), f.time)), f.dur, f.warn, f.err, add(el("div", "pl-act"), f.save, f.del));
    add(sheet.box, hd, form);
  }
  function edit(s, pre) {
    if (!sheet) build(); pre = pre || {}; editing = s ? s.id : null; autoTitle = "";
    var S = list(P).filter(function (x) { return x.date === day; }), n = new Date(), start = 17 * 60;
    if (day === today()) start = Math.min(23 * 60, (n.getHours() + 1) * 60);
    S.forEach(function (x) { var e = mins(x.time) + (+x.duration || 0); if (e > start && e <= 23 * 60) start = e; });
    var D = [30, 45, 60, 90, 120], d = s ? +s.duration || 45 : 45; if (D.indexOf(d) < 0) D.push(d); D.sort(function (a, b) { return a - b; });
    f.h.textContent = s ? t("تعديل الجلسة", "Edit session", "ویرایش جلسه") : t("جلسة جديدة", "New session", "جلسه جدید");
    f.kind.set([["study", KIND.study], ["revision", KIND.revision], ["exam", KIND.exam]], s ? s.kind || "study" : "study");
    f.dur.set(D.map(function (x) { return [x, x < 60 ? x + t(" د", " min", " دقیقه") : dur(x)]; }), d);
    f.course.value = s ? s.course || "" : pre.course || ""; if (f.course.selectedIndex < 0) f.course.value = "";
    lecturesOf(); f.lec.value = String((s ? s.lec : pre.lec) || ""); if (f.lec.selectedIndex < 0) f.lec.value = "";
    f.title.value = s ? s.title : pre.title || ""; if (!s) autoTitle = f.title.value;
    f.date.value = s ? s.date : day; f.time.value = s ? s.time : hhmm(start);
    f.del.hidden = !s; f.del.dataset.sure = ""; f.del.textContent = t("حذف", "Delete", "حذف"); f.err.textContent = "";
    warn(); sheet.d.style.transform = ""; sheet.show(); sheet.d.scrollTop = 0;
  }
  function save(e) {
    e.preventDefault(); var title = f.title.value.trim(), bad = !title ? f.title : !f.date.value ? f.date : !f.time.value ? f.time : null;
    if (bad) { f.err.textContent = bad === f.title ? t("اختر مادة أو اكتب عنواناً للجلسة.", "Pick a subject or type a title.", "یک درس انتخاب کن یا عنوان بنویس.") : t("حدّد اليوم والوقت.", "Set the day and time.", "روز و زمان را مشخص کن."); bad.focus(); return; }
    var o = { title: title, course: f.course.value, date: f.date.value, time: f.time.value, duration: +f.dur.get() || 45, kind: f.kind.get() || "study" };
    o.lec = +f.lec.value || undefined; // undefined لا يُحفظ في JSON
    if (editing && !list(P).some(function (s) { return s.id === editing; })) editing = null; // حُذفت من جهاز آخر أثناء التعديل
    if (editing) patch(editing, o); else change(P, function (all) { all.push(Object.assign({ id: uid(), done: false }, o)); });
    sheet.d.close(); go(o.date); MS.toast(t("حُفظت الجلسة", "Session saved", "جلسه ذخیره شد"));
  }
  function remove() {
    if (!f.del.dataset.sure) { f.del.dataset.sure = "1"; f.del.textContent = t("اضغط مرة أخرى للحذف", "Press again to delete", "برای حذف دوباره بزن"); return; }
    change(P, function (all) { return all.filter(function (s) { return s.id !== editing; }); });
    sheet.d.close(); drawWeek(); drawDay(); MS.toast(t("حُذفت الجلسة", "Session deleted", "جلسه حذف شد"));
  }

  /* ---------- المهام ---------- */
  var openDone = false;
  function drawTasks() {
    var all = list(T), open = all.filter(function (k) { return !k.done; }), done = all.filter(function (k) { return k.done; }), x = taskBox.querySelectorAll(":scope > ul, :scope > details");
    Array.prototype.forEach.call(x, function (n) { n.remove(); });
    function line(k) {
      var li = el("li"), c = iconBtn("pl-ic pl-check", svg('<path d="M6.5 12.5l3.6 3.6 7.4-8"/>'), k.title, function () { change(T, function (v) { v.forEach(function (x) { if (x.id === k.id) x.done = !k.done; }); }); drawTasks(); });
      c.setAttribute("role", "checkbox"); c.setAttribute("aria-checked", String(!!k.done)); if (k.done) li.className = "is-done";
      return add(li, c, add(el("span"), user(k.title)), iconBtn("pl-ic pl-x", "close", t("حذف المهمة: ", "Delete task: ", "حذف کار: ") + k.title, function () { change(T, function (v) { return v.filter(function (x) { return x.id !== k.id; }); }); drawTasks(); }));
    }
    taskCount.textContent = open.length ? t(many(open.length, "واحدة باقية", "اثنتان باقيتان", "باقية", "باقية"), open.length + " left", open.length + " مانده") : "";
    if (open.length) { var ul = el("ul"); open.forEach(function (k) { ul.appendChild(line(k)); }); taskBox.appendChild(ul); }
    if (done.length) {
      var d = el("details"), u2 = el("ul"); d.open = openDone; d.addEventListener("toggle", function () { openDone = d.open; });
      done.forEach(function (k) { u2.appendChild(line(k)); });
      taskBox.appendChild(add(d, el("summary", "", t("المنجزة", "Done", "انجام‌شده") + " (" + done.length + ")"), u2, w.button(t("احذف المنجزة", "Clear done", "پاک کردن انجام‌شده‌ها"), function () { change(T, function (v) { return v.filter(function (x) { return !x.done; }); }); drawTasks(); }, "pl-link")));
    }
  }
  var taskCount = el("p"), tf = el("form", "pl-new"), ti = w.field("text", t("أضف مهمة قصيرة", "Add a short task", "یک کار کوتاه اضافه کن")); ti.maxLength = 180; ti.dir = "auto"; ti.autocomplete = "off"; ti.enterKeyHint = "done";
  add(taskBox, add(el("div", "pl-head"), add(el("div"), el("h2", "", t("المهام", "Tasks", "کارها"))), taskCount), tf);
  var tb = iconBtn("pl-ic pl-send", "plus", t("إضافة المهمة", "Add task", "افزودن کار"), function () { }); tb.type = "submit"; add(tf, ti, tb);
  tf.addEventListener("submit", function (e) { e.preventDefault(); var v = ti.value.trim(); if (!v) { ti.focus(); return; } change(T, function (all) { all.push({ id: uid(), title: v, done: false }); }); ti.value = ""; drawTasks(); });

  /* ---------- وقت التركيز: يستمر عند الانتقال بين الصفحات (وقت الانتهاء محفوظ) ---------- */
  var ringBox = el("div", "pl-ring"), face = clock("25:00", "b"), what = el("p", "pl-what"), toggle = w.button("", flip, "btn btn-primary btn-sm"), reset = w.button(t("إعادة", "Reset", "از نو"), function () { put({ remaining: total(state()) * 60, end: null }); }, "btn btn-secondary btn-sm");
  ringBox.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="arc" cx="50" cy="50" r="45" pathLength="100"/></svg>'; ringBox.appendChild(face); face.setAttribute("role", "timer");
  var pick = el("div", "pl-pick"); [25, 45, 5].forEach(function (m) { var b = w.button(m === 5 ? t("راحة 5", "Break 5", "استراحت 5") : m + t(" د", " min", " دقیقه"), function () { put({ remaining: m * 60, end: null, total: m, sid: null, label: "" }); }, ""); b.dataset.m = m; pick.appendChild(b); });
  add(focusBox, add(el("div", "pl-head"), add(el("div"), el("h2", "", t("وقت التركيز", "Focus time", "زمان تمرکز")))), add(el("div", "pl-fx"), ringBox, add(el("div"), what, pick, add(el("div", "pl-go"), toggle, reset))));
  var liveTime = clock("", "b"), liveName = el("span"), livePause = w.button("", flip, "pl-link"); add(live, liveTime, liveName, livePause);
  function state() { var s = MS.load(F, null); return s && typeof s === "object" ? s : { remaining: 1500, end: null }; }
  function total(s) { return +s.total || ([25, 45, 5].filter(function (m) { return m * 60 >= (+s.remaining || 0); }).sort(function (a, b) { return a - b; })[0]) || 25; }
  function put(o) { var s = state(); if (!s.total) s.total = total(s); MS.save(F, Object.assign(s, o)); tick(); }
  function flip() { var s = state(), left = Math.max(0, Math.ceil((s.end - Date.now()) / 1000)); if (s.end) put({ remaining: left, end: null }); else { var r = +s.remaining || total(s) * 60; put({ remaining: r, end: Date.now() + r * 1000 }); } }
  function startFocus(m, s) { put({ total: m, remaining: m * 60, end: Date.now() + m * 60000, sid: s.id, label: s.title }); MS.toast(t("بدأ وقت التركيز", "Focus started", "تمرکز شروع شد")); }
  function tick() {
    var s = state(), T0 = total(s) * 60, left = s.end ? Math.max(0, Math.ceil((s.end - Date.now()) / 1000)) : (+s.remaining === 0 ? 0 : +s.remaining || 1500);
    if (s.end && !left) { // انتهى الوقت (ربما والصفحة مغلقة): الجلسة المرتبطة تُعلَّم منجزة
      MS.save(F, { remaining: 0, end: null, total: s.total || 25, sid: null, label: "" }); if (s.sid) patch(s.sid, { done: true });
      drawWeek(); drawDay(); MS.toast(s.sid ? t("انتهى الوقت، وعُلِّمت الجلسة منجزة", "Time’s up. Session marked done", "زمان تمام شد و جلسه انجام‌شده ثبت شد") : t("انتهى وقت التركيز", "Focus time is over", "زمان تمرکز تمام شد")); s = state();
    }
    var txt = pad(Math.floor(left / 60)) + ":" + pad(left % 60); face.textContent = liveTime.textContent = txt;
    ringBox.querySelector(".arc").setAttribute("stroke-dasharray", Math.max(0, Math.min(100, 100 * left / T0)).toFixed(2) + " 100");
    toggle.textContent = livePause.textContent = s.end ? t("إيقاف مؤقت", "Pause", "مکث") : left && left < T0 ? t("متابعة", "Resume", "ادامه") : t("ابدأ", "Start", "شروع");
    live.hidden = !s.end; reset.hidden = !(left < T0); focusBox.classList.toggle("is-on", !!s.end);
    var name = s.label || (s.total === 5 ? t("وقت الراحة", "Break", "استراحت") : ""); // لا يُعاد رسم النص كل ثانية
    if (what.dataset.v !== name + MS.lang) { what.dataset.v = name + MS.lang; what.textContent = liveName.textContent = ""; what.appendChild(name ? user(name) : document.createTextNode(t("جلسة هادئة، مهمة واحدة.", "One quiet session, one task.", "یک جلسه آرام، یک کار."))); liveName.appendChild(name ? user(name) : document.createTextNode(t("وقت التركيز", "Focus time", "زمان تمرکز"))); }
    Array.prototype.forEach.call(pick.children, function (b) { b.setAttribute("aria-pressed", String(!s.sid && +b.dataset.m === total(s))); });
  }

  /* ---------- بيانات الجامعة ---------- */
  var asked = {};
  function university() { // محاضرات الأسبوع المعروض؛ من لا يحق له يعيد الخادم 401/403 فلا يظهر شيء
    if (!signed || asked[week]) return; var wk = week; asked[wk] = 1;
    fetch("api/timetable?from=" + wk + "&to=" + plus(wk, 6), { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !Array.isArray(d.items)) return; lectures[wk] = d.items.filter(function (x) { return x.state !== "cancelled" && x.state !== "moved"; }); if (wk === week) drawDay();
    }).catch(function () { delete asked[wk]; });
  }
  var draw = drawWeek; drawWeek = function () { draw(); university(); };
  MS.quick.access().then(function (a) {
    if (a.signedIn) { signed = !!a.allowed; university(); return; }
    if (a.signedIn !== false) return; // بلا اتصال: لا نعرف
    var g = el("p", "pl-guest"); add(g, el("span", "", t("مخططك محفوظ على هذا الجهاز فقط.", "Your plan is saved on this device only.", "برنامه‌ات فقط روی همین دستگاه ذخیره می‌شود.")), w.link(t("سجّل الدخول ليظهر على كل أجهزتك", "Sign in to see it on all your devices", "وارد شو تا روی همه دستگاه‌هایت باشد"), "login.html?next=" + encodeURIComponent("workspace.html?view=planner"), "pl-link")); root.appendChild(g);
  });

  drawWeek(); drawDay(); drawTasks(); tick();
  MS.quick.exams().then(function (x) { if (x && x.length) { exams = x; drawWeek(); drawDay(); } });
  setInterval(function () {
    tick(); var n = new Date();
    if (shownToday !== today()) { var was = shownToday; shownToday = today(); if (day === was) go(shownToday); else { drawWeek(); drawDay(); } } // منتصف الليل والصفحة مفتوحة
    else if (n.getSeconds() === 0 && day === shownToday && !dayBox.contains(document.activeElement)) drawDay(); // «الآن» يتبع الساعة
  }, 1000);
};
