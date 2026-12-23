/* «مساعد التشريح» — طبقة المنصة فوق مختبر التشريح (لا يلمس game/).
   يقرأ اسم البنية الظاهرة من اللوحة (#xName في الاستكشاف، #mName في الخريطة، #word في اللعب) ويسأل /api/assistant/ask بالوضع anatomy:
   window.__mxAsk() يفتح اللوحة، وزر «اشرح بالعربي» في الدرس يرسل نص الدرس الظاهر (أول 440 حرفاً). «اشرحها» شرح تشريحي قصير، و«اختبرني» يطرح سؤالاً واحداً كل مرة ويصحّح جواب الطالب (المحادثة تُرسل معه). يتطلب تسجيل الدخول. */
(function () {
  "use strict";
  var L = (function () { try { return JSON.parse(localStorage.getItem("ms.lang")) || "ar"; } catch (e) { return "ar"; } })();
  var D = {
    ar: { open: "اسأل المساعد", title: "مساعد التشريح", lesson: "اشرح بالعربي", lq: "اشرح لي بالعربية البسيطة هذا النص من درس التشريح، وأبقِ أسماء البنى بالإنجليزية: ", now: "البنية الظاهرة:", none: "اختر بنية في النموذج أولاً", explain: "اشرحها", quiz: "اختبرني عليها", ph: "اكتب سؤالك أو جوابك", send: "إرسال", close: "إغلاق", wait: "جارٍ التفكير…", login: "سجّل الدخول لتستخدم المساعد", err: "تعذّر الاتصال، حاول مرة أخرى.", left: "المتبقي اليوم:",
      qExplain: "اشرح لي هذه البنية: ", qQuiz: "اختبرني على هذه البنية: اطرح سؤالاً واحداً فقط ثم انتظر جوابي وصحّحه. البنية: " },
    en: { open: "Ask the assistant", title: "Anatomy assistant", lesson: "Explain", lq: "Explain this anatomy lesson text simply: ", now: "Showing:", none: "Pick a structure in the model first", explain: "Explain it", quiz: "Quiz me", ph: "Type a question or your answer", send: "Send", close: "Close", wait: "Thinking…", login: "Sign in to use the assistant", err: "Could not connect, try again.", left: "Left today:",
      qExplain: "Explain this structure: ", qQuiz: "Quiz me on this structure: ask one question only, wait for my answer, then correct it. Structure: " },
    fa: { open: "از دستیار بپرس", title: "دستیار آناتومی", lesson: "به فارسی توضیح بده", lq: "این متن درس آناتومی را به فارسی ساده توضیح بده و نام ساختارها را به انگلیسی نگه دار: ", now: "ساختار فعلی:", none: "ابتدا یک ساختار را در مدل انتخاب کنید", explain: "توضیح بده", quiz: "از من بپرس", ph: "سؤال یا پاسخ خود را بنویسید", send: "ارسال", close: "بستن", wait: "در حال فکر…", login: "برای استفاده از دستیار وارد شوید", err: "اتصال برقرار نشد، دوباره تلاش کنید.", left: "باقی‌مانده امروز:",
      qExplain: "این ساختار را توضیح بده: ", qQuiz: "از من درباره این ساختار سؤال بپرس: فقط یک سؤال، منتظر پاسخم بمان و آن را تصحیح کن. ساختار: " }
  }[L === "en" || L === "fa" ? L : "ar"];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function visibleText(id, max) {
    var n = document.getElementById(id);
    if (!n || !n.offsetParent) return "";
    return (n.textContent || "").replace(/\s+/g, " ").trim().slice(0, max || 120);
  }
  function structure() { var s = visibleText("xName") || visibleText("word"); return /[·_…]/.test(s) ? "" : s; } // الاسم الناقص في الجولة ليس بنية (ولا يُكشف جوابه)
  function region() { var n = document.getElementById("lvlPill"); return n ? (n.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80) : ""; }

  var panel = el("section", "mx-ai"); panel.hidden = true; panel.dir = L === "en" ? "ltr" : "rtl";
  panel.setAttribute("aria-label", D.title);
  var head = el("div", "mx-ai-head"); head.appendChild(el("strong", "", D.title));
  var x = el("button", "mx-ai-x", "✕"); x.type = "button"; x.setAttribute("aria-label", D.close); head.appendChild(x);
  var now = el("p", "mx-ai-now");
  var acts = el("div", "mx-ai-acts");
  var bE = el("button", "", D.explain), bQ = el("button", "", D.quiz); bE.type = bQ.type = "button";
  acts.appendChild(bE); acts.appendChild(bQ);
  var log = el("div", "mx-ai-log"); log.setAttribute("aria-live", "polite");
  var form = el("form", "mx-ai-form"), input = el("input"), send = el("button", "", D.send);
  input.placeholder = D.ph; input.maxLength = 500; input.setAttribute("aria-label", D.ph); send.type = "submit";
  form.appendChild(input); form.appendChild(send);
  var note = el("p", "mx-ai-note");
  [head, now, acts, log, form, note].forEach(function (n) { panel.appendChild(n); });
  document.body.appendChild(panel);

  var history = [], busy = false;
  function refresh() {
    var s = structure();
    now.textContent = s ? D.now + " " + s : D.none; now.hidden = !s && !!log.children.length; acts.hidden = !s;
    bE.disabled = bQ.disabled = !s;
  }
  function add(cls, text) { var m = el("div", "mx-ai-msg " + cls); m.textContent = text; log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
  function show(m, text) {
    m.textContent = "";
    String(text).split("\n").forEach(function (line) {
      line = line.replace(/\*\*/g, "").replace(/^#{1,6}\s+/, "").trim();
      if (line && !/^-{3,}$/.test(line)) m.appendChild(el("p", "", line));
    });
  }
  function ask(q, shown) {
    if (busy || !q) return;
    busy = true; send.disabled = true;
    add("me", shown || q);
    var wait = add("bot", D.wait);
    fetch("/api/assistant/ask", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "anatomy", question: q, structure: structure(), region: region(), lang: L, history: history })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (res.ok && res.j.answer) {
          show(wait, res.j.answer);
          history.push({ role: "user", content: q }, { role: "assistant", content: res.j.answer }); history = history.slice(-6);
        } else if (res.s === 401) {
          wait.textContent = ""; var a = el("a", "", D.login); a.href = "/login.html?next=" + encodeURIComponent("anatomy/"); wait.appendChild(a);
        } else { wait.className = "mx-ai-msg err"; wait.textContent = res.j.message || D.err; }
        if (res.j && res.j.quota) note.textContent = D.left + " " + res.j.quota.remaining + " / " + res.j.quota.limit;
      })
      .catch(function () { wait.className = "mx-ai-msg err"; wait.textContent = D.err; })
      .then(function () { busy = false; send.disabled = false; });
  }
  var from = null;
  function openPanel(focus) {
    if (panel.hidden) from = document.activeElement;
    var app = document.getElementById("app"), home = document.getElementById("mxHome");
    panel.classList.toggle("is-dark", home && !home.hidden ? home.classList.contains("is-dark") : !(app && app.classList.contains("mode-light")));
    panel.hidden = false; refresh(); if (focus) input.focus();
  }
  function closePanel() { panel.hidden = true; if (from && from.isConnected) from.focus(); }
  // اللعبة تلتقط لوحة المفاتيح كلها لكتابة الأسماء؛ ما يُكتب في اللوحة يبقى فيها
  ["keydown", "keyup", "keypress"].forEach(function (t) { panel.addEventListener(t, function (e) { e.stopPropagation(); if (t === "keydown" && e.key === "Escape") closePanel(); }); });
  window.__mxAsk = function () { if (panel.hidden) openPanel(!matchMedia("(pointer:coarse)").matches); else closePanel(); };
  x.addEventListener("click", closePanel);
  function lessonText() {
    var a = visibleText("lText", 300), b = visibleText("lExtra", 200); return (a + (b ? " — " + b : "")).slice(0, 440);
  }
  // بعد تحميل اللعبة: زر «اشرح بالعربي» بجانب أزرار الدرس، وزر ✦ في الشريط العلوي للتدريب
  window.__mxAssistInit = function () {
    var act = document.getElementById("lAct"); if (!act || document.querySelector(".mx-act")) return;
    var row = el("div", "mx-act"), ex = el("button", "mx-ex", "✦ " + D.lesson); ex.type = "button";
    act.parentNode.insertBefore(row, act); row.appendChild(act); row.appendChild(ex);
    ex.addEventListener("click", function () { var t = lessonText(); if (!t) return; ask(D.lq + t, D.lesson); openPanel(false); ex.blur(); });
    function top(parent, before) { if (!parent) return; var b = el("button", "mx-ask", "✦"); b.type = "button"; b.setAttribute("aria-label", D.title); b.addEventListener("click", function () { b.blur(); window.__mxAsk(); }); parent.insertBefore(b, before); }
    var gear = document.getElementById("phGear"); top(gear && gear.parentNode, gear);
    var tools = document.querySelector(".top .tools"); top(tools, tools && tools.firstChild);
  };
  bE.addEventListener("click", function () { var s = structure(); if (s) ask(D.qExplain + s, D.explain + ": " + s); });
  bQ.addEventListener("click", function () { var s = structure(); if (s) ask(D.qQuiz + s, D.quiz + ": " + s); });
  form.addEventListener("submit", function (e) { e.preventDefault(); var q = input.value.trim(); if (q) { input.value = ""; ask(q); } });
  setInterval(function () { if (!panel.hidden) refresh(); }, 1500);
})();
