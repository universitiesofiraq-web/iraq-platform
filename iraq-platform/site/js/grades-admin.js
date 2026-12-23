/* grades-admin.js — إدارة درجات المرحلة لممثل القسم أو الكلية أو الجامعة والمشرف العام.
   الجدول يُقرأ في المتصفح ويبقى في الذاكرة فقط؛ الخادم يحوّل الأرقام إلى بصمات ويفحص الصلاحية في كل طلب. */
(function () {
  "use strict";
  var L = Gr.L, el = Gr.el, P = GradesParse, $ = function (id) { return document.getElementById(id); }, toast = Gr.toast, ask = Gr.ask, btn = Gr.btn, item = Gr.item;
  var data = null, stageId = 0, parsed = null, isAdmin = false;

  function errText(d) {
    return ({
      forbidden: L("لا تملك صلاحية على هذه المرحلة.", "You do not manage this stage."),
      unauthorized: L("انتهت الجلسة. سجّل الدخول مرة أخرى.", "Your session ended. Sign in again."),
      title_required: L("اكتب عنوان الكشف.", "Enter a sheet title."),
      too_many_rows: L("الكشف أكبر من 3000 صف. قسّمه.", "The sheet has more than 3000 rows. Split it."),
      invalid_rows: L("صفوف ناقصة أو أرقامها غير صحيحة", "Rows with missing data or invalid numbers"),
      name_mismatch: L("رقم واحد باسمين مختلفين", "One number appears with two names"),
      duplicate_rows: L("المادة مكررة للطالب نفسه", "The same subject is repeated for one student"),
      unknown_code: L("رمز طالب غير معروف في هذه المرحلة", "Unknown student code for this stage"),
      not_found: L("لم يعد هذا العنصر موجوداً.", "This item no longer exists."),
      network: L("لا اتصال بالإنترنت.", "No internet connection.")
    })[d.error] || L("تعذّر تنفيذ العملية. حاول مرة أخرى.", "That did not work. Try again.");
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
        if (d.error === "not_enabled") return gate(L("الدرجات غير مفعّلة", "Grades are not enabled"), L("لتفعيلها يضيف مالك المنصة GRADES_ENABLED=1 والسر GRADES_SECRET في إعدادات Cloudflare. الخطوات في docs/GRADES-SETUP.md.", "To turn them on, the platform owner adds GRADES_ENABLED=1 and the GRADES_SECRET secret in Cloudflare. Steps are in docs/GRADES-SETUP.md."));
        if (d.status === 401) return gate(L("سجّل الدخول", "Sign in"), L("هذه الصفحة لإدارة القسم.", "This page is for department staff."), { label: L("تسجيل الدخول", "Sign in"), href: "login.html?next=grades-admin.html" });
        if (d.status === 403) return gate(L("ليست لديك صلاحية", "You do not have access"), L("الدرجات يديرها ممثل القسم أو الكلية أو الجامعة فقط.", "Only department, college or university representatives manage grades."));
        return gate(L("تعذّر التحميل", "Could not load"), errText(d), { label: L("إعادة المحاولة", "Try again"), href: "grades-admin.html" });
      }
      isAdmin = d.admin; $("gaGate").hidden = true; $("gaPick").hidden = false; $("gaFindWrap").hidden = !isAdmin && d.items.length < 20 && !q;
      var sel = $("gaStage"), want = String(stageId || new URLSearchParams(location.search).get("stage_id") || "");
      sel.replaceChildren(new Option(L("اختر المرحلة", "Choose a stage"), ""));
      d.items.forEach(function (s) { sel.appendChild(new Option(s.department + " — " + Gr.stageName(s.number) + " (" + s.college + (isAdmin ? "، " + s.university : "") + ")", s.id)); });
      $("gaPickMsg").textContent = d.items.length ? "" : isAdmin && !q ? L("اكتب اسم القسم أو الكلية أو الجامعة.", "Type a department, college or university name.") : L("لا نتائج.", "No results.");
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
  function render() {
    var s = data.stage; $("gaPlace").textContent = Gr.iso(s.department) + " · " + Gr.stageName(s.number) + " · " + Gr.iso(s.college);
    var st = $("gaStats"); st.replaceChildren();
    stat(st, L("الكشوف", "Sheets"), data.sheets.length); stat(st, L("الطلاب", "Students"), data.people.length);
    stat(st, L("مربوطون", "Linked"), data.people.filter(function (p) { return p.status === "linked"; }).length);
    var al = $("gaAlerts"); al.replaceChildren();
    if (data.conflicts.length) {
      al.appendChild(el("h2", "tt-h2 gr-gap", L("محاولات على رقم مربوط بحساب آخر", "Attempts on a number already linked")));
      data.conflicts.forEach(function (c) {
        al.appendChild(item(c.name, L("حاول «" + Gr.iso(c.account) + "» ربط رقم مربوط الآن بحساب «" + Gr.iso(c.holder || "—") + "». إن كان الأول هو الصحيح، فك الربط من قائمة الطلاب.", "“" + Gr.iso(c.account) + "” tried a number linked to “" + Gr.iso(c.holder || "—") + "”. If the first is the real owner, unlink it in the student list."), Gr.date(c.at), "is-warn",
          [btn(L("إغلاق التنبيه", "Dismiss"), function () { act("dismiss", { id: c.id }, L("أُغلق التنبيه.", "Dismissed.")); })]));
      });
    }
    var box = $("gaSheets"); box.replaceChildren();
    if (!data.sheets.length) box.appendChild(el("div", "tt-empty", L("لا كشوف لهذه المرحلة بعد.", "No sheets for this stage yet.")));
    data.sheets.forEach(function (x) {
      box.appendChild(item(x.title, Gr.termName(x.term) + " · " + Gr.date(x.at) + " · " + L("طلاب: ", "Students: ") + x.students + " · " + L("درجات: ", "Grades: ") + x.rows + " · " + L("مربوطون: ", "Linked: ") + x.linked,
        x.published ? L("منشور", "Published") : L("مسودة", "Draft"), x.published ? "is-on" : "", [
          x.published ? btn(L("إخفاء عن الطلاب", "Hide from students"), function () { act("publish", { id: x.id, published: false }, L("أُخفي الكشف.", "Sheet hidden.")); })
            : btn(L("نشر", "Publish"), function () {
              ask(L("نشر الكشف للطلاب؟", "Publish this sheet?"), x.title + " — " + L("يرى كل طالب مربوط درجاته فقط، ويصله إشعار بلا درجات.", "Each linked student sees only their own grades and gets a notification without any grade in it."), L("نشر", "Publish"))
                .then(function (y) { if (y) act("publish", { id: x.id, published: true }, L("نُشر الكشف.", "Sheet published.")); });
            }, "is-primary"),
          btn(x.show_top ? L("إيقاف قائمة الأوائل", "Turn off top list") : L("إظهار قائمة الأوائل", "Turn on top list"), function () {
            if (x.show_top) return act("settings", { id: x.id, show_top: false }, L("أُوقفت القائمة.", "Top list is off."));
            ask(L("إظهار أسماء الأوائل؟", "Show top students' names?"), L("سيرى طلاب هذا الكشف أسماء أفضل 10 ومعدلاتهم. لا تفعّلها إلا بموافقة رسمية. لا تظهر إن قلّ من اكتملت درجاتهم عن 20.", "Students on this sheet will see the names and averages of the top 10. Turn it on only with official approval. It stays hidden if fewer than 20 students have complete grades."), L("إظهار", "Turn on"))
              .then(function (y) { if (y) act("settings", { id: x.id, show_top: true }, L("فُعّلت القائمة.", "Top list is on.")); });
          }),
          btn(L("حذف", "Delete"), function () {
            ask(L("حذف الكشف نهائياً؟", "Delete this sheet permanently?"), x.title + " — " + L("تختفي درجاته من حسابات الطلاب ولا يمكن التراجع.", "Its grades disappear from student accounts. This cannot be undone."), L("حذف", "Delete"), true)
              .then(function (y) { if (y) act("delete", { id: x.id }, L("حُذف الكشف.", "Sheet deleted.")); });
          }, "is-danger")]));
    });
    people();
  }
  function people() {
    var q = $("gaSearch").value.trim().toLowerCase(), box = $("gaPeople"); box.replaceChildren();
    var list = data.people.filter(function (p) { return !q || (p.name + " " + p.account).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) box.appendChild(el("div", "tt-empty", q ? L("لا نتائج.", "No results.") : L("يظهر الطلاب هنا بعد رفع أول كشف.", "Students appear here after the first upload.")));
    list.slice(0, 200).forEach(function (p) {
      var acts = [];
      if (p.status === "pending") acts.push(btn(L("موافقة", "Approve"), function () {
        ask(L("هل هما الشخص نفسه؟", "Is this the same person?"), L("في الكشف: ", "On the sheet: ") + p.name + " — " + L("اسم الحساب: ", "Account name: ") + p.account, L("موافقة", "Approve")).then(function (y) { if (y) act("link", { person_id: p.id, action: "approve" }, L("تمت الموافقة.", "Approved.")); });
      }, "is-primary"));
      if (p.status !== "none") acts.push(btn(p.status === "pending" ? L("رفض", "Reject") : L("فك الربط", "Unlink"), function () {
        ask(L("فك ربط الحساب؟", "Unlink this account?"), p.name + " — " + L("لن يرى هذا الحساب الدرجات حتى يُكتب الرقم من جديد.", "This account will not see the grades until the number is entered again."), L("فك الربط", "Unlink"), true).then(function (y) { if (y) act("link", { person_id: p.id, action: "unlink" }, L("فُك الربط.", "Unlinked.")); });
      }));
      box.appendChild(item(p.name, p.account ? L("الحساب: ", "Account: ") + Gr.iso(p.account) : "", { linked: L("مربوط", "Linked"), pending: L("ينتظر موافقتك", "Needs your approval"), none: L("لم يربط بعد", "Not linked") }[p.status], { linked: "is-on", pending: "is-warn" }[p.status], acts));
    });
    if (list.length > 200) box.appendChild(el("p", "tt-sub", L("تظهر أول 200 نتيجة. استعمل البحث.", "Showing the first 200. Use search.")));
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
      for (var i = 0; i < width; i++) s.appendChild(new Option((head && t[0][i]) || L("العمود ", "Column ") + (i + 1), i));
      s.value = String(head ? g[k] : -1);
    });
    $("gaMap").hidden = false; preview();
  }
  function preview() {
    if (!parsed) return;
    var m = map(), body = $("gaPrev"), iss = $("gaIssues"), st = $("gaPrevStats"), send = $("gaSend");
    body.replaceChildren(); iss.replaceChildren(); st.replaceChildren(); send.disabled = true;
    if (m.identifier < 0 || m.course < 0 || m.grade < 0) { iss.appendChild(el("div", "tt-err", L("حدد أعمدة الرقم الجامعي والمادة والدرجة.", "Choose the number, subject and grade columns."))); return; }
    var r = P.rows(parsed.t, m, parsed.head), ids = {}; r.rows.forEach(function (x) { ids[x.identifier || x.code] = 1; });
    stat(st, L("الصفوف", "Rows"), r.rows.length); stat(st, L("الطلاب", "Students"), Object.keys(ids).length);
    r.rows.slice(0, 12).forEach(function (x, i) {
      var tr = el("tr", r.issues.indexOf(r.lines[i]) >= 0 ? "is-invalid" : "");
      [x.code || P.mask(x.identifier), x.name, x.course, x.grade].forEach(function (v) { var td = el("td"); td.appendChild(el("bdi", "", v)); tr.appendChild(td); }); body.appendChild(tr);
    });
    if (r.issues.length) iss.appendChild(el("div", "tt-err", L("صفوف ناقصة، أرقامها في الملف: ", "Incomplete rows, by line: ") + r.issues.slice(0, 20).join("، ")));
    send.disabled = !!r.issues.length || !r.rows.length;
  }
  sels.forEach(function (s) { s.addEventListener("change", preview); });
  $("gaPaste").addEventListener("input", function () { setText($("gaPaste").value); });
  $("gaFile").addEventListener("change", function () {
    var f = $("gaFile").files[0]; if (!f) return;
    if (f.size > 1000000) { $("gaMsg").textContent = L("الملف أكبر من 1 ميغابايت.", "The file is larger than 1 MB."); return; }
    var r = new FileReader(); r.onload = function () { $("gaPaste").value = ""; setText(String(r.result || "")); }; r.readAsText(f, "utf-8");
  });
  function clearUpload() { parsed = null; $("gaPaste").value = ""; $("gaFile").value = ""; $("gaMap").hidden = true; $("gaPrev").replaceChildren(); }
  $("gaClear").addEventListener("click", function () { clearUpload(); $("gaMsg").textContent = ""; });
  $("gaSend").addEventListener("click", function () {
    var title = $("gaName").value.trim(), msg = $("gaMsg");
    if (!title) { msg.textContent = errText({ error: "title_required" }); $("gaName").focus(); return; }
    var r = P.rows(parsed.t, map(), parsed.head), b = $("gaSend"); b.disabled = true; msg.textContent = L("جارٍ الحفظ…", "Saving…");
    Gr.api("admin/upload", { stage_id: stageId, term: Number($("gaTerm").value), title: title, rows: r.rows }).then(function (d) {
      b.disabled = false;
      if (d.status !== 201) { msg.textContent = errText(d) + (d.rows && d.rows.length ? " (" + L("أسطر ", "lines ") + d.rows.slice(0, 15).map(function (i) { return r.lines[i]; }).join("، ") + ")" : ""); return; }
      clearUpload(); $("gaName").value = ""; msg.textContent = L("حُفظ الكشف مسودةً. راجعه أدناه ثم انشره.", "Saved as a draft. Check it below, then publish."); load();
    });
  });
  $("gaRoster").addEventListener("click", function () {
    var b = $("gaRoster"); b.disabled = true;
    Gr.api("admin/roster?stage_id=" + stageId).then(function (d) {
      b.disabled = false;
      if (d.status !== 200) return toast(errText(d));
      if (!d.students.length) return toast(L("لا طلاب مؤكدين في هذه المرحلة.", "No confirmed students in this stage."));
      var u = URL.createObjectURL(new Blob([P.csv(["Number", "Name", "Subject", "Grade"], d.students.map(function (s) { return [s.code, s.name, "", ""]; }))], { type: "text/csv;charset=utf-8" }));
      var a = el("a"); a.href = u; a.download = "stage-" + stageId + ".csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  });
  stages("");
})();
