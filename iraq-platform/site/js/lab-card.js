/* js/lab-card.js — صورة بطاقة «مختبر التشريح» المتحركة (لطلاب الطب المؤكَّدين فقط، يحمّلها js/medical-home.js).
   نماذج المختبر الحقيقية (دماغ، جمجمة، قلب) تدور ثم تتبدّل. لا تُحمَّل إلا عند ظهور البطاقة وتتوقف خارج الشاشة،
   ومع تقليل الحركة أو توفير البيانات تبقى الصورة الثابتة. */
(function () {
  "use strict";
  var card = document.getElementById("speedAnatomyCard"), art = document.getElementById("labArt");
  if (!card || !art || !window.IntersectionObserver) return;
  var NAMES = ["brain", "skull", "heart"], W = 184, H = 144, COLS = 8, N = 48, TURN = 6000, FADE = 450, V = "?v=1";
  var mq = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null, net = navigator.connection;
  function still() { return (mq && mq.matches) || document.documentElement.classList.contains("reduced-motion") || (net && net.saveData); }
  var sheets = [], cv = null, cx = null, cur = 0, t = 0, last = 0, raf = 0, seen = false;

  function load(i) {
    if (i >= NAMES.length || sheets[i]) return;
    var im = sheets[i] = new Image(); im.decoding = "async";
    im.onload = function () {
      var go = function () { im.ready = true; start(); load(i + 1); };
      if (im.decode) im.decode().then(go, go); else go();
    };
    im.onerror = function () { im.bad = true; load(i + 1); };
    im.src = "assets/lab/" + NAMES[i] + ".webp" + V;
  }
  function cell(im, f, a) {
    f = ((f % N) + N) % N; cx.globalAlpha = a;
    cx.drawImage(im, f % COLS * W, Math.floor(f / COLS) * H, W, H, 0, 0, W, H);
  }
  function next() {
    for (var k = 1; k <= NAMES.length; k++) { var j = (cur + k) % NAMES.length; if (sheets[j] && sheets[j].ready) return j; }
    return cur;
  }
  function draw(now) {
    raf = 0;
    if (!seen || document.hidden) return;
    if (still()) { art.classList.remove("is-live"); return; }
    if (now - last >= 30) { // نحو 30 إطاراً في الثانية تكفي
      t += Math.min(now - last, 100); last = now;
      if (t >= TURN) { t -= TURN; cur = next(); }
      var im = sheets[cur], p = t / TURN * N, f = Math.floor(p), a = Math.min(1, t / FADE, (TURN - t) / FADE);
      if (next() === cur) a = 1; // نموذج واحد فقط محمَّل: دوران متصل بلا اختفاء
      cx.clearRect(0, 0, W, H); cell(im, f, a); cell(im, f + 1, a * (p - f)); // مزج الإطارين المتجاورين يجعل الدوران ناعماً
      art.classList.add("is-live");
    }
    raf = requestAnimationFrame(draw);
  }
  function start() {
    if (raf || !seen || document.hidden || still() || !sheets[cur]) return;
    if (!sheets[cur].ready) { var j = next(); if (j === cur) return; cur = j; }
    if (!cv) { cv = document.createElement("canvas"); cv.width = W; cv.height = H; cv.setAttribute("aria-hidden", "true"); cx = cv.getContext("2d"); art.appendChild(cv); }
    last = performance.now(); raf = requestAnimationFrame(draw);
  }
  new IntersectionObserver(function (es) {
    seen = es[es.length - 1].isIntersecting;
    if (seen && !still()) { load(0); start(); }
  }, { rootMargin: "60px" }).observe(card);
  document.addEventListener("visibilitychange", start);
})();
