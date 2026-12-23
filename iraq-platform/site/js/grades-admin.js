/* grades-admin.js — إدارة درجات المرحلة لممثل القسم أو الكلية أو الجامعة والمشرف العام.
   الجدول يُقرأ في المتصفح ويبقى في الذاكرة فقط؛ الخادم يحوّل الأرقام إلى بصمات ويفحص الصلاحية في كل طلب. */
(function () {
  "use strict";
  var L = Gr.L, el = Gr.el, P = GradesParse, $ = function (id) { return document.getElementById(id); };
  var data = null, stageId = 0, parsed = null, isAdmin = false;

  function errText(d) {
    return ({
      forbidden: L("لا تملك صلاحية على هذه المرحلة.", "You do not manage this stage.", "دسترسی به این مرحله ندارید."),
      unauthorized: L("انتهت الجلسة. سجّل الدخول مرة أخرى.", "Your session ended. Sign in again.", "نشست پایان یافت. دوباره وارد شوید."),
      title_required: L("اكتب عنوان الكشف.", "Enter a sheet title.", "عنوان جدول را بنویسید."),
      too_many_rows: L("الكشف أكبر من 3000 صف. قسّمه.", "The sheet has more than 3000 rows. Split it.", "جدول بیش از ۳۰۰۰ ردیف دارد. آن را تقسیم کنید."),
      invalid_rows: L("صفوف ناقصة أو أرقامها غير صحيحة", "Rows with missing data or invalid numbers", "ردیف‌های ناقص یا با شماره نادرست"),
      name_mismatch: L("رقم واحد باسمين مختلفين", "One number appears with two names", "یک شماره با دو نام"),
      duplicate_rows: L("المادة مكررة للطالب نفسه", "The same subject is repeated for one student", "درس برای یک دانشجو تکراری است"),
      unknown_code: L("رمز طالب غير معروف في هذه المرحلة", "Unknown student code for this stage", "کد دانشجو در این مرحله ناشناخته است"),
      not_found: L("لم يعد هذا العنصر موجوداً.", "This item no longer exists.", "این مورد دیگر وجود ندارد."),
      network: L("لا اتصال بالإنترنت.", "No internet connection.", "اینترنت وصل نیست.")
    })[d.error] || L("تعذّر تنفيذ العملية. حاول مرة أخرى.", "That did not work. Try again.", "انجام نشد. دوباره امتحان کنید.");
  }
  var tt;
  function toast(m) { var x = $("gaToast"); x.textContent = m; x.classList.add("is-on"); clearTimeout(tt); tt = setTimeout(function () { x.classList.remove("is-on"); }, 3000); }
  function ask(title, text, yes, danger) {
    return new Promise(function (done) {
      var d = $("gaDlg"), y = $("gaDlgYes"), ok = false;
      $("gaDlgT").textContent = title; $("gaDlgP").textContent = text; y.textContent = yes; y.className = "tt-btn " + (danger ? "is-danger" : "is-primary");
      y.onclick = function () { ok = true; d.close(); }; $("gaDlgNo").onclick = function () { d.close(); }; d.onclose = function () { done(ok); };
      d.showModal();
    });
  }
  function gate(title, text, a) {
    $("gaGateT").textContent = title; $("gaGateP").textContent = text; $("gaGate").hidden = false; $("gaApp").hidden = true; $("gaPick").hidden = true;
    var n = $("gaGateA"); n.hidden = !a; if (a) { n.textContent = a.label; n.href = a.href; }
  }
  function act(path, body, okText) {
    return Gr.api("admin/" + path, body).then(function (d) { if (d.status === 200) { toast(okText); return load(); } toast(errText(d)); });
  }

  /* ---------- اختيار المرحلة ---------- */
  function stages(q) {
    return Gr.api("admin/stages" + (q ? "?q=" + encodeURIComponent(q) : "")).then(function (d) {
      if (d.status !== 200) {
        if (d.error === "not_enabled") return gate(L("الدرجات غير مفعّلة", "Grades are not enabled", "نمرات فعال نیست"), L("لتفعيلها يضيف مالك المنصة GRADES_ENABLED=1 والسر GRADES_SECRET في إعدادات Cloudflare. الخطوات في docs/GRADES-SETUP.md.", "To turn them on, the platform owner adds GRADES_ENABLED=1 and the GRADES_SECRET secret in Cloudflare. Steps are in docs/GRADES-SETUP.md.", "برای فعال‌سازی، مالک سامانه GRADES_ENABLED=1 و رمز GRADES_SECRET را در Cloudflare اضافه می‌کند. مراحل در docs/GRADES-SETUP.md است."));
        if (d.status === 401) return gate(L("سجّل الدخول", "Sign in", "وارد شوید"), L("هذه الصفحة لإدارة القسم.", "This page is for department staff.", "این صفحه برای مدیریت رشته است."), { label: L("تسجيل الدخول", "Sign in", "ورود"), href: "login.html?next=grades-admin.html" });
        if (d.status === 403) return gate(L("ليست لديك صلاحية", "You do not have access", "دسترسی ندارید"), L("الدرجات يديرها ممثل القسم أو الكلية أو الجامعة فقط.", "Only department, college or university representatives manage grades.", "نمرات را فقط نماینده رشته، دانشکده یا دانشگاه مدیریت می‌کند."));
        return gate(L("تعذّر التحميل", "Could not load", "بارگیری نشد"), errText(d), { label: L("إعادة المحاولة", "Try again", "تلاش دوباره"), href: "grades-admin.html" });
      }
      isAdmin = d.admin; $("gaGate").hidden = true; $("gaPick").hidden = false; $("gaFindWrap").hidden = !isAdmin && d.items.length < 20 && !q;
      var sel = $("gaStage"), want = String(stageId || new URLSearchParams(location.search).get("stage_id") || "");
      sel.replaceChildren(new Option(L("اختر المرحلة", "Choose a stage", "مرحله را انتخاب کنید"), ""));
      d.items.forEach(function (s) { sel.appendChild(new Option(s.department + " — " + Gr.stageName(s.number) + " (" + s.college + (isAdmin ? "، " + s.university : "") + ")", s.id)); });
      $("gaPickMsg").textContent = d.items.length ? "" : isAdmin && !q ? L("اكتب اسم القسم أو الكلية أو الجامعة.", "Type a department, college or university name.", "نام رشته، دانشکده یا دانشگاه را بنویسید.") : L("لا نتائج.", "No results.", "نتیجه‌ای نیست.");
      if ([].some.call(sel.options, function (o) { return o.value === want; })) sel.value = want;
      else if (isAdmin && !q && /^\d+$/.test(want)) { sel.appendChild(new Option("…", want)); sel.value = want; } // رابط مباشر: الاسم يأتي مع الملخص
      if (!sel.value && d.items.length === 1) sel.value = String(d.items[0].id);
      choose();
    });
  }
  function choose() {
    stageId = Number($("gaStage").value) || 0; $("gaApp").hidden = true; clearUpload();
    if (!stageId) return;
    history.replaceState(null, "", "?stage_id=" + stageId);
    return load();
  }
  $("gaStage").addEventListener("change", choose);
  var ft; $("gaFind").addEventListener("input", function () { clearTimeout(ft); ft = setTimeout(function () { stages($("gaFind").value.trim()); }, 350); });

  /* ---------- الملخص ---------- */
  function load() {
    var want = stageId;
    return Gr.api("admin/summary?stage_id=" + want).then(function (d) {
      if (want !== stageId) return;
      if (d.status !== 200) { $("gaPickMsg").textContent = errText(d); return; }
      data = d; $("gaApp").hidden = false; render();
      var o = $("gaStage").selectedOptions[0]; if (o && o.text === "…") o.text = d.stage.department + " — " + Gr.stageName(d.stage.number) + " (" + d.stage.college + ")";
    });
  }
  function stat(box, label, v) { var s = el("span", "tt-stat", label + ": "); s.appendChild(el("b", "", String(v))); box.appendChild(s); }
  function btn(label, run, cls) { var b = el("button", "tt-btn" + (cls ? " " + cls : ""), label); b.type = "button"; b.addEventListener("click", run); return b; }
  function item(title, sub, badge, on, acts) {
    var r = el("div", "gr-item"), m = el("div"), h = el("strong"); h.appendChild(el("bdi", "", title || L("بلا اسم", "No name", "بدون نام"))); m.appendChild(h);
    if (badge) m.appendChild(el("span", "gr-badge" + (on ? " " + on : ""), badge));
    if (sub) m.appendChild(el("small", "", sub));
    r.appendChild(m); var a = el("div", "tt-row-acts"); acts.forEach(function (x) { a.appendChild(x); }); if (acts.length) r.appendChild(a); return r;
  }
  function render() {
    var s = data.stage; $("gaPlace").textContent = s.department + " · " + Gr.stageName(s.number) + " · " + s.college;
    var st = $("gaStats"); st.replaceChildren();
    stat(st, L("الكشوف", "Sheets", "جدول‌ها"), data.sheets.length); stat(st, L("الطلاب", "Students", "دانشجویان"), data.people.length);
    stat(st, L("مربوطون", "Linked", "متصل"), data.people.filter(function (p) { return p.status === "linked"; }).length);
    var al = $("gaAlerts"); al.replaceChildren();
    if (data.conflicts.length) {
      al.appendChild(el("h2", "tt-h2 gr-gap", L("محاولات على رقم مربوط بحساب آخر", "Attempts on a number already linked", "تلاش روی شماره متصل به حساب دیگر")));
      data.conflicts.forEach(function (c) {
        al.appendChild(item(c.name, L("حاول «" + c.account + "» ربط رقم مربوط الآن بحساب «" + (c.holder || "—") + "». إن كان الأول هو الصحيح، فك الربط من قائمة الطلاب.", "“" + c.account + "” tried a number linked to “" + (c.holder || "—") + "”. If the first is the real owner, unlink it in the student list.", "«" + c.account + "» شماره‌ای را امتحان کرد که به «" + (c.holder || "—") + "» متصل است. اگر نفر اول صاحب واقعی است، از فهرست دانشجویان اتصال را قطع کنید."), Gr.date(c.at), "is-warn",
          [btn(L("إغلاق التنبيه", "Dismiss", "بستن هشدار"), function () { act("dismiss", { id: c.id }, L("أُغلق التنبيه.", "Dismissed.", "بسته شد.")); })]));
      });
    }
    var box = $("gaSheets"); box.replaceChildren();
    if (!data.sheets.length) box.appendChild(el("div", "tt-empty", L("لا كشوف لهذه المرحلة بعد.", "No sheets for this stage yet.", "هنوز جدولی برای این مرحله نیست.")));
    data.sheets.forEach(function (x) {
      box.appendChild(item(x.title, Gr.termName(x.term) + " · " + Gr.date(x.at) + " · " + L("طلاب: ", "Students: ", "دانشجویان: ") + x.students + " · " + L("درجات: ", "Grades: ", "نمرات: ") + x.rows + " · " + L("مربوطون: ", "Linked: ", "متصل: ") + x.linked,
        x.published ? L("منشور", "Published", "منتشرشده") : L("مسودة", "Draft", "پیش‌نویس"), x.published ? "is-on" : "", [
          x.published ? btn(L("إخفاء عن الطلاب", "Hide from students", "پنهان از دانشجویان"), function () { act("publish", { id: x.id, published: false }, L("أُخفي الكشف.", "Sheet hidden.", "جدول پنهان شد.")); })
            : btn(L("نشر", "Publish", "انتشار"), function () {
              ask(L("نشر الكشف للطلاب؟", "Publish this sheet?", "این جدول منتشر شود؟"), x.title + " — " + L("يرى كل طالب مربوط درجاته فقط، ويصله إشعار بلا درجات.", "Each linked student sees only their own grades and gets a notification without any grade in it.", "هر دانشجوی متصل فقط نمرات خود را می‌بیند و اعلانی بدون نمره می‌گیرد."), L("نشر", "Publish", "انتشار"))
                .then(function (y) { if (y) act("publish", { id: x.id, published: true }, L("نُشر الكشف.", "Sheet published.", "جدول منتشر شد.")); });
            }, "is-primary"),
          btn(x.show_top ? L("إيقاف قائمة الأوائل", "Turn off top list", "خاموش کردن فهرست برترها") : L("إظهار قائمة الأوائل", "Turn on top list", "روشن کردن فهرست برترها"), function () {
            if (x.show_top) return act("settings", { id: x.id, show_top: false }, L("أُوقفت القائمة.", "Top list is off.", "فهرست خاموش شد."));
            ask(L("إظهار أسماء الأوائل؟", "Show top students' names?", "نام برترها نمایش داده شود؟"), L("سيرى طلاب هذا الكشف أسماء أفضل 10 ومعدلاتهم. لا تفعّلها إلا بموافقة رسمية. لا تظهر إن قلّ من اكتملت درجاتهم عن 20.", "Students on this sheet will see the names and averages of the top 10. Turn it on only with official approval. It stays hidden if fewer than 20 students have complete grades.", "دانشجویان این جدول نام و میانگین ۱۰ نفر برتر را می‌بینند. فقط با تأیید رسمی روشن کنید. اگر کمتر از ۲۰ نفر نمره کامل داشته باشند نمایش داده نمی‌شود."), L("إظهار", "Turn on", "روشن کردن"))
              .then(function (y) { if (y) act("settings", { id: x.id, show_top: true }, L("فُعّلت القائمة.", "Top list is on.", "فهرست روشن شد.")); });
          }),
          btn(L("حذف", "Delete", "حذف"), function () {
            ask(L("حذف الكشف نهائياً؟", "Delete this sheet permanently?", "جدول برای همیشه حذف شود؟"), x.title + " — " + L("تختفي درجاته من حسابات الطلاب ولا يمكن التراجع.", "Its grades disappear from student accounts. This cannot be undone.", "نمرات آن از حساب دانشجویان پاک می‌شود و بازگشت ندارد."), L("حذف", "Delete", "حذف"), true)
              .then(function (y) { if (y) act("delete", { id: x.id }, L("حُذف الكشف.", "Sheet deleted.", "جدول حذف شد.")); });
          }, "is-danger")]));
    });
    people();
  }
  function people() {
    var q = $("gaSearch").value.trim().toLowerCase(), box = $("gaPeople"); box.replaceChildren();
    var list = data.people.filter(function (p) { return !q || (p.name + " " + p.account).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) box.appendChild(el("div", "tt-empty", q ? L("لا نتائج.", "No results.", "نتیجه‌ای نیست.") : L("يظهر الطلاب هنا بعد رفع أول كشف.", "Students appear here after the first upload.", "دانشجویان پس از نخستین بارگذاری اینجا دیده می‌شوند.")));
    list.slice(0, 200).forEach(function (p) {
      var acts = [];
      if (p.status === "pending") acts.push(btn(L("موافقة", "Approve", "تأیید"), function () {
        ask(L("هل هما الشخص نفسه؟", "Is this the same person?", "آیا همان شخص است؟"), L("في الكشف: ", "On the sheet: ", "در جدول: ") + p.name + " — " + L("اسم الحساب: ", "Account name: ", "نام حساب: ") + p.account, L("موافقة", "Approve", "تأیید")).then(function (y) { if (y) act("link", { person_id: p.id, action: "approve" }, L("تمت الموافقة.", "Approved.", "تأیید شد.")); });
      }, "is-primary"));
      if (p.status !== "none") acts.push(btn(p.status === "pending" ? L("رفض", "Reject", "رد") : L("فك الربط", "Unlink", "قطع اتصال"), function () {
        ask(L("فك ربط الحساب؟", "Unlink this account?", "اتصال حساب قطع شود؟"), p.name + " — " + L("لن يرى هذا الحساب الدرجات حتى يُكتب الرقم من جديد.", "This account will not see the grades until the number is entered again.", "این حساب تا وارد کردن دوباره شماره نمرات را نمی‌بیند."), L("فك الربط", "Unlink", "قطع اتصال"), true).then(function (y) { if (y) act("link", { person_id: p.id, action: "unlink" }, L("فُك الربط.", "Unlinked.", "اتصال قطع شد.")); });
      }));
      box.appendChild(item(p.name, p.account ? L("الحساب: ", "Account: ", "حساب: ") + p.account : "", { linked: L("مربوط", "Linked", "متصل"), pending: L("ينتظر موافقتك", "Needs your approval", "در انتظار تأیید شما"), none: L("لم يربط بعد", "Not linked", "متصل نشده") }[p.status], { linked: "is-on", pending: "is-warn" }[p.status], acts));
    });
    if (list.length > 200) box.appendChild(el("p", "tt-sub", L("تظهر أول 200 نتيجة. استعمل البحث.", "Showing the first 200. Use search.", "۲۰۰ نتیجه نخست نمایش داده شد. از جستجو استفاده کنید.")));
  }
  $("gaSearch").addEventListener("input", people);

  /* ---------- الرفع ---------- */
  [1, 2, 3].forEach(function (n) { $("gaTerm").appendChild(new Option(Gr.termName(n), n)); });
  var sels = [].slice.call(document.querySelectorAll("#gaMap select"));
  function map() { var m = {}; sels.forEach(function (s) { m[s.getAttribute("data-col")] = Number(s.value); }); return m; }
  function setText(text) {
    var t = P.table(text); $("gaMsg").textContent = "";
    if (!t.length) return clearUpload();
    var g = P.guess(t[0]), head = g.identifier >= 0 || g.course >= 0 || g.grade >= 0, width = Math.max.apply(null, t.map(function (r) { return r.length; }));
    parsed = { t: t, head: head };
    sels.forEach(function (s) {
      var k = s.getAttribute("data-col"); s.replaceChildren(new Option("—", "-1"));
      for (var i = 0; i < width; i++) s.appendChild(new Option((head && t[0][i]) || L("العمود ", "Column ", "ستون ") + (i + 1), i));
      s.value = String(head ? g[k] : -1);
    });
    $("gaMap").hidden = false; preview();
  }
  function preview() {
    if (!parsed) return;
    var m = map(), body = $("gaPrev"), iss = $("gaIssues"), st = $("gaPrevStats"), send = $("gaSend");
    body.replaceChildren(); iss.replaceChildren(); st.replaceChildren(); send.disabled = true;
    if (m.identifier < 0 || m.course < 0 || m.grade < 0) { iss.appendChild(el("div", "tt-err", L("حدد أعمدة الرقم الجامعي والمادة والدرجة.", "Choose the number, subject and grade columns.", "ستون‌های شماره، درس و نمره را انتخاب کنید."))); return; }
    var r = P.rows(parsed.t, m, parsed.head), ids = {}; r.rows.forEach(function (x) { ids[x.identifier || x.code] = 1; });
    stat(st, L("الصفوف", "Rows", "ردیف‌ها"), r.rows.length); stat(st, L("الطلاب", "Students", "دانشجویان"), Object.keys(ids).length);
    r.rows.slice(0, 12).forEach(function (x, i) {
      var tr = el("tr", r.issues.indexOf(r.lines[i]) >= 0 ? "is-invalid" : "");
      [x.code || P.mask(x.identifier), x.name, x.course, x.grade].forEach(function (v) { var td = el("td"); td.appendChild(el("bdi", "", v)); tr.appendChild(td); }); body.appendChild(tr);
    });
    if (r.issues.length) iss.appendChild(el("div", "tt-err", L("صفوف ناقصة، أرقامها في الملف: ", "Incomplete rows, by line: ", "ردیف‌های ناقص، شماره سطر: ") + r.issues.slice(0, 20).join("، ")));
    send.disabled = !!r.issues.length || !r.rows.length;
  }
  sels.forEach(function (s) { s.addEventListener("change", preview); });
  $("gaPaste").addEventListener("input", function () { setText($("gaPaste").value); });
  $("gaFile").addEventListener("change", function () {
    var f = $("gaFile").files[0]; if (!f) return;
    if (f.size > 1000000) { $("gaMsg").textContent = L("الملف أكبر من 1 ميغابايت.", "The file is larger than 1 MB.", "فایل بزرگ‌تر از ۱ مگابایت است."); return; }
    var r = new FileReader(); r.onload = function () { $("gaPaste").value = ""; setText(String(r.result || "")); }; r.readAsText(f, "utf-8");
  });
  function clearUpload() { parsed = null; $("gaPaste").value = ""; $("gaFile").value = ""; $("gaMap").hidden = true; $("gaPrev").replaceChildren(); }
  $("gaClear").addEventListener("click", function () { clearUpload(); $("gaMsg").textContent = ""; });
  $("gaSend").addEventListener("click", function () {
    var title = $("gaName").value.trim(), msg = $("gaMsg");
    if (!title) { msg.textContent = errText({ error: "title_required" }); $("gaName").focus(); return; }
    var r = P.rows(parsed.t, map(), parsed.head), b = $("gaSend"); b.disabled = true; msg.textContent = L("جارٍ الحفظ…", "Saving…", "در حال ذخیره…");
    Gr.api("admin/upload", { stage_id: stageId, term: Number($("gaTerm").value), title: title, rows: r.rows }).then(function (d) {
      b.disabled = false;
      if (d.status !== 201) { msg.textContent = errText(d) + (d.rows && d.rows.length ? " (" + L("أسطر ", "lines ", "سطر ") + d.rows.slice(0, 15).map(function (i) { return r.lines[i]; }).join("، ") + ")" : ""); return; }
      clearUpload(); $("gaName").value = ""; msg.textContent = L("حُفظ الكشف مسودةً. راجعه أدناه ثم انشره.", "Saved as a draft. Check it below, then publish.", "به‌عنوان پیش‌نویس ذخیره شد. پایین بررسی و سپس منتشر کنید."); load();
    });
  });
  $("gaRoster").addEventListener("click", function () {
    var b = $("gaRoster"); b.disabled = true;
    Gr.api("admin/roster?stage_id=" + stageId).then(function (d) {
      b.disabled = false;
      if (d.status !== 200) return toast(errText(d));
      if (!d.students.length) return toast(L("لا طلاب مؤكدين في هذه المرحلة.", "No confirmed students in this stage.", "دانشجوی تأییدشده‌ای در این مرحله نیست."));
      var u = URL.createObjectURL(new Blob([P.csv(["Number", "Name", "Subject", "Grade"], d.students.map(function (s) { return [s.code, s.name, "", ""]; }))], { type: "text/csv;charset=utf-8" }));
      var a = el("a"); a.href = u; a.download = "stage-" + stageId + ".csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  });
  stages("");
})();
