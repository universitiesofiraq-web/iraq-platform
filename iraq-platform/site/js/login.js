/* js/login.js — صفحة الدخول: Google أو زائر، ونافذة التواصل. يحتاج js/auth.js (MSAuth) وjs/login-i18n.js. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var T = (window.LoginI18N && LoginI18N.t) || function (x) { return x; };
  var LANG = (window.LoginI18N && LoginI18N.lang) || "ar";
  var notice = $("notice");
  function say(text) { notice.textContent = text ? T(text) : ""; }

  // آخر قسم فتحه الطالب: يتابع إليه بدل صفحة الجامعات
  function savedHome() {
    try { var s = JSON.parse(localStorage.getItem("iq.dept") || "null"); if (s && Number(s.id) > 0) return "platform.html?dept=" + Number(s.id); } catch (e) { /* لا شيء */ }
    return "index.html";
  }
  // الوجهة بعد الدخول: مسار نسبي داخل الموقع فقط
  function requestedNext() {
    var n = new URLSearchParams(location.search).get("next") || "";
    return /^[A-Za-z0-9._\-\/?=&%#]+$/.test(n) && n.indexOf("//") === -1 && n.indexOf(":") === -1 ? n.replace(/^\//, "") : "";
  }

  function goNext() {
    var next = requestedNext();
    if (next) { location.href = next; return; }
    MSAuth.api("GET", "catalog/me").then(function (r) {
      if (r.status !== 200) { location.href = "index.html"; return; }
      var profile = r.data && r.data.profile;
      var department = Number(profile && profile.department_id);
      var stage = Number(profile && profile.stage);
      // مرحلته المسجّلة تُمرَّر حتى لا يُسأل عنها من جديد على جهاز جديد
      location.href = profile && profile.university_state === "active" && department > 0
        ? "platform.html?dept=" + department + (stage > 0 ? "&stage=" + stage : "") : "join.html";
    }).catch(function () { location.href = "index.html"; });
  }

  if (new URLSearchParams(location.search).get("next")) say("سجّل الدخول للمتابعة إلى الصفحة التي طلبتها.");

  /* ---------- نافذة التواصل ---------- */
  var dlg = $("contact");
  function openContact() { if (dlg && !dlg.open && dlg.showModal) dlg.showModal(); }
  if (dlg) {
    $("contactBtn").addEventListener("click", openContact);
    $("contactClose").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    if (location.hash === "#contact") openContact();
  }

  /* ---------- الزائر ---------- */
  $("actions").querySelector('[data-auth="guest"]').addEventListener("click", function () {
    var next = requestedNext();
    var page = next ? new URL(next, location.href).pathname.split("/").pop() : "";
    location.href = next && !/^(login|join)(\.html)?$/i.test(page) ? next : savedHome();
  });

  /* ---------- حالة: مسجّل الدخول ---------- */
  function row(label, glyphHtml) {
    var b = document.createElement("button");
    b.type = "button";
    var g = document.createElement("span"); g.className = "glyph"; g.innerHTML = glyphHtml;
    var t = document.createElement("span"); t.textContent = T(label);
    var c = document.createElement("span"); c.textContent = "‹";
    b.appendChild(g); b.appendChild(t); b.appendChild(c);
    return b;
  }
  var ICON = {
    go: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/></svg>',
    adm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.2 7.6 8 9 4.8-1.4 8-4.5 8-9V6l-8-3Z"/></svg>'
  };
  function showUser(u) {
    var box = $("actions");
    box.textContent = "";
    var who = document.createElement("p");
    who.className = "subtitle";
    who.appendChild(document.createTextNode(T("أنت مسجّل الدخول باسم") + " "));
    var strong = document.createElement("strong"); strong.textContent = u.name; who.appendChild(strong);
    box.appendChild(who);
    var go = row("المتابعة إلى الموقع", ICON.go);
    go.addEventListener("click", function () { goNext(); });
    box.appendChild(go);
    if (u.role === "admin" || u.role === "rep" || u.role === "uploader") {
      var up = row("رفع الملفات", ICON.go);
      up.addEventListener("click", function () { location.href = "contribute.html"; });
      box.appendChild(up);
    }
    if (u.role === "admin" || u.role === "rep") {
      var an = row("التبليغات", ICON.go);
      an.addEventListener("click", function () { location.href = "announce.html"; });
      box.appendChild(an);
    }
    if (u.role === "admin") {
      var adm = row("إدارة الحسابات", ICON.adm);
      adm.addEventListener("click", function () { location.href = "admin.html"; });
      box.appendChild(adm);
    }
    var out = row("خروج", ICON.out);
    out.addEventListener("click", function () {
      out.disabled = true;
      MSAuth.logout().then(function () { location.href = "login.html"; }, function () {
        out.disabled = false;
        say("تعذّر تسجيل الخروج. تحقق من الاتصال وحاول مرة أخرى.");
      });
    });
    var pf = row("الملف الشخصي", ICON.go);
    pf.addEventListener("click", function () { location.href = "profile.html"; });
    box.appendChild(pf);
    box.appendChild(out);
    var del = row("حذف حسابي وبياناتي", ICON.out);
    del.addEventListener("click", function () {
      if (u.method === "password") { location.href = "profile.html#delete"; return; } // يلزمها كلمة المرور
      if (!confirm(T("سيُحذف حسابك وكل بياناتك (المفضلة، التقدم، ملاحظات PDF، ملفاتك الخاصة، محادثات المرشد) نهائياً ولا يمكن التراجع. متابعة؟"))) return;
      MSAuth.deleteAccount().then(function () { location.href = "login.html"; }, function (error) {
        say(error.message === "last_owner" ? "لا يمكن حذف حساب المالك الوحيد للمنصة." : "تعذّر حذف الحساب. حاول مرة أخرى.");
      });
    });
    box.appendChild(del);
  }

  /* ---------- Google ---------- */
  var ERR = { disabled: "هذا الحساب موقوف. تواصل معنا.", google_unavailable: "تعذّر الاتصال بـ Google. يمكنك المتابعة كزائر.", network: "لا يوجد اتصال بالإنترنت. حاول مرة أخرى." };

  function entered(u) {
    MSAuth.afterLogin(u);
    try { sessionStorage.removeItem("ms.sync.reloaded"); } catch (e) { /* لا شيء */ }
    if (u.must_change) { location.href = "profile.html#security"; return; } // دخل بكلمة مؤقتة من المشرف: يختار كلمته أولاً
    goNext();
  }

  function onCredential(resp) {
    say("جارٍ تسجيل الدخول…");
    MSAuth.api("POST", "auth/google", { credential: resp.credential }).then(function (r) {
      if (r.status === 200 && r.data.ok) {
        entered(r.data.user);
        return;
      }
      say(ERR[r.data && r.data.error] || "تعذّر تسجيل الدخول. حاول مرة أخرى.");
    });
  }

  function loadGsi(cb, fail) {
    var done = false;
    function ok() { if (!done) { done = true; cb(); } }
    function bad() { if (!done) { done = true; fail(); } }
    var s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = ok; s.onerror = bad;
    document.head.appendChild(s);
    setTimeout(function () { if (!(window.google && google.accounts && google.accounts.id)) bad(); }, 8000);
  }

  function setupGoogle(clientId) {
    var btn = $("googleBtn");
    loadGsi(function () {
      if (!(window.google && google.accounts && google.accounts.id)) { say("تعذّر الاتصال بـ Google. يمكنك المتابعة كزائر."); return; }
      google.accounts.id.initialize({ client_id: clientId, callback: onCredential, ux_mode: "popup", auto_select: false });
      var slot = $("gSlot");
      slot.hidden = false;
      google.accounts.id.renderButton(slot, {
        theme: "outline", size: "large", text: "continue_with", shape: "rectangular", logo_alignment: "left",
        width: Math.min(400, Math.max(200, Math.round($("actions").getBoundingClientRect().width))), locale: LANG
      });
      btn.hidden = true;
    }, function () { say("تعذّر الاتصال بـ Google. يمكنك المتابعة كزائر."); });
  }

  /* ---------- اسم المستخدم وكلمة المرور ---------- */
  var PWERR = {
    bad_login: "اكتب اسم مستخدم من 3 إلى 30 حرفاً إنجليزياً أو رقماً يبدأ بحرف، أو بريداً صحيحاً.",
    weak_password: "كلمة المرور قصيرة (8 أحرف على الأقل).",
    common_password: "كلمة المرور سهلة التخمين. اختر غيرها.",
    bad_name: "اكتب اسمك.",
    login_taken: "لا يمكن استعمال هذا الاسم أو البريد. اختر غيره، أو ادخل بحساب Google إن كان حسابك عبره.",
    bad_credentials: "اسم المستخدم أو كلمة المرور غير صحيحة.",
    too_many: "محاولات كثيرة. حاول بعد ربع ساعة.",
    disabled: ERR.disabled, network: ERR.network
  };
  var form = $("pwForm"), fresh = false, err = $("pwErr");
  function pwSay(text, field) {
    err.textContent = text ? T(text) : ""; err.hidden = !text;
    ["pwName", "pwLogin", "pwPass"].forEach(function (id) { $(id).removeAttribute("aria-invalid"); });
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  }
  function mode(reg) {
    fresh = reg;
    $("pwIn").setAttribute("aria-pressed", String(!reg)); $("pwUp").setAttribute("aria-pressed", String(reg));
    $("pwNameBox").hidden = !reg; $("pwHint").hidden = !reg; $("pwForgot").hidden = reg;
    $("pwPass").autocomplete = reg ? "new-password" : "current-password";
    if (reg) $("pwPass").setAttribute("aria-describedby", "pwHint"); else $("pwPass").removeAttribute("aria-describedby");
    $("pwGo").textContent = T(reg ? "إنشاء حساب" : "دخول");
    pwSay("");
  }
  if (form) {
  $("pwIn").addEventListener("click", function () { mode(false); });
  $("pwUp").addEventListener("click", function () { mode(true); });
  $("pwHelp").addEventListener("click", openContact);
  $("pwToggle").addEventListener("click", function () {
    form.hidden = !form.hidden; this.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) $("pwLogin").focus();
  });
  $("pwShow").addEventListener("click", function () {
    var show = $("pwPass").type === "password";
    $("pwPass").type = show ? "text" : "password";
    this.textContent = T(show ? "إخفاء" : "إظهار"); this.setAttribute("aria-pressed", String(show));
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault(); pwSay("");
    var name = $("pwName").value.trim(), login = $("pwLogin").value.trim(), pass = $("pwPass").value;
    if (fresh && name.length < 2) return pwSay(PWERR.bad_name, $("pwName"));
    if (!login) return pwSay("اكتب اسم المستخدم أو البريد.", $("pwLogin"));
    if (!pass) return pwSay("اكتب كلمة المرور.", $("pwPass"));
    if (fresh && pass.length < 8) return pwSay(PWERR.weak_password, $("pwPass"));
    var go = $("pwGo"); go.disabled = true; go.setAttribute("aria-busy", "true");
    MSAuth.api("POST", fresh ? "auth/register" : "auth/login", fresh ? { login: login, password: pass, name: name } : { login: login, password: pass }).then(function (r) {
      if (r.status === 200 && r.data.ok) { entered(r.data.user); return; }
      go.disabled = false; go.removeAttribute("aria-busy");
      var code = r.data && r.data.error;
      pwSay(PWERR[code] || "تعذّر تسجيل الدخول. حاول مرة أخرى.", code === "bad_name" ? $("pwName") : code === "bad_login" || code === "login_taken" ? $("pwLogin") : /password|credentials/.test(code || "") ? $("pwPass") : null);
    });
  });

  }

  $("googleBtn").addEventListener("click", function () { say("تسجيل الدخول بحساب Google غير مفعّل بعد."); });

  MSAuth.me().then(function (u) {
    if (u) { showUser(u); return; }
    MSAuth.api("GET", "auth/config").then(function (r) {
      if (r.status === 200 && r.data.password === false && form) { $("pwToggle").hidden = true; form.hidden = true; }
      if (r.status === 200 && r.data.ready && r.data.googleClientId) setupGoogle(r.data.googleClientId);
    });
  });
})();
