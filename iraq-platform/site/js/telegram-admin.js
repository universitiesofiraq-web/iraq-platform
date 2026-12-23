/* telegram-admin.js — ربط مجموعات تلغرام بمرحلة، وإكمال الملفات الناقصة. الصلاحيات كلها في functions/_lib/telegram.js. */
(function () {
  "use strict";
  var L = Gr.L, el = Gr.el, btn = Gr.btn, item = Gr.item, toast = Gr.toast, $ = function (id) { return document.getElementById(id); };
  var stageId = 0, data = null, isAdmin = false;
  var api = function (p, b) { return Gr.api("/api/telegram/" + p, b); };

  function errText(e) {
    return ({
      forbidden: L("لا تملك صلاحية على هذه المرحلة أو المادة.", "You do not manage this stage or subject."),
      unauthorized: L("انتهت الجلسة. سجّل الدخول مرة أخرى.", "Your session ended. Sign in again."),
      quota: L("بلغت المرحلة حد اليوم. أعد المحاولة غداً.", "The stage reached today's limit. Try again tomorrow."),
      too_big: L("الملف أكبر من 20 ميغابايت.", "The file is larger than 20 MB."),
      not_pdf: L("الملف ليس PDF سليماً.", "The file is not a valid PDF."),
      download: L("تعذّر تنزيل الملف من تلغرام.", "Could not download the file from Telegram."),
      server: L("تعذّر الحفظ.", "Could not save."),
      busy: L("يُعالَج هذا الملف الآن أو عولج من قبل.", "This file is being handled or was already handled."),
      too_many_attempts: L("أنشأت رموزاً كثيرة. انتظر ربع ساعة.", "Too many codes. Wait 15 minutes."),
      telegram: L("رفض تلغرام الطلب. تأكد من رمز البوت.", "Telegram refused the request. Check the bot token."),
      network: L("لا اتصال بالإنترنت.", "No internet connection.")
    })[e] || L("تعذّر تنفيذ العملية. حاول مرة أخرى.", "That did not work. Try again.");
  }
  function gate(t, p, a) { $("tgGateT").textContent = t; $("tgGateP").textContent = p; $("tgGate").hidden = false; $("tgBody").hidden = true; var n = $("tgGateA"); n.hidden = !a; if (a) { n.textContent = a.label; n.href = a.href; } }
  function act(path, body, okText) { return api(path, body).then(function (d) { if (d.status !== 200) { toast(errText(d.error)); return false; } toast(okText); return load(); }); }

  function start() {
    return Promise.all([api("status"), api("stages")]).then(function (r) {
      var d = r[0], s = r[1];
      if (d.status !== 200 || s.status !== 200) {
        var bad = d.status !== 200 ? d : s;
        if (bad.error === "not_enabled") return gate(L("بوت تلغرام غير مفعّل", "The Telegram bot is not enabled"), L("لتفعيله يضيف مالك المنصة السر TELEGRAM_BOT_TOKEN في إعدادات Cloudflare. الخطوات في docs/TELEGRAM-SETUP.md.", "To turn it on, the platform owner adds the TELEGRAM_BOT_TOKEN secret in Cloudflare. Steps are in docs/TELEGRAM-SETUP.md."));
        if (bad.status === 401) return gate(L("سجّل الدخول", "Sign in"), L("هذه الصفحة لمسؤولي المراحل.", "This page is for stage staff."), { label: L("تسجيل الدخول", "Sign in"), href: "login.html?next=telegram-admin.html" });
        if (bad.status === 403) return gate(L("ليست لديك صلاحية", "You do not have access"), L("يدير البوت ممثلو المراحل ومن فوقهم.", "Stage representatives and above manage the bot."));
        return gate(L("تعذّر التحميل", "Could not load"), errText(bad.error), { label: L("إعادة المحاولة", "Try again"), href: "telegram-admin.html" });
      }
      isAdmin = d.admin; $("tgGate").hidden = true; $("tgBody").hidden = false; $("tgFindWrap").hidden = !isAdmin; top(d); fill(s.items, "");
    });
  }
  function top(d) {
    var st = $("tgStats"), w = $("tgWarn"); st.replaceChildren(); w.replaceChildren();
    if (d.bot) { var s = el("span", "tt-stat", L("البوت: ", "Bot: ")); s.appendChild(el("bdi", "", "@" + d.bot.username)); st.appendChild(s); }
    else w.appendChild(el("div", "tt-err gr-gap", L("لا يرد تلغرام على رمز البوت.", "Telegram does not accept the bot token.")));
    if (d.webhook) st.appendChild(el("span", "tt-stat", d.webhook.active ? L("الاستقبال مفعّل", "Delivery is on") : L("الاستقبال متوقف", "Delivery is off")));
    $("tgHookBox").hidden = !(d.webhook && !d.webhook.active);
    if (d.bot && !d.bot.reads_groups) w.appendChild(el("p", "tt-sub", L("البوت لا يرى ملفات المجموعات بعد. في BotFather اكتب \u2066/setprivacy\u2069 ثم اختر البوت ثم Disable، وأعد إضافته إلى المجموعة.", "The bot cannot see group files yet. In BotFather send \u2066/setprivacy\u2069, choose the bot, then Disable, and add it to the group again.")));
  }
  $("tgHook").addEventListener("click", function () { api("webhook", {}).then(function (d) { if (d.status !== 200) return toast(errText(d.error)); toast(L("فُعّل الاستقبال.", "Delivery is on.")); api("status").then(function (x) { if (x.status === 200) top(x); }); }); });

  function fill(items, q) {
    var sel = $("tgStage"); sel.replaceChildren(new Option(L("اختر المرحلة", "Choose a stage"), ""));
    items.forEach(function (s) { sel.appendChild(new Option(s.department + " — " + Gr.stageName(s.number) + " (" + s.college + (isAdmin ? "، " + s.university : "") + ")", s.id)); });
    $("tgPickMsg").textContent = items.length ? "" : isAdmin && !q ? L("اكتب اسم القسم أو الكلية أو الجامعة.", "Type a department, college or university name.") : L("لا نتائج.", "No results.");
    if (items.length === 1) sel.value = String(items[0].id);
    choose();
  }
  var ft; $("tgFind").addEventListener("input", function () { clearTimeout(ft); ft = setTimeout(function () { var q = $("tgFind").value.trim(); api("stages?q=" + encodeURIComponent(q)).then(function (d) { if (d.status === 200) fill(d.items, q); }); }, 350); });
  function choose() { stageId = Number($("tgStage").value) || 0; $("tgApp").hidden = true; $("tgCode").replaceChildren(); $("tgAccCode").replaceChildren(); if (stageId) load(); }
  $("tgStage").addEventListener("change", choose);

  function load() {
    var want = stageId;
    return api("status?stage_id=" + want).then(function (d) {
      if (want !== stageId) return;
      if (d.status !== 200) { $("tgPickMsg").textContent = errText(d.error); return; }
      data = d; $("tgPickMsg").textContent = ""; $("tgApp").hidden = false; render();
    });
  }
  function options(sel, first) { sel.replaceChildren(new Option(first, "")); data.subjects.forEach(function (s) { sel.appendChild(new Option(s.name_ar, s.id)); }); return sel; }
  var subjectName = function (id) { var s = data.subjects.filter(function (x) { return x.id === id; })[0]; return s ? s.name_ar : ""; };

  function render() {
    options($("tgSubject"), L("كل المواد (من اسم الملف)", "All subjects (from the file name)"));
    var g = $("tgGroups"); g.replaceChildren();
    if (!data.groups.length) g.appendChild(el("div", "tt-empty", L("لا مجموعات مربوطة بهذه المرحلة.", "No groups are linked to this stage.")));
    data.groups.forEach(function (x) {
      g.appendChild(item(x.title, (x.subject_id ? Gr.iso(subjectName(x.subject_id)) : L("كل المواد", "All subjects")) + " · " + L("ربطها: ", "Linked by: ") + Gr.iso(x.by_name || "—") + " · " + Gr.date(x.at),
        x.auto_publish ? L("نشر تلقائي", "Publishes automatically") : L("بعد المراجعة", "After review"), x.auto_publish ? "is-warn" : "is-on", [
          btn(x.auto_publish ? L("إعادة المراجعة", "Require review") : L("نشر تلقائي", "Publish automatically"), function () {
            if (x.auto_publish) return act("group", { chat_id: x.chat_id, auto_publish: false }, L("ستنتظر الملفات المراجعة.", "Files will wait for review."));
            Gr.ask(L("نشر الملفات بلا مراجعة؟", "Publish files without review?"), L("أي ملف PDF يرسله أي عضو في المجموعة سيظهر للطلاب فوراً.", "Any PDF sent by any group member will appear to students at once."), L("تفعيل", "Turn on"))
              .then(function (y) { if (y) act("group", { chat_id: x.chat_id, auto_publish: true }, L("فُعّل النشر التلقائي.", "Automatic publishing is on.")); });
          }),
          btn(L("فك الربط", "Unlink"), function () {
            Gr.ask(L("فك ربط المجموعة؟", "Unlink this group?"), x.title + " — " + L("لن تُنقل ملفاتها الجديدة. تبقى الملفات السابقة.", "New files will not be moved. Earlier files stay."), L("فك الربط", "Unlink"), true)
              .then(function (y) { if (y) act("unlink", { chat_id: x.chat_id }, L("فُك الربط.", "Unlinked.")); });
          }, "is-danger")]));
    });
    var f = $("tgFiles"); f.replaceChildren();
    if (!data.files.length) f.appendChild(el("div", "tt-empty", L("لا ملفات تنتظر.", "No files are waiting.")));
    data.files.forEach(function (x) { f.appendChild(fileCard(x)); });
    var a = $("tgAcc"); a.replaceChildren();
    if (data.account) a.appendChild(item(data.account.name || L("حساب تلغرام", "Telegram account"), L("ملفاتك إلى البوت تذهب إلى: ", "Files you send go to: ") + (data.account.stage ? Gr.iso(data.account.stage.department) + " · " + Gr.stageName(data.account.stage.number) : "—"), L("مربوط", "Linked"), "is-on", [
      btn(L("فك الربط", "Unlink"), function () { act("account/unlink", {}, L("فُك الربط.", "Unlinked.")); }, "is-danger")]));
    var tb = el("div", "tt-toolbar gr-gap"); tb.appendChild(btn(data.account ? L("تغيير المرحلة إلى المختارة", "Switch to the chosen stage") : L("ربط حسابي", "Link my account"), function () { code("account", $("tgAccCode")); })); a.appendChild(tb);
  }

  function code(kind, box) {
    var sub = $("tgSubject").value;
    api("code", { stage_id: stageId, kind: kind, subject_id: kind === "group" && sub ? Number(sub) : null }).then(function (d) {
      if (d.status !== 200) return toast(errText(d.error));
      box.replaceChildren(); var c = el("div", "gr-item gr-gap"), m = el("div");
      m.appendChild(el("strong", "", kind === "group" ? L("أضف البوت إلى مجموعتك", "Add the bot to your group") : L("افتح البوت واضغط Start", "Open the bot and press Start")));
      m.appendChild(el("small", "", (kind === "group" ? L("افتح الرابط واختر المجموعة. أو أضف البوت ثم اكتب في المجموعة:", "Open the link and choose the group, or add the bot and send this in the group:") : L("أو أرسل إلى البوت:", "Or send this to the bot:"))));
      var k = el("code", "gr-code", (kind === "group" ? "/link " : "/start ") + d.code); k.dir = "ltr"; m.appendChild(k);
      m.appendChild(el("small", "", L("الرمز لمرة واحدة، وينتهي بعد 15 دقيقة. لا ترسله لأحد.", "The code works once and expires in 15 minutes. Do not share it.")));
      c.appendChild(m); var acts = el("div", "tt-row-acts");
      if (d.link) { var a = el("a", "tt-btn is-primary", L("فتح تلغرام", "Open Telegram")); a.href = d.link; a.target = "_blank"; a.rel = "noopener noreferrer"; acts.appendChild(a); }
      acts.appendChild(btn(L("تحديث", "Refresh"), function () { box.replaceChildren(); load(); })); c.appendChild(acts); box.appendChild(c);
    });
  }
  $("tgNew").addEventListener("click", function () { code("group", $("tgCode")); });

  function fileCard(x) {
    var w = el("form", "gr-item gr-file"), h = el("div"), t = el("strong"); t.appendChild(el("bdi", "", x.name)); h.appendChild(t);
    h.appendChild(el("small", "", [x.sender && Gr.iso(x.sender), Gr.date(x.at)].filter(Boolean).join(" · "))); if (x.error) h.appendChild(el("small", "gr-bad", errText(x.error))); w.appendChild(h);
    var f = el("div", "tt-form"), lab = function (label, n) { var l = el("label"); l.appendChild(el("span", "", label)); l.appendChild(n); f.appendChild(l); return n; };
    var sub = lab(L("المادة", "Subject"), options(el("select"), L("اختر المادة", "Choose a subject"))); if (x.subject_id) sub.value = String(x.subject_id);
    var type = el("select"); type.appendChild(new Option(L("محاضرة", "Lecture"), "lecture")); type.appendChild(new Option(L("أسئلة سنوات سابقة", "Past questions"), "exam")); type.value = x.type; lab(L("النوع", "Type"), type);
    var num = el("input"); num.type = "number"; num.min = 1; num.max = 999; num.inputMode = "numeric"; num.value = x.number || ""; lab(L("رقم المحاضرة", "Lecture number"), num);
    var title = el("input"); title.maxLength = 200; title.dir = "auto"; title.value = x.title; lab(L("العنوان", "Title"), title);
    var sync = function () { num.disabled = title.disabled = type.value === "exam"; }; type.addEventListener("change", sync); sync(); w.appendChild(f);
    var a = el("div", "tt-row-acts"), go = el("button", "tt-btn is-primary", L("رفع إلى المادة", "Send to subject")); go.type = "submit"; a.appendChild(go);
    a.appendChild(btn(L("تجاهل", "Ignore"), function () { act("ignore", { id: x.id }, L("تُجوهل الملف.", "File ignored.")); })); w.appendChild(a);
    w.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!sub.value) return sub.focus(); if (type.value === "lecture" && !(Number(num.value) > 0)) return num.focus();
      go.disabled = true;
      api("resolve", { id: x.id, subject_id: Number(sub.value), type: type.value, number: Number(num.value) || null, title: title.value.trim() }).then(function (d) {
        go.disabled = false; toast(d.status !== 200 ? errText(d.error) : L("وصل الملف إلى مادته.", "The file reached its subject.")); load();
      });
    });
    return w;
  }
  start();
})();
