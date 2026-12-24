# python3 -I tests/browser/studio_pen_browser.py [مجلد للصور] — محرّك القلم: الخط الحي عند طرف القلم، الرسم الجزئي، الأشكال، لمسات التراجع، إمالة القلم، والكتابة المكبرة.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio_env import *
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8874 + PORT_OFFSET; BASE = f'http://localhost:{PORT}/'; srv = start_server(PORT); chk = Checker('STUDIO PEN'); URL = 'files/uploaded/studio-mixed.pdf'
JS = r"""() => { const M = MedixaStudio, cv = document.querySelector('canvas.ink'); let T = performance.now() + 1e4;
  const raf = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const at = (u, v) => { const r = cv.getBoundingClientRect(); return [r.left + u * r.width, r.top + v * r.height]; };
  const send = (ty, x, y, o = {}) => { const e = new PointerEvent(ty, Object.assign({ bubbles: true, cancelable: true, composed: true, pointerId: 5, pointerType: 'pen', isPrimary: true, clientX: x, clientY: y, button: ty === 'pointermove' ? -1 : 0, buttons: ty === 'pointerup' ? 0 : 1, pressure: .5 }, o)); Object.defineProperty(e, 'timeStamp', { value: T }); (o.el || cv).dispatchEvent(e); };
  const path = (P, n = 30) => { const o = [P[0]]; for (let i = 1; i < P.length; i++) for (let j = 1; j <= n; j++) o.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * j / n, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * j / n]); return o; };
  const stroke = async (pts, o = {}) => { let q; for (let i = 0; i < pts.length; i++) { T += 8; q = at(...pts[i]); send(i ? 'pointermove' : 'pointerdown', q[0], q[1], Object.assign({ pressure: .5 + .3 * Math.sin(i / 7) }, o.ev)); if (i % 4 === 3) await raf(); if (o.each) o.each(q, i); }
    if (o.hold) await new Promise(r => setTimeout(r, 700)); if (o.drag) for (const p of path([pts[pts.length - 1], o.drag], 12)) { T += 8; q = at(...p); send('pointermove', q[0], q[1], o.ev); } await raf(); if (o.before) await o.before(); T += 8; send('pointerup', q[0], q[1], Object.assign({}, o.ev, { pressure: 0 })); await raf(); return JSON.parse(JSON.stringify(M.S.items[M.S.items.length - 1])); };
  const taps = async (n, move = 0, ms = 40) => { const f = (ty, i, d) => { const e = new PointerEvent(ty, { bubbles: true, cancelable: true, composed: true, pointerId: 40 + i, pointerType: 'touch', isPrimary: !i, clientX: 400 + 60 * i, clientY: 500 + d, width: 20, height: 20, button: 0, buttons: 1 }); cv.dispatchEvent(e); }; for (let i = 0; i < n; i++) f('pointerdown', i, 0); if (move) for (let d = 0; d <= move; d += 6) for (let i = 0; i < n; i++) f('pointermove', i, d); await new Promise(r => setTimeout(r, ms)); for (let i = 0; i < n; i++) f('pointerup', i, move); await new Promise(r => setTimeout(r, 60)); return M.S.items.length; };
  window.P = { M, cv, at, send, path, stroke, taps, raf, wave: (x, y, w, n = 160) => Array.from({ length: n }, (_, i) => [x + w * i / n, y + .02 * Math.sin(i / 6) + .008 * Math.cos(i / 2.5)]) }; }"""
