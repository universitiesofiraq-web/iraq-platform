"""لمس القارئ (pdf-notes.html) — python3 -I tests/browser/reader_touch.py
التمرير الأصلي حين يكون الإصبع للتنقل فقط، القلم يكتب ولا يمرّر، راحة اليد، إصبعان، التكبير، و«جلسة سابقة»؛
ثم ملفات المحاضرة الواحدة وزر الرجوع إلى المادة نفسها. اللمس حقيقي عبر CDP، والقلم أحداث مصطنعة (لا iPad هنا)."""
import json, os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..", "site")
sys.path.insert(0, HERE)
from ui_mock import route_for
from reader_owner import is_reader_page, fulfill_stamped
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8812), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:8812/"; ID = "%08d-0000-4000-8000-000000000000"
def make_pdf(n):
    """ملف نصي بعدد صفحات n (بلا مكتبات): سطور إنجليزية ليعمل تحديد النص"""
    objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Count %d/Kids[%s]>>" % (n, " ".join("%d 0 R" % (4 + 2 * i) for i in range(n))), "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"]
    for i in range(n):
        s = "BT /F1 16 Tf 60 780 Td 24 TL " + " ".join("(Page %d line %d some readable lecture words here) Tj T*" % (i + 1, k + 1) for k in range(28)) + " ET"
        objs += ["<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents %d 0 R>>" % (5 + 2 * i), "<</Length %d>>stream\n%s\nendstream" % (len(s), s)]
    out, at = "%PDF-1.4\n", []
    for i, o in enumerate(objs): at.append(len(out)); out += "%d 0 obj%s endobj\n" % (i + 1, o)
    x = len(out); out += "xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + "".join("%010d 00000 n \n" % a for a in at) + "trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(objs) + 1, x)
    return out.encode()
PDF = make_pdf(14)
UPS = [{"id": ID % 1, "courseId": "s5", "number": 3, "title": "Bridges", "label": "Slides", "kind": "file", "size": 9000}, {"id": ID % 2, "courseId": "s5", "number": 3, "title": "Bridges", "label": "Notes", "kind": "file", "size": 9000}, {"id": ID % 3, "courseId": "s99", "number": 3, "title": "Other department", "label": "Slides", "kind": "file", "size": 9000}]
res = []
def chk(ok, msg): res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + msg)
def context(b, **kw):
    c = b.new_context(service_workers="block", locale="ar", **kw); c.set_default_timeout(20000); base = route_for("student")
    def handler(r):
        u = r.request.url
        if is_reader_page(u): return fulfill_stamped(r, "7")
        if "/api/file/" in u: return r.fulfill(status=200, content_type="application/pdf", body=PDF)
        if "uploads.js" in u: return r.fulfill(status=200, content_type="application/javascript", body="window.UPLOADS=" + json.dumps(UPS))
        base(r, [])
    c.route("**/*", handler); return c
