/* js/medical-home.js — هوية كليات الطب في الرئيسية: البانر الطبي المتحرك وبطاقة «مختبر التشريح».
   يعمل فقط بعد أن يوافق الخادم على الحساب (MS.med من js/nav.js ← /api/anatomy/access)؛ وغيرهم لا يرى شيئاً منها
   ولا يُحمَّل لهم أي ملف طبي: الأنماط والصور والسكربتات تُطلب من هنا بعد الموافقة وحدها، والبانر المحايد يبقى مكانه. */
(function () {
  "use strict";
  if (!window.MS || !MS.med) return;
  var BANNER = `<div class="mm-hero">
<div class="mm-ambient" aria-hidden="true"></div>
<div class="mm-brand" aria-hidden="true"><img class="mm-logo" src="assets/brand.svg" width="256" height="256" alt=""><span>دفعتنا</span></div>
<div class="mm-copy">
<p class="mm-eyebrow"><span aria-hidden="true"></span><span class="mm-eyebrow-text" id="mmGreet">مساحتك لدراسة الطب</span></p>
<h1 id="mmTitle"><span class="mm-l1">معرفة أعمق.</span> <span class="mm-l2">دراسة أذكى.</span></h1>
<p class="mm-sub" id="mmSub">من تفاصيل التشريح إلى التفكير السريري.</p>
<a class="mm-cta" href="#semesters">استكشف المواد <span class="mm-arrow" aria-hidden="true"></span></a>
</div>
<div class="mm-visual" role="img" aria-label="نموذج فني للدماغ تحيط به بطاقات التشريح ووظائف الأعضاء والملاحظات والتفكير السريري">
<div class="mm-scroll">
<div class="mm-world" aria-hidden="true" data-i18n-skip>
<div class="mm-floor"></div>
<div class="mm-orbit"></div>
<div class="mm-plane mm-plane-back"><div class="mm-plane-bar"></div></div>
<div class="mm-plane mm-plane-front"></div>
<div class="mm-brain"><img class="mm-brain-image" src="assets/brain-pearl.webp" width="640" height="640" alt="" draggable="false"><div class="mm-brain-light"><i></i></div></div>
<a class="mm-tag mm-link" href="#semesters" tabindex="-1" title="المواد الدراسية"><span class="mm-tag-dot"></span><div><strong class="mm-tag-title">NEUROANATOMY</strong><span class="mm-tag-sub">The art of understanding.</span></div></a>
<div class="mm-stage"><span class="is-on"><b>01</b> ANATOMY ATLAS</span><span><b>02</b> STRUCTURE &amp; FUNCTION</span><span><b>03</b> CLINICAL REASONING</span><span><b>04</b> CONNECTED LEARNING</span></div>
<div class="mm-motto">EXPLORE · CONNECT · REMEMBER</div>
<a class="mm-card mm-physio mm-link" href="#semesters" tabindex="-1" title="المواد الدراسية">
<div class="mm-card-label"><svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg><span>PHYSIOLOGY</span></div>
<svg class="mm-wave" viewBox="0 0 180 48"><path class="mm-wave-base" d="M0 30H25Q30 30 34 25Q38 21 42 30H57L63 35L69 6L75 42L81 30H98Q105 11 114 30H143Q150 30 155 25Q160 21 165 30H180"/><path class="mm-wave-lit" pathLength="380" d="M0 30H25Q30 30 34 25Q38 21 42 30H57L63 35L69 6L75 42L81 30H98Q105 11 114 30H143Q150 30 155 25Q160 21 165 30H180"/></svg>
</a>
<a class="mm-card mm-note mm-link" href="#latest" tabindex="-1" title="أحدث المحاضرات">
<div class="mm-card-label"><svg viewBox="0 0 24 24"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4M2 10h4M2 14h4M2 18h4"/><path d="M21.4 5.6a2 2 0 1 0-2.8-2.8L13 8.4 12 12l3.6-1z"/></svg><span>LECTURE NOTES</span></div>
<h3>Structure.<br>Function.<br><em>Connection.</em></h3>
<div class="mm-line mm-line-long"></div><div class="mm-line mm-line-medium"></div><div class="mm-line mm-line-short"></div>
<span class="mm-note-foot">NEUROSCIENCE</span>
</a>
<a class="mm-card mm-clinical mm-link" href="qbank.html" tabindex="-1" title="بنك الأسئلة">
<div class="mm-card-label"><svg viewBox="0 0 24 24"><path d="M11 2v2M5 2v2M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/></svg><span>CLINICAL LEARNING</span></div>
<div class="mm-clinical-title">Connect the<br><em>clinical picture.</em></div>
<div class="mm-row"><span>01</span>History &amp; examination</div>
<div class="mm-row"><span>02</span>Clinical reasoning</div>
<div class="mm-row mm-row-last"><span>03</span>Review &amp; recall <b>✓</b></div>
<div class="mm-card-foot"><span class="mm-clinical-foot">NEUROLOGY</span><span class="mm-dot">●</span></div>
</a>
<a class="mm-card mm-resume mm-link" href="#semesters" tabindex="-1" title="تابع المادة" hidden>
<div class="mm-card-label"><svg viewBox="0 0 24 24"><path d="M5 12h12M13 6l6 6-6 6"/></svg><span>CONTINUE</span></div>
<strong class="mm-resume-name"></strong>
</a>
<a class="mm-card mm-ann mm-link" href="#announcements" tabindex="-1" title="التبليغات" hidden>
<div class="mm-card-label"><svg viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></svg><span>NEW ANNOUNCEMENT</span></div>
<p class="mm-ann-title" dir="auto"></p>
</a>
<div class="mm-link-line"></div>
</div>
</div>
</div>
<button class="mm-toggle" type="button" aria-pressed="false" aria-label="إيقاف الحركة" title="إيقاف الحركة"><svg class="mm-i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg><svg class="mm-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>
<div class="mm-bottom-line" aria-hidden="true"></div>
</div>`;
  function css(href) {
    return new Promise(function (ok, bad) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.onload = ok; l.onerror = bad;
      document.head.appendChild(l);
    });
  }
  MS.med().then(function (ok) {
    var hero = document.getElementById("home"), lab = document.getElementById("labHome");
    if (!ok || !hero) return;
    return css("css/medical-banner.css?v=1").then(function () {
      var wrap = document.createElement("div"), box = document.createElement("div");
      wrap.className = "container";
      box.className = "mm-banner";
      box.innerHTML = BANNER;
      var name = window.IQ_DEPT && IQ_DEPT.name;
      if (name) { var sub = box.querySelector("#mmSub"); sub.textContent = name; sub.setAttribute("data-i18n-skip", ""); sub.dir = "auto"; }
      [].forEach.call(box.querySelectorAll('a[href="#latest"]'), function (a) { a.title = "أحدث المحاضرات"; });
      hero.classList.add("is-med"); hero.removeAttribute("aria-label");
      wrap.appendChild(box); hero.appendChild(wrap);
      if (lab) {
        lab.innerHTML = '<div class="container"><a class="lab-card card" id="speedAnatomyCard" href="anatomy/"><span class="lab-art" id="labArt"><img src="assets/lab/still.webp?v=1" alt="" width="184" height="144" loading="lazy" decoding="async"></span><span class="lab-txt"><strong>مختبر التشريح</strong><small>تدرّب بنماذج ثلاثية الأبعاد</small></span><span class="lab-go" aria-hidden="true"></span></a></div>';
        lab.hidden = false;
      }
      return Promise.all([MS.lazy("js/medical-banner.js?v=nf1"), MS.lazy("js/lab-card.js?v=1")]).then(function () {
        if (window.IQ_NOTICES) document.dispatchEvent(new CustomEvent("ms:announcements", { detail: window.IQ_NOTICES }));
      });
    });
  }).catch(function () { /* البانر المحايد يبقى */ });
})();
