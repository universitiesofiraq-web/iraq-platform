/* grades.js — «درجاتي الجامعية». الخادم يتحقق من الحساب والعضوية ويرسل درجات صاحب الجلسة فقط؛ هذه الصفحة تعرض ما يصلها.
   الرقم الجامعي يُرسل مرة واحدة ثم يُمسح من الحقل، ولا يُحفظ في المتصفح. */
(function () {
  "use strict";
  var L = Gr.L, el = Gr.el, box = document.getElementById("grBody");

  function show() { box.replaceChildren.apply(box, arguments); box.setAttribute("aria-busy", "false"); }
  function gate(title, text, action) {
    var g = el("div", "gr-gate"); g.appendChild(el("h2", "", title)); g.appendChild(el("p", "", text));
    if (action) {
      var a = el(action.href ? "a" : "button", "tt-btn is-primary", action.label);
      if (action.href) a.href = action.href; else { a.type = "button"; a.addEventListener("click", action.run); }
      g.appendChild(a);
    }
    show(g);
  }

  /* خطوة كتابة الرقم: مرة واحدة */
  function claimForm(place) {
    var f = el("form", "gr-claim"), id = "grId";
    f.noValidate = true;
    f.appendChild(el("h2", "tt-h2", L("اربط حسابك بدرجاتك", "Link your account to your grades")));
    f.appendChild(el("p", "tt-sub", Gr.iso(place.department) + " · " + Gr.stageName(place.stage)));
    var lab = el("label", "", L("رقمك الجامعي كما في كشف الدرجات", "Your university number as it appears on the grade sheet")); lab.htmlFor = id;
    var inp = el("input", "tt-input"); inp.id = id; inp.dir = "ltr"; inp.maxLength = 40; inp.autocomplete = "off"; inp.setAttribute("autocapitalize", "characters"); inp.spellcheck = false;
    inp.setAttribute("aria-describedby", "grHelp grErr");
    var err = el("p", "tt-err"); err.id = "grErr"; err.setAttribute("role", "alert"); err.hidden = true;
    var help = el("p", "tt-sub", L("تكتبه مرة واحدة. لا نحفظ الرقم نفسه، ولا يستطيع حساب آخر استعماله بعدك. لك 5 محاولات في الساعة.",
      "You enter it once. We do not store the number itself, and no other account can use it after you. You have 5 attempts an hour.")); help.id = "grHelp";
    var b = el("button", "tt-btn is-primary", L("عرض درجاتي", "Show my grades")); b.type = "submit";
    [lab, inp, help, err, b].forEach(function (n) { f.appendChild(n); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      var say = function (t) { err.textContent = t; err.hidden = false; inp.setAttribute("aria-invalid", "true"); inp.focus(); };
      if (!v) return say(L("اكتب رقمك الجامعي.", "Enter your university number."));
      b.disabled = true; err.hidden = true;
      Gr.api("claim", { identifier: v }).then(function (d) {
        b.disabled = false;
        if (d.status === 200) { inp.value = ""; return render(d); }
        if (d.error === "already_linked" || d.error === "unverified" || d.error === "no_stage" || d.status === 401) return load();
        say({
          bad_identifier: L("الرقم غير صحيح. اكتبه كما في هويتك الجامعية.", "That number is not valid. Enter it as on your university ID."),
          not_found: L("لم نجد هذا الرقم في كشوف قسمك المنشورة. تأكد من كتابته، أو انتظر نشر درجات قسمك.", "We could not find this number in your department's published sheets. Check it, or wait until your department publishes grades."),
          claimed: L("هذا الرقم مربوط بحساب آخر. أُبلغت إدارة القسم بذلك، فتواصل معها إن كان رقمك.", "This number is linked to another account. Your department has been alerted; contact them if the number is yours."),
          too_many_attempts: L("محاولات كثيرة. حاول بعد ساعة.", "Too many attempts. Try again in an hour."),
          network: L("لا اتصال بالإنترنت. حاول مرة أخرى.", "No internet connection. Try again.")
        }[d.error] || L("تعذّر التحقق الآن. حاول بعد قليل.", "Could not check right now. Try again shortly."));
      });
    });
    show(f);
  }

  function topList(list) {
    var w = el("details", "gr-top"), s = el("summary"); s.appendChild(el("span", "", L("الأوائل في هذا الكورس", "Top students this semester"))); w.appendChild(s);
    var ol = el("ol");
    list.forEach(function (x) {
      var li = el("li", x.me ? "is-me" : "");
      li.appendChild(el("bdi", "gr-rank", String(x.rank))); var n = el("span", "gr-name"); n.appendChild(el("bdi", "", x.name || "—")); li.appendChild(n); li.appendChild(el("bdi", "gr-avg", String(x.average)));
      ol.appendChild(li);
    });
    w.appendChild(ol); return w;
  }

  function grades(d) {
    var out = [], who = el("p", "gr-who", L("الدرجات المسجلة باسم: ", "Grades recorded for: "));
    if (d.name) { who.appendChild(el("bdi", "", d.name)); out.push(who); }
    if (!d.terms.length) {
      out.push(el("div", "tt-empty", L("حسابك مربوط. ستظهر درجاتك هنا عند نشرها.", "Your account is linked. Your grades will appear here once published.")));
      return show.apply(null, out);
    }
    d.terms.forEach(function (g) {
      var card = el("article", "gr-card"), head = el("header"), h = el("h2"); h.appendChild(el("bdi", "", g.title));
      head.appendChild(h); head.appendChild(el("small", "", Gr.stageName(g.stage) + " · " + Gr.termName(g.term) + " · " + Gr.date(g.at))); card.appendChild(head);
      var table = el("table"), tr = el("tr"), thead = el("thead"), tb = el("tbody");
      [L("المادة", "Subject"), L("الدرجة", "Grade")].forEach(function (x) { var th = el("th", "", x); th.scope = "col"; tr.appendChild(th); });
      thead.appendChild(tr); table.appendChild(thead); table.appendChild(tb);
      g.rows.forEach(function (r) {
        var line = el("tr"), c = el("td"), v = el("td"); c.appendChild(el("bdi", "", r.course)); v.appendChild(el("bdi", "", r.grade));
        line.appendChild(c); line.appendChild(v); tb.appendChild(line);
      });
      card.appendChild(table);
      var foot = el("p", "gr-foot");
      if (g.complete) { foot.appendChild(document.createTextNode(L("معدلك: ", "Your average: "))); foot.appendChild(el("strong", "", String(g.average))); foot.appendChild(el("small", "", L("متوسط بسيط للمواد المنشورة، بلا أوزان الوحدات.", "A simple mean of the published subjects, not weighted by credits."))); }
      else foot.textContent = L("لا يُحسب معدلك لأن إحدى المواد بلا درجة رقمية.", "No average: one of the subjects has no numeric grade for you.");
      card.appendChild(foot);
      if (g.top && g.top.length) card.appendChild(topList(g.top));
      out.push(card);
    });
    show.apply(null, out);
  }

  function render(d) {
    if (d.state === "linked") return grades(d);
    if (d.state === "unlinked") return claimForm(d.place);
    if (d.state === "no_stage") return gate(L("اختر قسمك ومرحلتك أولاً", "Choose your department and stage first"), L("نعرض درجاتك من كشوف قسمك.", "Your grades come from your department's sheets."), { label: L("اختيار القسم", "Choose department"), href: "join.html" });
    if (d.state === "unverified") return gate(L("بانتظار تأكيد عضويتك", "Waiting for your membership to be confirmed"), L("لحماية الدرجات، يجب أن يؤكد ممثل مرحلتك أنك طالب فيها. تواصل معه ثم عد إلى هنا.", "To protect grades, your stage representative must confirm that you belong to it. Contact them, then come back."));
    return gate(L("طلبك قيد المراجعة", "Your request is being reviewed"), L("وجدنا رقمك، لكن اسم حسابك يختلف عن الاسم في الكشف. ستظهر درجاتك بعد موافقة إدارة القسم.", "We found your number, but your account name differs from the name on the sheet. Your grades will appear once your department approves."));
  }

  function load() {
    box.setAttribute("aria-busy", "true"); box.replaceChildren(el("div", "tt-skel gr-skel"));
    Gr.api("me").then(function (d) {
      if (d.status === 200) return render(d);
      if (d.status === 401) return gate(L("سجّل الدخول لرؤية درجاتك", "Sign in to see your grades"), L("الدرجات تظهر لصاحبها فقط.", "Grades are shown only to their owner."), { label: L("تسجيل الدخول", "Sign in"), href: "login.html?next=grades.html" });
      if (d.error === "not_enabled") return gate(L("الدرجات غير مفعّلة", "Grades are not enabled"), L("لم تُفعَّل هذه الميزة على المنصة بعد.", "This feature has not been turned on yet."));
      gate(L("تعذّر تحميل الدرجات", "Could not load your grades"), d.error === "network" ? L("لا اتصال بالإنترنت.", "No internet connection.") : L("حدث خطأ في الخادم.", "The server had a problem."), { label: L("إعادة المحاولة", "Try again"), run: load });
    });
  }
  load();
})();