OUT = sys.argv[1] if len(sys.argv) > 1 else None
SWIPE = """async ({dy, ms, fingers, spread, lag, hold}) => {
  const hist = []; let run = true; const log = () => { hist.push([performance.now(), scrollY]); if (run) requestAnimationFrame(log); }; log();
  const ui = () => { const t = performance.now() - lag; let v = hist[0][1]; for (const h of hist) if (h[0] <= t) v = h[1]; return v; };
  const X = innerWidth / 2, Y0 = dy < 0 ? 560 : 260, ids = fingers === 2 ? [31, 32] : [31], tg = {};
  const fire = (type, k, y) => { const s = spread ? (y - Y0) / dy * spread : 0, off = ids.length === 2 ? (k ? 60 + s : -60 - s) : 0;
    const x = X + off, cy = y + ui() - scrollY; const t = tg[k] || (tg[k] = document.elementFromPoint(X + off, y).closest('canvas.ink') || document.querySelector('canvas.ink'));
    t.dispatchEvent(new PointerEvent(type, {pointerId: ids[k], pointerType: 'touch', clientX: x, clientY: cy, width: 30, height: 30, bubbles: true, cancelable: true, isPrimary: !k, buttons: type === 'pointerup' ? 0 : 1})); };
  const mark = [...document.querySelectorAll('section.page')].find(e => e.getBoundingClientRect().bottom > 200), top = () => mark.getBoundingClientRect().top, t0 = top(), seen = [];
  ids.forEach((_, k) => fire('pointerdown', k, Y0));
  const start = performance.now(); let y = Y0;
  for (;;) { await new Promise(requestAnimationFrame); const f = Math.min(1, (performance.now() - start) / ms); y = Y0 + dy * f; ids.forEach((_, k) => fire('pointermove', k, y)); seen.push(top() - t0); if (f === 1) break; }
  if (hold) { const e = performance.now(); while (performance.now() - e < hold) await new Promise(requestAnimationFrame); }
  const before = top() - t0; ids.forEach((_, k) => fire('pointerup', k, y)); const after = top() - t0;
  await new Promise(r => setTimeout(r, 1700)); run = false;
  let back = 0, big = 0; for (let i = 1; i < seen.length; i++) { const d = (seen[i] - seen[i - 1]) * Math.sign(dy); back = Math.min(back, d); big = Math.max(big, Math.abs(d)); }
  return {before, after, end: top() - t0, back, big, left: [...document.querySelectorAll('section')].filter(s => s.style.transform).length, y: scrollY, zoom: MedixaStudio.reader.zoom};
}"""
# لمس حقيقي (CDP): المتصفح نفسه يمرّر الصفحة حين يكون الإصبع للتنقل فقط
def touch(cdp, pg, pts, ms=250, steps=16, hold=0, ptype=None):
    P = lambda f: [dict(x=a[0] + (b[0] - a[0]) * f, y=a[1] + (b[1] - a[1]) * f, id=i, radiusX=12, radiusY=12) for i, (a, b) in enumerate(pts)]
    cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=P(0)))
    if hold: pg.wait_for_timeout(hold)
    for k in range(1, steps + 1): cdp.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=P(k / steps))); pg.wait_for_timeout(ms / steps)
    cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
