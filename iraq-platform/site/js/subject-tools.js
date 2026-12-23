/* subject-tools.js — إدارة مواد القسم: إضافة وتعديل وإخفاء وحذف مع الملفات. الصلاحية يفرضها الخادم (subject_admin.js).
   التركيب في أي صفحة إدارة: SubjectTools.mount(عنصر, { departmentId, stage?, note?(معرّف), onPick?(معرّف), onChange?() })
   ومعه css/subject-tools.css. يعيد { reload, refresh }. */
(function () {
  "use strict";
  var lang = (window.I18N && I18N.lang) || "ar";
  function L(ar, en, fa) { return lang === "en" ? en : lang === "fa" ? fa : ar; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function api(path, body) {
    var o = { credentials: "same-origin", cache: "no-store" };
    if (body) { o.method = "POST"; o.headers = { "content-type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch("/api/" + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; }); }, function () { return { status: 0, error: "network" }; });
  }
  var ORD = ["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"], TERM = ["", "الأول", "الثاني", "الصيفي"];
  function groupName(s, t) { return L("المرحلة " + (ORD[s] || s) + " · الكورس " + (TERM[t] || t), "Stage " + s + " · Semester " + t, "مرحله " + s + " · ترم " + t); }
  function errText(e) {
    return ({
      unauthorized: L("إدارة المواد تحتاج الدخول بحسابك.", "Sign in to manage subjects.", "برای مدیریت درس‌ها وارد حساب شوید."),
      forbidden: L("لا تملك صلاحية على هذه المادة.", "You do not manage this subject.", "دسترسی به این درس ندارید."),
      name_required: L("اكتب اسم المادة بالعربية.", "Enter the Arabic subject name.", "نام عربی درس را بنویسید."),
      in_use: L("لا يمكن حذفها لأن لها أسئلة أو سجلات مرتبطة. بقيت مخفية عن الطلاب.", "It has linked questions or records, so it cannot be deleted. It stays hidden from students.", "به دلیل سؤال‌ها یا رکوردهای مرتبط حذف نمی‌شود و از دانشجویان پنهان می‌ماند."),
      network: L("لا اتصال بالإنترنت.", "No internet connection.", "اینترنت وصل نیست.")
    })[e] || L("تعذّر تنفيذ العملية. حاول مرة أخرى.", "That did not work. Try again.", "انجام نشد. دوباره امتحان کنید.");
  }
  function btn(text, cls, run) { var b = el("button", "btn btn-sm " + (cls || "btn-secondary"), text); b.type = "button"; b.addEventListener("click", run); return b; }

  /* نافذة واحدة للنموذج والتأكيد. submit يعيد وعداً بنص الخطأ أو لا شيء عند النجاح */
  function dialog(title, parts, okText, danger, submit) {
    var d = el("dialog", "sbj-dialog"), f = el("form"), h = el("h3", "", title), err = el("p", "sbj-err"), acts = el("div", "sbj-actions");
    f.noValidate = true; h.id = "sbjT"; d.setAttribute("aria-labelledby", "sbjT"); err.hidden = true; err.setAttribute("role", "alert");
    f.appendChild(h); parts.forEach(function (p) { f.appendChild(p); }); f.appendChild(err);
    var ok = el("button", "btn " + (danger ? "sbj-danger" : "btn-primary"), okText); ok.type = "submit";
    var no = el("button", "btn btn-secondary", L("إلغاء", "Cancel", "لغو")); no.type = "button"; no.addEventListener("click", function () { d.close(); });
    acts.appendChild(ok); acts.appendChild(no); f.appendChild(acts); d.appendChild(f); document.body.appendChild(d);
    f.addEventListener("submit", function (e) {
      e.preventDefault(); ok.disabled = no.disabled = true; err.hidden = true;
      submit(function (t) { ok.textContent = t; }).then(function (msg) { ok.disabled = no.disabled = false; ok.textContent = okText; if (msg) { err.textContent = msg; err.hidden = false; } else d.close(); });
    });
    d.addEventListener("cancel", function (e) { if (ok.disabled) e.preventDefault(); }); // لا يُغلق أثناء الحذف
    d.addEventListener("close", function () { d.remove(); }); d.showModal(); return d;
  }
  function field(label, node) { var l = el("label", "sbj-field"); l.appendChild(el("span", "", label)); node.classList.add("field"); l.appendChild(node); return l; }
  function input(value, dir) { var i = el("input"); i.type = "text"; i.maxLength = 120; i.value = value || ""; i.dir = dir || "auto"; i.autocomplete = "off"; return i; }

  function mount(box, opt) {
    var items = [];
    function load() {
      box.setAttribute("aria-busy", "true"); if (!box.firstChild) box.appendChild(el("p", "sbj-note", L("جارٍ التحميل…", "Loading…", "در حال بارگیری…")));
      return api("upload-options?department_id=" + opt.departmentId).then(function (d) {
        box.setAttribute("aria-busy", "false");
        if (d.status !== 200) { box.replaceChildren(el("p", "sbj-note", errText(d.error))); if (d.status !== 401 && d.status !== 403) box.appendChild(btn(L("إعادة المحاولة", "Try again", "تلاش دوباره"), "", load)); return; }
        items = (d.items || []).filter(function (s) { return !opt.stage || s.stage === opt.stage; }); render();
      });
    }
    function changed() { return load().then(function () { if (opt.onChange) return opt.onChange(); }); }
    function render() {
      box.replaceChildren();
      var canAdd = !items.length || items.some(function (s) { return s.can_publish; });
      if (canAdd) { var bar = el("div", "sbj-actions"); bar.appendChild(btn(L("إضافة مادة", "Add a subject", "افزودن درس"), "btn-primary", add)); box.appendChild(bar); }
      if (!items.length) box.appendChild(el("p", "sbj-note", L("لا مواد هنا بعد.", "No subjects here yet.", "هنوز درسی نیست.")));
      var last = "", list;
      items.forEach(function (s) {
        var g = groupName(s.stage, s.term); if (g !== last) { box.appendChild(el("h3", "sbj-group", g)); list = el("div", "sbj-list"); box.appendChild(list); last = g; }
        list.appendChild(row(s));
      });
    }
    function row(s) {
      var r = el("div", "sbj-row" + (s.hidden ? " is-hidden" : "")), main = el(opt.onPick ? "button" : "div", "sbj-main"), n = el("strong"); if (opt.onPick) { main.type = "button"; main.addEventListener("click", function () { opt.onPick(s.id); }); }
      n.appendChild(el("bdi", "", s.name_ar)); if (s.hidden) n.appendChild(el("span", "sbj-badge", L("مخفية عن الطلاب", "Hidden from students", "پنهان از دانشجویان"))); main.appendChild(n);
      var sub = [s.name_en, s.professor].filter(Boolean).join(" · "); if (sub) { var sm = el("small"); sm.appendChild(el("bdi", "", sub)); main.appendChild(sm); }
      var note = opt.note && opt.note(s.id); if (note) main.appendChild(el("small", "", note));
      r.appendChild(main);
      if (s.can_publish) {
        var a = el("div", "sbj-actions");
        a.appendChild(btn(L("تعديل", "Edit", "ویرایش"), "", function () { edit(s); }));
        a.appendChild(btn(s.hidden ? L("إظهار", "Show", "نمایش") : L("إخفاء", "Hide", "پنهان"), "", function () { hide(s); }));
        a.appendChild(btn(L("حذف", "Delete", "حذف"), "sbj-danger", function () { remove(s); })); r.appendChild(a);
      }
      return r;
    }
    function done(d) { if (d.status !== 200) return errText(d.error); return changed().then(function () { return ""; }); }
    function names(s) { return { ar: input(s && s.name_ar), en: input(s && s.name_en, "ltr"), prof: input(s && s.professor) }; }
    function nameFields(n) { return [field(L("اسم المادة بالعربية", "Name in Arabic", "نام عربی درس"), n.ar), field(L("الاسم بالإنجليزية (اختياري)", "Name in English (optional)", "نام انگلیسی (اختیاری)"), n.en), field(L("الأستاذ (اختياري)", "Instructor (optional)", "استاد (اختیاری)"), n.prof)]; }
    function edit(s) {
      var n = names(s);
      dialog(L("تعديل المادة", "Edit subject", "ویرایش درس"), nameFields(n), L("حفظ", "Save", "ذخیره"), false, function () {
        if (!n.ar.value.trim()) return Promise.resolve(errText("name_required"));
        return api("catalog/subjectedit", { id: s.id, name_ar: n.ar.value, name_en: n.en.value, professor: n.prof.value }).then(done);
      });
    }
    function add() {
      api("catalog/stages?department_id=" + opt.departmentId).then(function (d) {
        var n = names(), st = el("select"), tm = el("select"), ids = {};
        (d.items || []).forEach(function (x) { if (!opt.stage || x.number === opt.stage) { ids[x.number] = x.id; st.appendChild(new Option(L("المرحلة " + (ORD[x.number] || x.number), "Stage " + x.number, "مرحله " + x.number), x.number)); } });
        if (!st.options.length) { var i = opt.stage || 1; st.appendChild(new Option(L("المرحلة " + ORD[i], "Stage " + i, "مرحله " + i), i)); }
        [1, 2, 3].forEach(function (t) { tm.appendChild(new Option(L("الكورس " + TERM[t], "Semester " + t, "ترم " + t), t)); });
        dialog(L("إضافة مادة", "Add a subject", "افزودن درس"), nameFields(n).concat([field(L("المرحلة", "Stage", "مرحله"), st), field(L("الكورس", "Semester", "ترم"), tm)]), L("إضافة", "Add", "افزودن"), false, function () {
          if (!n.ar.value.trim()) return Promise.resolve(errText("name_required"));
          var body = { type: "subject", department_id: opt.departmentId, stage: Number(st.value), term: Number(tm.value), name_ar: n.ar.value, name_en: n.en.value, professor: n.prof.value }; if (ids[st.value]) body.stage_id = ids[st.value];
          return api("catalog/add", body).then(done);
        });
      });
    }
    function hide(s) {
      var run = function () { return api("catalog/subjecthide", { id: s.id, hidden: !s.hidden }).then(done); };
      if (s.hidden) { run().then(function (m) { if (m) dialog(L("تعذّر الإظهار", "Could not show it", "نمایش ممکن نشد"), [el("p", "", m)], L("إعادة المحاولة", "Try again", "تلاش دوباره"), false, run); }); return; }
      dialog(L("إخفاء المادة عن الطلاب؟", "Hide this subject from students?", "درس از دانشجویان پنهان شود؟"), [el("p", "", s.name_ar), el("p", "sbj-note", L("تبقى ملفاتها محفوظة، وتعود كما كانت عند إظهارها. قد يستغرق اختفاؤها دقيقة.", "Its files are kept and come back when you show it again. It may take a minute to disappear.", "فایل‌هایش می‌ماند و با نمایش دوباره برمی‌گردد. ممکن است یک دقیقه طول بکشد."))], L("إخفاء", "Hide", "پنهان"), false, run);
    }
    function remove(s) {
      var word = L("حذف", "delete", "حذف"), i = input("");
      dialog(L("حذف المادة نهائياً؟", "Delete this subject permanently?", "درس برای همیشه حذف شود؟"), [el("p", "", s.name_ar), el("p", "sbj-note", L("تُحذف كل ملفاتها وروابطها ولا يمكن التراجع. إن أردت إبعادها عن الطلاب فقط فاستعمل «إخفاء».", "All its files and links are deleted. This cannot be undone. To keep it from students only, use Hide.", "همه فایل‌ها و پیوندهایش حذف می‌شود و بازگشت ندارد. برای دور نگه داشتن از دانشجویان از «پنهان» استفاده کنید.")), field(L("اكتب كلمة «حذف» للتأكيد", "Type “delete” to confirm", "برای تأیید کلمه «حذف» را بنویسید"), i)], L("حذف نهائي", "Delete permanently", "حذف نهایی"), true, function (say) {
        if (i.value.trim().toLowerCase() !== word) { i.focus(); return Promise.resolve(L("الكلمة غير مطابقة. لم يُحذف شيء.", "The word does not match. Nothing was deleted.", "کلمه مطابق نیست. چیزی حذف نشد.")); }
        var step = function () { return api("catalog/subjectdelete", { id: s.id, confirm: true }).then(function (d) { // الملفات تُحذف على دفعات
          if (d.status === 200 && !d.done) { say(L("بقي ", "Left: ", "باقی: ") + d.left); return step(); }
          return done(d);
        }); };
        return step();
      });
    }
    return { reload: load, refresh: function () { if (box.getAttribute("aria-busy") === "false" && items.length) render(); }, ready: load() };
  }
  window.SubjectTools = { mount: mount };
})();
