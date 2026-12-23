// node --test tests/assistant_keyboard.test.mjs — صفحة المساعد عند فتح لوحة المفاتيح على iPhone (بلا متصفح).
// يحاكي ما يفعله iOS: لوحة المفاتيح تزيح الجزء الظاهر (visualViewport.offsetTop)، والتمرير الناعم حركة 0.3 ثانية يعيدها كل scrollTo جديد من أولها.
// الخلل الذي يحرسه: scrollTo داخل حدث التمرير مع scroll-behavior: smooth جعل الصفحة تزحف ثواني بعد فتح لوحة المفاتيح.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const src = read("site/js/assistant-page.js");
const ok = (c, m) => assert.ok(c, m);

function bez(x) { let lo = 0, hi = 1, m = 0; for (let i = 0; i < 40; i++) { m = (lo + hi) / 2; if (3 * (1 - m) ** 2 * m * .42 + 3 * (1 - m) * m * m * .58 + m ** 3 < x) lo = m; else hi = m; } return 3 * (1 - m) * m * m + m ** 3; }
function page({ smooth = true, scale = 1 } = {}) {
  let now = 0, anim = null, rafs = [], scrolls = 0, mounted = null; const css = {}, on = { win: {}, vv: {} };
  const add = b => (t, f) => (b[t] = b[t] || []).push(f), fire = (b, t) => (b[t] || []).forEach(f => f({}));
  const vv = { height: 894, offsetTop: 0, scale, addEventListener: add(on.vv) };
  const win = {
    visualViewport: vv, innerHeight: 894, addEventListener: add(on.win), navigator: {}, sessionStorage: { getItem: () => null, removeItem() {} }, URL, location: { href: 'https://x.test/assistant.html' },
    requestAnimationFrame: f => rafs.push(f), AIChat: { mount: (r, o) => { mounted = o; return {}; }, me: () => new Promise(() => {}) },
    scrollTo() { scrolls++; if (!vv.offsetTop) return; if (smooth) anim = { from: vv.offsetTop, at: now }; else { vv.offsetTop = 0; fire(on.vv, 'scroll'); } },
    document: { documentElement: { style: { setProperty: (k, v) => { css[k] = v; } } }, getElementById: () => ({ querySelector: () => null }) }
  };
  win.window = win; win.parent = win; win.document.createElement = () => ({}); win.document.head = { appendChild() {} }; vm.runInNewContext(src, win);
  // مكان الصفحة على الشاشة: المثبتة تُعوّض الإزاحة بـ--app-top، وغير المثبتة تُزاح كلها
  const off = () => vv.offsetTop - parseFloat(css['--app-top'] || 0);
  return {
    css, scrolls: () => scrolls, mounted: () => mounted, off,
    frame() { now += 1000 / 60; if (anim) { const p = Math.min(1, (now - anim.at) / 300); vv.offsetTop = anim.from * (1 - bez(p)); if (p === 1 || vv.offsetTop < .5) { vv.offsetTop = 0; anim = null; } fire(on.vv, 'scroll'); } const q = rafs; rafs = []; q.forEach(f => f(now)); },
    keyboard(h, top) { vv.height = h; vv.offsetTop = top; fire(on.vv, 'resize'); fire(on.vv, 'scroll'); }
  };
}
const settle = p => { for (let i = 1; i <= 60 * 20; i++) { p.frame(); if (Math.abs(p.off()) < 1) return i / 60; } return Infinity; };

test("the assistant page stays put when the iPhone keyboard opens", () => {
  let p = page(); p.keyboard(540, 330); const t = settle(p);
  ok(t <= .05, `الصفحة تستقر فور فتح لوحة المفاتيح: ${t.toFixed(2)} ثانية`);
  ok(p.scrolls() === 0, `لا تمرير برمجي أثناء فتح لوحة المفاتيح: ${p.scrolls()}`);
  ok(p.css['--app-h'] === '540px', `ارتفاع الصفحة = الجزء الظاهر: ${p.css['--app-h']}`);
  p.keyboard(894, 0); p.frame(); ok(p.css['--app-h'] === '894px' && p.css['--app-top'] === '0px', 'تعود كما كانت بعد إغلاق لوحة المفاتيح');
  p.keyboard(870, 24); p.frame(); ok(p.off() === 0, 'إزاحة متبقية بعد الإغلاق (iOS 26) تُعوَّض');
  p = page({ scale: 2 }); p.keyboard(300, 100); p.frame(); ok(!p.css['--app-h'], 'التكبير بالأصابع لا يغيّر القياس');
  ok(page().mounted().pinned === true, 'الصفحة تمرّر pinned للمساعد');
  const style = read('site/css/ai-modal.css'), chat = read('site/js/ai-chat.js');
  ok(/body\.ai-page \{[^}]*position: fixed[^}]*top: var\(--app-top/.test(style), 'الصفحة مثبتة على الجزء الظاهر');
  ok(/html:has\(> body\.ai-page\) \{[^}]*scroll-behavior: auto/.test(style), 'لا تمرير ناعم لصفحة المساعد');
  ok(/if \(opts\.pinned\) input\.focus\(\{ preventScroll: true \}\)/.test(chat), 'التركيز على مربع السؤال بلا إزاحة');
});