def load(ctx, errs):
    g = ctx.new_page(); g.on('pageerror', lambda e: errs.append(str(e)) if 'Transition' not in str(e) else None); g.goto(reader(BASE, URL)); g.wait_for_function("document.querySelectorAll('section.page').length===5", timeout=20000); g.wait_for_timeout(700); g.evaluate(JS); g.evaluate("MedixaStudio.setTool('pen')"); return g
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 1180, 'height': 820}, device_scale_factor=2, has_touch=True, service_workers='block'); g = load(ctx, errs)
    # الخط الحي: ما يُرسم جزئياً يساوي الرسم الكامل
    for pen in ['ballpoint', 'fountain', 'brush', 'pencil', 'technical']:
        r = g.evaluate("""async pen => { P.M.setStyle('pen', { pen, width: 4, color: '#18334b' }); const pg = P.M.page(1); let out;
          await P.stroke(P.wave(.15, .3, .5).concat(P.wave(.65, .3, -.4)), { before: async () => { const o = pg.over, W = o.width, H = o.height, a = o.getContext('2d').getImageData(0, 0, W, H).data; pg.shown = null; P.M.paint(pg); await P.raf(); await P.raf(); const b = o.getContext('2d').getImageData(0, 0, W, H).data; let bad = 0, ink = 0; for (let i = 3; i < a.length; i += 4) { if (b[i] > 20) ink++; if (Math.abs(a[i] - b[i]) > 40) bad++; } out = { bad, ink }; } }); return out; }""", pen)
        chk(r['ink'] > 2000 and r['bad'] <= r['ink'] * .001, f"{pen}: drawn piece by piece = drawn whole ({r['bad']} of {r['ink']} px differ)")
    # طرف الخط عند القلم
    r = g.evaluate("""async () => { P.M.setStyle('pen', { pen: 'ballpoint', width: 3, smooth: .45 }); const pg = P.M.page(1), D = [], O = []; let i = 0; await P.stroke(P.path([[.2, .5], [.7, .52]], 70), { each: q => { if (i++ > 20 && pg.shown) { const t = pg.shown.tri[pg.shown.tri.length - 1], r = P.cv.getBoundingClientRect(); D.push((t[0] / P.cv.width) * r.width - (q[0] - r.left)); const l = pg.live.points[pg.live.points.length - 1]; O.push((q[0] - r.left) - l[0] * r.width); } } }); const m = x => x.reduce((a, b) => a + b, 0) / x.length; return [m(D), m(O)]; }""")
    chk(abs(r[0]) < abs(r[1]) and r[1] > 5, f"the ink reaches the pen (gap {r[0]:.1f}px, without the tail {r[1]:.1f}px)")
    n0 = g.evaluate("P.M.S.items.length"); chk(n0 == 6, 'each stroke is one item')
    # الأشكال مع الثبات، ثم السحب بعدها
    SH = {'triangle': ([[.2, .5], [.27, .42], [.34, .5], [.202, .5]], lambda s: s.get('poly') and len(s['points']) == 4), 'diamond': ([[.5, .4], [.57, .45], [.5, .5], [.43, .45], [.5, .401]], lambda s: s.get('poly') and len(s['points']) == 5),
          'arrow': ([[.6, .5], [.8, .45], [.765, .437], [.8, .45], [.775, .477]], lambda s: s['tool'] == 'arrow'), 'square': ([[.2, .3], [.4, .3], [.4, .4], [.2, .4], [.2, .301]], lambda s: s['tool'] == 'rectangle')}
    for k, (P0, f) in SH.items(): s = g.evaluate("P0 => P.stroke(P.path(P0), { hold: true })", P0); chk(bool(f(s)), f"{k} → {s['tool']}{(' poly', s['points']) if s.get('poly') else ''}")
    OUT and g.screenshot(path=f'{OUT}/shapes.png')
    a, b = [g.evaluate("d => P.stroke(P.path([[.2, .3], [.4, .3], [.4, .4], [.2, .4], [.2, .301]]), { hold: true, drag: d })", d) for d in ([.2, .303], [.12, .26])]
    sz = lambda s: abs(s['points'][1][0] - s['points'][0][0]); chk(abs(sz(a) - .2) < .012, 'a trembling hand does not resize the shape'); chk(sz(b) > .3, f"dragging after the snap resizes it ({sz(b):.2f})")
    s = g.evaluate("P.stroke(P.path([[.2, .6], [.5, .6]]), { hold: true, drag: [.5, .5] })"); chk(s['tool'] == 'line' and abs(s['points'][1][1] - .5) < .01, 'a snapped line follows the pen')
    s = g.evaluate("P.stroke(P.wave(.2, .6, .3), { hold: true })"); chk(s['tool'] == 'pen' and not s.get('poly'), 'handwriting stays handwriting')
    # لمسات التراجع والإعادة
    g.wait_for_timeout(950); n = g.evaluate("P.M.S.items.length"); chk(g.evaluate("P.taps(2)") == n - 1, 'two-finger tap undoes'); chk(g.evaluate("P.taps(3)") == n, 'three-finger tap redoes')
    chk(g.evaluate("P.taps(2, 60)") == n, 'two moving fingers scroll, not undo'); chk(g.evaluate("P.taps(2, 0, 420)") == n, 'resting two fingers does nothing'); chk(g.evaluate("P.taps(4)") == n, 'a whole hand does nothing')
    chk(g.evaluate("(P.M.setInput({ tapUndo: false }), P.taps(2))") == n, 'the switch turns it off'); g.evaluate("P.M.setInput({ tapUndo: true })")
    # إمالة القلم، ونقطة المعاينة قبل اللمس
    s = g.evaluate("(P.M.setStyle('pen', { pen: 'pencil', width: 3 }), P.stroke(P.wave(.2, .68, .3), { ev: { tiltX: 65, tiltY: 0 } }))"); chk(s.get('sh', 0) > .5, f"the pencil on its side shades ({s.get('sh')})")
    s = g.evaluate("P.stroke(P.wave(.55, .68, .3), { ev: { tiltX: 25, tiltY: 0 } })"); chk('sh' not in s, 'held normally it writes'); s = g.evaluate("(P.M.setStyle('pen', { pen: 'ballpoint' }), P.stroke(P.wave(.2, .75, .3), { ev: { tiltX: 65, tiltY: 0 } }))"); chk('sh' not in s, 'only the pencil shades')
    r = g.evaluate("""async () => { const c = P.M.page(1).over, ink = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }; const q = P.at(.8, .2); P.send('pointermove', q[0], q[1], { buttons: 0, pressure: 0 }); await P.raf(); await P.raf(); return ink(); }"""); chk(0 < r < 2000, f'the hovering pencil shows a small dot ({r} px)')
    # مواضع محفوظة قصيرة، وPDF
    s = g.evaluate("JSON.stringify(P.M.S.items[0].points[5])"); chk(all(len(x.strip('[]- ').split('.')[-1]) <= 5 for x in s.split(',')), 'coordinates are stored short')
    r = g.evaluate("async () => { const u = new URL(new URLSearchParams(location.search).get('file'), location.href), b = await (await fetch(u)).arrayBuffer(); const o = await P.M.exportPdf(b, {}); const d = await PDFLib.PDFDocument.load(o); return [d.getPageCount(), o.length - b.byteLength]; }"); chk(r[0] == 5 and r[1] > 1000, f'PDF export carries the ink ({r[1]} bytes)')
    # الكتابة المكبرة بالقلم نفسه
    g.evaluate("P.M.setStyle('pen', { pen: 'fountain', width: 3 })")
    g.evaluate("P.M.setTool('zoom')"); g.wait_for_timeout(500)
    if g.locator('#zw-canvas').count() and g.is_visible('#zw-canvas'):
        s = g.evaluate("async () => { const c = document.querySelector('#zw-canvas'), r = c.getBoundingClientRect(), q = i => [r.left + r.width * (.1 + .004 * i), r.top + r.height * (.5 + .2 * Math.sin(i / 8))]; for (let i = 0; i < 100; i++) { P.send(i ? 'pointermove' : 'pointerdown', ...q(i), { el: c }); await new Promise(z => setTimeout(z, 4)); } P.send('pointerup', ...q(99), { el: c }); await P.raf(); return JSON.parse(JSON.stringify(P.M.S.items[P.M.S.items.length - 1])); }"); chk(s.get('pen') == 'fountain' and len(s['pr']) == len(s['points']) > 40, f"zoom writing uses the chosen pen ({s.get('pen')}, {len(s['points'])})")
    else: chk(False, 'zoom writing did not open')
    # الحفظ وإعادة الفتح
    before = g.evaluate("JSON.stringify(P.M.S.items)"); g.wait_for_timeout(1500); g.reload(); g.wait_for_timeout(2500); after = g.evaluate("JSON.stringify(MedixaStudio.S.items)"); chk(before == after, 'reopened exactly as written')
    chk(not errs, f'no page errors {errs[:3]}'); br.close()
finally: srv.kill()
chk.done() if hasattr(chk, 'done') else None
