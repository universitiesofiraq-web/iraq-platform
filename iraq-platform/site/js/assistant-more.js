/* js/assistant-more.js — نافذتان من قائمة أدوات المساعد: «سجل درجاتي» و«معلومات قسمي» (ملاحظات القسم وفهرس محاضرات المرحلة).
   تستعمل مسارات /api/study-assistant الموجودة و/api/assistant/kb. الإدارة تظهر لمن يسمح له الخادم فقط. */
(function () {
  "use strict";
  var API = "api/study-assistant/";
  function L(ar, en, fa) { var l = "ar"; try { l = JSON.parse(localStorage.getItem("ms.lang")) || "ar"; } catch (e) { /* الأصل */ } return l === "en" ? en : l === "fa" ? fa : ar; }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function req(u, method, body) {
    return fetch(u, { method: method || "GET", credentials: "same-origin", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return d; }); }, function () { return { ok: false }; });
  }
  function err(d) { return (d.error && typeof d.error.message === "string" && L(d.error.message, "", "")) || d.message && L(d.message, "", "") || L("تعذّر الاتصال. أعد المحاولة.", "Could not connect. Try again.", "اتصال برقرار نشد. دوباره امتحان کن."); }
  function field(tag, label, attrs) { var i = el(tag, "field"); i.setAttribute("aria-label", label); if (tag !== "select") i.placeholder = label; Object.keys(attrs || {}).forEach(function (k) { i[k] = attrs[k]; }); i.dir = "auto"; return i; }
  function btn(text, cls) { var b = el("button", "btn btn-sm " + (cls || "btn-secondary"), text); b.type = "button"; return b; }
  // حذف بضغطتين بدل نافذة المتصفح
  function del(fn) { var b = btn(L("حذف", "Delete", "حذف")); b.className += " am-del"; b.onclick = function () { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = L("تأكيد الحذف", "Confirm", "تأیید حذف"); return; } b.disabled = true; fn(); }; return b; }

  function dialog(host, title) {
    var d = el("dialog", "am-dialog"), h = el("div", "am-head"), x = btn("✕"); x.className = "ai-ib"; x.setAttribute("aria-label", L("إغلاق", "Close", "بستن"));
    var t = el("h2", "", title); t.id = "am" + Date.now(); d.setAttribute("aria-labelledby", t.id); h.appendChild(t); h.appendChild(x);
    var body = el("div", "am-body"); d.appendChild(h); d.appendChild(body); host.appendChild(d);
    x.onclick = function () { d.close(); }; d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); d.addEventListener("close", function () { d.remove(); });
    d.showModal(); return body;
  }
  function wait(box) { box.textContent = ""; box.appendChild(el("p", "am-dim", L("جارٍ التحميل…", "Loading…", "در حال بارگذاری…"))); }
  function failed(box, d, again) { box.textContent = ""; var p = el("p", "am-err", err(d)); p.setAttribute("role", "alert"); box.appendChild(p); if (again) { var b = btn(L("أعد المحاولة", "Try again", "تلاش دوباره")); b.onclick = again; box.appendChild(b); } }

  /* ---------- درجاتي ---------- */
  var KINDS = [["سعي", "Coursework", "فعالیت"], ["نصف السنة", "Midyear", "میان‌سال"], ["نهائي", "Final", "نهایی"], ["اختبار", "Quiz", "آزمون"], ["عملي", "Practical", "عملی"], ["أخرى", "Other", "سایر"]];
  function grades(host) {
    var body = dialog(host, L("سجل درجاتي", "My grades record", "ثبت نمره‌هایم"));
    body.appendChild(el("p", "am-dim", L("تكتبها أنت، فيجيبك المساعد عنها (معدلك، أضعف مادة). محفوظة في حسابك ولا يراها غيرك، وليست درجات رسمية.", "You type them, so the assistant can answer about them. They are kept in your account, seen only by you, and are not official.", "خودت می‌نویسی تا دستیار درباره‌شان پاسخ دهد. در حساب تو می‌ماند، فقط خودت می‌بینی و رسمی نیست.")));
    var f = el("form", "am-form"), s = field("input", L("اسم المادة", "Subject", "نام درس"), { maxLength: 80, required: true }), k = field("select", L("النوع", "Type", "نوع"));
    KINDS.forEach(function (x) { var o = el("option", "", L(x[0], x[1], x[2])); o.value = x[0]; k.appendChild(o); });
    var a = field("input", L("الدرجة", "Grade", "نمره"), { type: "number", step: "any", min: "0", required: true }), m = field("input", L("من (100)", "Out of (100)", "از (100)"), { type: "number", step: "any", min: "1" }), add = btn(L("إضافة", "Add", "افزودن"), "btn-primary"); add.type = "submit";
    [s, k, a, m, add].forEach(function (x) { f.appendChild(x); }); body.appendChild(f);
    var msg = el("p", "am-dim"), list = el("div", "am-list"); msg.setAttribute("role", "status"); body.appendChild(msg); body.appendChild(list);
    function show(d) {
      list.textContent = ""; if (!d.ok) { failed(list, d, load); return; }
      msg.textContent = d.count ? L("معدلك التقريبي: ", "Approximate average: ", "میانگین تقریبی: ") + (d.averagePercent == null ? "—" : d.averagePercent + "%") : L("لم تسجّل أي درجة بعد.", "No grades recorded yet.", "هنوز نمره‌ای ثبت نشده.");
      (d.items || []).slice().reverse().forEach(function (g) {
        var r = el("div", "am-row"), t = el("div", "am-t"), st = el("strong", "", g.subject), kd = KINDS.filter(function (x) { return x[0] === g.kind; })[0]; st.dir = "auto"; t.appendChild(st);
        t.appendChild(el("small", "", [kd ? L(kd[0], kd[1], kd[2]) : g.kind, g.score + " / " + g.max, g.date].filter(Boolean).join(" · "))); r.appendChild(t);
        r.appendChild(del(function () { req(API + "grades", "DELETE", { id: g.id }).then(show); })); list.appendChild(r);
      });
    }
    function load() { wait(list); req(API + "grades").then(show); }
    f.addEventListener("submit", function (e) {
      e.preventDefault(); add.disabled = true;
      req(API + "grades", "POST", { subject: s.value, kind: k.value, score: a.value, max: m.value || 100 }).then(function (d) { add.disabled = false; if (!d.ok) { msg.textContent = err(d); return; } s.value = a.value = m.value = ""; show(d); });
    });
    load();
  }

  /* ---------- قسمي: الملاحظات والفهرس ---------- */
  var CATS = [["schedule", "الجدول", "Schedule", "برنامه"], ["exam", "مواعيد الامتحانات", "Exam dates", "تاریخ امتحان‌ها"], ["grading", "السعي والدرجات", "Grading", "نمره‌دهی"], ["announcement", "تبليغ", "Announcement", "اطلاعیه"], ["course", "مادة", "Subject", "درس"], ["lab", "مختبر", "Lab", "آزمایشگاه"], ["general", "عام", "General", "عمومی"]];
  function dept(host) {
    var body = dialog(host, L("معلومات قسمي", "My department info", "اطلاعات رشته‌ام"));
    var idx = el("section"), notes = el("section"); body.appendChild(idx); body.appendChild(notes);
    loadIdx(); loadNotes();

    function loadNotes() {
      wait(notes);
      req(API + "department/knowledge").then(function (d) {
        if (!d.ok) return failed(notes, d, loadNotes);
        notes.textContent = ""; notes.appendChild(el("h3", "", L("ملاحظات القسم", "Department notes", "یادداشت‌های رشته")));
        if (!d.departmentKey) { notes.appendChild(el("p", "am-dim", L("أكمل قسمك ومرحلتك أولاً.", "Set your department and stage first.", "اول رشته و مرحله‌ات را کامل کن."))); return; }
        if (!d.items.length) notes.appendChild(el("p", "am-dim", L("لا ملاحظات بعد. يضيفها ممثل القسم فيعرفها المساعد.", "No notes yet. The department representative adds them for the assistant.", "هنوز یادداشتی نیست. نمایندهٔ رشته آن‌ها را اضافه می‌کند.")));
        d.items.forEach(function (n) {
          var r = el("div", "am-row"), t = el("div", "am-t"), h = el("strong", "", n.title), c = el("p", "", n.content); h.dir = c.dir = "auto"; t.appendChild(h); t.appendChild(c); t.appendChild(el("small", "", String(n.updated_at).slice(0, 10))); r.appendChild(t);
          if (d.canManage) r.appendChild(del(function () { req(API + "department/knowledge", "DELETE", { id: n.id }).then(loadNotes); }));
          notes.appendChild(r);
        });
        if (!d.canManage) return;
        var f = el("form", "am-form"), k = field("select", L("النوع", "Type", "نوع")), t = field("input", L("العنوان", "Title", "عنوان"), { maxLength: 200, required: true }), c = field("textarea", L("المحتوى", "Content", "متن"), { maxLength: 6000, rows: 3, required: true }), b = btn(L("إضافة ملاحظة", "Add note", "افزودن یادداشت"), "btn-primary"), e1 = el("p", "am-err"); b.type = "submit";
        CATS.forEach(function (x) { var o = el("option", "", L(x[1], x[2], x[3])); o.value = x[0]; k.appendChild(o); });
        [k, t, c, b, e1].forEach(function (x) { f.appendChild(x); }); notes.appendChild(f);
        f.addEventListener("submit", function (e) { e.preventDefault(); b.disabled = true; req(API + "department/knowledge", "POST", { category: k.value, title: t.value, content: c.value }).then(function (r) { b.disabled = false; if (r.ok) loadNotes(); else e1.textContent = err(r); }); });
      });
    }

    function loadIdx() {
      wait(idx);
      req("api/assistant/kb").then(function (d) {
        idx.textContent = ""; idx.appendChild(el("h3", "", L("المحاضرات التي يعرفها المساعد", "Lectures the assistant knows", "جلساتی که دستیار می‌شناسد")));
        if (!d.ok) { idx.appendChild(el("p", "am-dim", d.error === "no_stage" ? L("أكمل قسمك ومرحلتك أولاً.", "Set your department and stage first.", "اول رشته و مرحله‌ات را کامل کن.") : err(d))); return; }
        var s = d.status, line = el("p", "am-dim", !s.files ? L("لا ملفات منشورة لمواد مرحلتك بعد.", "No files are published for your stage yet.", "هنوز فایلی برای مرحله‌ات منتشر نشده.")
          : L("قُرئ منها " + s.indexed + " من " + s.files + ". الباقي يُقرأ تلقائياً مع استعمال المساعد.", s.indexed + " of " + s.files + " read. The rest are read automatically as the assistant is used.", s.indexed + " از " + s.files + " خوانده شده. بقیه هنگام استفاده از دستیار خودکار خوانده می‌شود."));
        line.setAttribute("role", "status"); idx.appendChild(line);
        if (s.files) { var pr = el("progress"); pr.max = s.files; pr.value = s.indexed; pr.setAttribute("aria-label", line.textContent); idx.appendChild(pr); }
        if (s.noText) idx.appendChild(el("p", "am-dim", L("ملفات بلا نص قابل للقراءة (صور): ", "Files without readable text (scans): ", "فایل‌های بدون متن (تصویر): ") + s.noText));
        if (!d.canManage || s.indexed + s.noText >= s.files) return;
        var b = btn(L("اقرأ الملفات الباقية الآن", "Read the remaining files now", "فایل‌های باقی‌مانده را الان بخوان"), "btn-primary"); idx.appendChild(b);
        b.onclick = function () { b.disabled = true; readAll(d, line).then(loadIdx); };
      });
    }
    /* المدير: يستخرج متصفحه نص كل ملف باقٍ ويرسله، ثم يُحدَّث الفهرس. لا يعتمد على تحويل PDF في الخادم */
    function readAll(d, line) {
      var todo = d.status.items.filter(function (x) { return x.status !== "indexed" && x.status !== "empty"; }), i = 0, bad = 0;
      function next() {
        if (i >= todo.length) { if (bad) line.textContent = L("تعذّرت قراءة ", "Could not read ", "خوانده نشد: ") + bad; return Promise.resolve(); }
        var f = todo[i++]; line.textContent = L("يقرأ ", "Reading ", "در حال خواندن ") + i + " / " + todo.length + ": " + f.title;
        return AIChat._pdfText("api/file/" + encodeURIComponent(f.id)).then(function (pages) {
          return req(API + "dept/index", "POST", { fileId: f.id, pages: pages.map(function (p) { return { n: p.p, text: p.t }; }) }).then(function (r) { if (!r.ok) bad++; });
        }, function () { bad++; }).then(next);
      }
      return next().then(function () { var n = 0; return (function sync() { return req("api/assistant/kb/sync?retry=1", "POST").then(function (r) { if (r.ok && r.sync && (r.sync.indexed || []).length && n++ < 40) return sync(); }); })(); });
    }
  }
  window.AIMore = { grades: grades, dept: dept };
})();