with sync_playwright() as p:
        b = p.chromium.launch(); ctx = context(b, viewport={"width": 440, "height": 860}, has_touch=True, is_mobile=True)
        ctx.add_init_script("var K='iq.reader.v2:7:medixa.studio.input.v1'; window.localStorage.getItem(K) || window.localStorage.setItem(K, JSON.stringify({fingerMode:'nav'}))")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        def open_(): pg.goto(BASE + "pdf-notes.html?file=api/file/" + ID % 4); pg.wait_for_function("document.querySelectorAll('section.page').length>=10"); pg.wait_for_timeout(2200)
        sw = lambda **k: pg.evaluate(SWIPE, dict(dict(dy=-200, ms=260, fingers=2, spread=0, lag=45, hold=0), **k))
        open_(); cdp = ctx.new_cdp_session(pg); Y = lambda: pg.evaluate('scrollY'); NAT = "document.documentElement.classList.contains('st-native')"
        if True:
            chk(pg.evaluate(NAT), 'the browser scrolls when the finger only navigates')
            pg.evaluate('scrollTo(0, 900)'); pg.wait_for_timeout(300)
            pg.evaluate("() => { window.__ev = []; for (const t of ['pointercancel']) document.addEventListener(t, e => __ev.push(t), true); const o = window.scrollBy; window.__by = 0; window.scrollBy = function () { __by++; return o.apply(this, arguments); }; }")
            touch(cdp, pg, [((220, 600), (220, 300))]); pg.wait_for_timeout(900); y = Y()
            chk(y > 1130 and pg.evaluate('__ev.length') == 1 and pg.evaluate('__by') == 0, f"a real swipe is the browser's own scroll, no script scrolls: {y}, {pg.evaluate('[__ev, __by]')}")
            touch(cdp, pg, [((220, 300), (220, 500))]); pg.wait_for_timeout(900); chk(Y() < y - 120, f'and back: {Y()}')
            pg.evaluate("MedixaStudio.setTool('hand')"); y = Y(); touch(cdp, pg, [((220, 600), (220, 400))]); pg.wait_for_timeout(800); chk(Y() > y + 120, 'hand tool too'); pg.evaluate("MedixaStudio.setTool('pen')")
            for _ in range(5): touch(cdp, pg, [((220, 700), (220, 250))], ms=90, steps=6); pg.wait_for_timeout(120)
            pg.wait_for_timeout(250); blank = pg.evaluate("MedixaStudio.reader.pages.filter(p => { const r = p.el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && p.pdf.width < 2; }).length"); chk(blank == 0, f'no white pages after five fast swipes: {blank}')
            pg.wait_for_timeout(1200); y = Y(); pg.evaluate('__by = 0'); pg.set_viewport_size({'width': 440, 'height': 780}); pg.wait_for_timeout(500); chk(pg.evaluate('__by') == 0 and abs(Y() - y) < 1, "Safari's bar coming and going does not move the page"); pg.set_viewport_size({'width': 440, 'height': 860}); pg.wait_for_timeout(300)
            touch(cdp, pg, [((180, 400), (120, 400)), ((260, 400), (330, 400))], steps=20, ms=350); pg.wait_for_timeout(700); z = pg.evaluate('MedixaStudio.reader.zoom'); chk(z > 1.5 and pg.evaluate(NAT), f'real two fingers zoom; the browser still scrolls the wider page: {z}')
            SL = lambda: pg.evaluate("document.getElementById('pages').scrollLeft")
            pg.evaluate('__by = 0'); y = Y(); touch(cdp, pg, [((220, 600), (220, 350))]); pg.wait_for_timeout(900); chk(Y() > y + 150 and pg.evaluate('__by') == 0, f"zoomed: up and down is the browser's own scroll: {y} {Y()}")
            x0 = SL(); d = -250 if x0 < 100 else 250; touch(cdp, pg, [((220 - d // 2, 500), (220 + d // 2, 500))]); pg.wait_for_timeout(900); chk(abs(SL() - x0) > 60, f'zoomed: sideways too: {x0} {SL()}')
            pg.evaluate('MedixaStudio.reader.fit()'); pg.wait_for_timeout(500); chk(pg.evaluate(NAT), 'back to fit: native again')
            pt = pg.evaluate("() => { for (const s of document.querySelectorAll('.st-text span')) { const r = s.getBoundingClientRect(); if (r.top > 150 && r.bottom < 600 && r.width > 40 && s.textContent.trim().length > 6) return [r.left + 15, r.top + r.height / 2]; } return null; }")
            if pt:
                y = Y(); touch(cdp, pg, [(tuple(pt), (pt[0] + 60, pt[1] + 40))], hold=650); pg.wait_for_timeout(400); chk(Y() == y and pg.evaluate("!!document.querySelector('.st-tsel')"), f'holding a word selects it and dragging extends, without scrolling: {Y()} {y}'); touch(cdp, pg, [((30, 700), (30, 700))]); pg.wait_for_timeout(200)
            chk(pg.evaluate("MedixaStudio.getItems().length") == 0, 'no ink from native navigation')
            r = pg.evaluate("""() => { const c = [...document.querySelectorAll('canvas.ink')].find(q => { const r = q.getBoundingClientRect(); return r.top < 300 && r.bottom > 350; });
              const pe = (t, id, type, x) => c.dispatchEvent(new PointerEvent(t, {pointerId: id, pointerType: type, clientX: x, clientY: 320, width: 24, height: 24, pressure: .5, bubbles: true, cancelable: true, isPrimary: true, buttons: t === 'pointerup' ? 0 : 1}));
              const te = (t, id, x) => { const k = new Touch({identifier: id, target: c, clientX: x, clientY: 320}), e = new TouchEvent(t, {touches: [k], targetTouches: [k], changedTouches: [k], bubbles: true, cancelable: true}); c.dispatchEvent(e); return e.defaultPrevented; };
              const n = MedixaStudio.getItems().length; pe('pointerdown', 71, 'touch', 150); const finger = te('touchstart', 1, 150);
              pe('pointerdown', 72, 'pen', 160); const pen = te('touchstart', 2, 160), palm = te('touchmove', 1, 152); for (let x = 165; x < 260; x += 8) pe('pointermove', 72, 'pen', x); const move = te('touchmove', 2, 250);
              pe('pointerup', 72, 'pen', 260); pe('pointerup', 71, 'touch', 152); const o = {finger, pen, palm, move, items: MedixaStudio.getItems().length - n}; MedixaStudio.undo(); return o; }""")
            chk(r == {'finger': False, 'pen': True, 'palm': True, 'move': True, 'items': 1}, f'the Pencil writes and neither it nor the resting palm scrolls: {r}'); pg.wait_for_timeout(700)
            pg.evaluate("MedixaStudio.setFingerMode('draw')"); chk(not pg.evaluate(NAT), 'finger writing: the engine keeps the finger')
            y = Y(); touch(cdp, pg, [((150, 400), (260, 470))]); pg.wait_for_timeout(400); chk(Y() == y and pg.evaluate("MedixaStudio.getItems().length") == 1, 'one finger writes and does not scroll'); pg.evaluate("MedixaStudio.undo(); MedixaStudio.setFingerMode('nav')")
            pg.evaluate("MedixaStudio.reader.setZoom(1.06)"); pg.wait_for_timeout(500); chk(pg.evaluate(NAT), 'zoomed a little: still native')
            pg.evaluate("MedixaStudio.setFingerMode('draw')")   # the checks below drive the engine pan: two fingers while a finger writes
        pg.evaluate('scrollTo(0, 900)'); pg.wait_for_timeout(300)
        r = sw(hold=150); chk(abs(r['before'] + 200) < 12 and r['back'] > -1.5 and r['big'] < 45, f'the page follows the fingers, never jumps: {r}')
        chk(abs(r['after'] - r['before']) < 1.5 and abs(r['end'] - r['after']) < 2 and r['left'] == 0, f'lifting after a pause leaves it where it is: {r}')
        r = sw(dy=-220, ms=150); chk(-1400 < r['end'] < -330, f"a quick swipe glides on, one or two pages: {r['end']}")
        r = sw(dy=220, ms=260, hold=150); chk(abs(r['before'] - 220) < 12 and r['back'] > -1.5, f'the other way: {r}')
        r = sw(hold=150); chk(abs(r['before'] + 200) < 14 and r['back'] > -1.5 and r['left'] == 0, f'two fingers move the page too: {r}')
        pg.evaluate('scrollTo(0, 60)'); pg.wait_for_timeout(200); r = sw(dy=240, hold=150); chk(r['y'] == 0 and abs(r['after'] - r['before']) < 1.5 and r['left'] == 0, f'stops at the top: {r}')
        pg.evaluate('scrollTo(0, 1e6)'); pg.wait_for_timeout(300); r = sw(dy=-240, hold=150); chk(abs(r['before']) < 1.5 and r['left'] == 0, f'stops at the end: {r}')
        pg.evaluate('scrollTo(0, 900)'); pg.wait_for_timeout(300); r = sw(fingers=2, dy=-60, spread=70, hold=100); chk(r['zoom'] > 1.4 and r['left'] == 0, f'pinch still zooms: {r}')
        chk(pg.evaluate("MedixaStudio.getItems().length") == 0, 'no ink from navigation')
        # «جلسة سابقة»
        pg.evaluate("scrollTo(0, 900)"); pg.wait_for_timeout(1200); K = "Object.keys(window.localStorage).filter(k => k.includes('medixa.v88.session')).length"; chk(pg.evaluate(K) == 1, 'session saved')
        bar = "getComputedStyle(document.getElementById('mx88-recovery')).display"
        open_(); chk(pg.evaluate(bar) == 'none' and pg.evaluate('scrollY') > 100, f"back at the same place without asking: {pg.evaluate('scrollY')}")
        pg.wait_for_timeout(700); pg.evaluate("localStorage.removeItem('medixa.studio.tabs.v1')"); pg.add_init_script("window.localStorage.removeItem('iq.reader.v2:7:medixa.studio.tabs.v1')")
        open_(); chk(pg.evaluate(bar) != 'none', 'asks when the place is not known')
        o = pg.evaluate("""() => { const R = e => e.getBoundingClientRect(), a = document.getElementById('mx88-recovery'), r = R(a), hit = (q) => { const t = R(q); return a.contains(document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2)); };
          return {free: ['mx-dock', 'studio-toolbar'].map(i => document.getElementById(i)).filter(Boolean).every(e => { const d = R(e); return r.bottom <= d.top || r.top >= d.bottom || r.right <= d.left || r.left >= d.right; }), btn: [...a.querySelectorAll('button')].map(hit), in: r.left >= 0 && r.right <= innerWidth, h: r.height}; }""")
        chk(o['free'] and o['btn'] == [True, True] and o['in'] and o['h'] < 60, f'its buttons can be pressed and nothing covers it: {o}')
        pg.wait_for_timeout(9500); chk(pg.evaluate(bar) == 'none', 'leaves by itself')
        chk(not errs, 'page errors: %s' % errs[:2]); ctx.close()

        # ملفات المحاضرة نفسها وزر الرجوع
        for w, h in ((390, 844), (820, 1180)):
            ctx = context(b, viewport={"width": w, "height": h}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "404.html"); pg.evaluate("history.replaceState(null, '', '/course.html?id=s5')"); pg.evaluate("u => { location.href = u }", "pdf-notes.html?file=" + "api/file/" + ID % 1)
            pg.wait_for_selector("#st-sibs"); pg.wait_for_timeout(500)
            chk(pg.eval_on_selector_all("#st-sibs a", "a => a.map(x => x.textContent)") == ["Slides", "Notes"], "%d: the files of this lecture only" % w)
            chk("Slides" in pg.evaluate("MedixaStudio.tabs.state().open[0].title"), "%d: the tab has the file's name" % w)
            chk(pg.evaluate("MedixaStudio.reader.current()") == 1, "%d: the page number is right under the files row" % w)
            chk(pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "%d: no horizontal scroll" % w)
            if OUT: pg.screenshot(path="%s/sibs-%d.png" % (OUT, w))
            pg.click("#st-sibs a:not([aria-current])"); pg.wait_for_url("**" + ID % 2); pg.wait_for_selector("#st-sibs")
            chk(pg.get_attribute("#st-back", "href").endswith("/course.html?id=s5"), "%d: back returns to the subject after another file" % w)
            # قائمة المستندات تعرض محاضرات قسم الطالب ولا تغادر القارئ
            pg.evaluate("window.localStorage.setItem('iq.dept','{\"id\":41}'); window.localStorage.setItem('iq.stage','{\"dept\":41,\"stage\":1}'); MedixaStudio.tabs.openMenu()"); pg.wait_for_function("document.querySelectorAll('#st-tabmenu ul:last-of-type button').length > 0")
            t = pg.inner_text("#st-tabmenu"); chk("Bridges" in t and "Other department" not in t and "pdf-notes" in pg.url, "%d: the documents list shows only my department" % w)
            chk(not errs, "%d: page errors %s" % (w, errs[:2])); ctx.close()
        b.close()
print("%d/%d" % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
