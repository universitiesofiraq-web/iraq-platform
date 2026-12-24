# python3 -I tests/browser/studio_shapes_browser.py [مجلد للصور] — الأشكال: الرسم، المقابض بعد الرسم، المثلث والمعيّن، التعبئة، والرسم الجزئي عند المسح.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio_env import *
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8878 + PORT_OFFSET; BASE = f'http://localhost:{PORT}/'; srv = start_server(PORT); chk = Checker('STUDIO SHAPES'); URL = 'files/uploaded/studio-mixed.pdf'
def load(ctx, errs):
    g = ctx.new_page(); g.on('pageerror', lambda e: errs.append(str(e)) if 'Transition' not in str(e) else None); g.goto(reader(BASE, URL)); g.wait_for_function("document.querySelectorAll('section.page').length===5", timeout=20000); g.wait_for_timeout(700); g.evaluate("MedixaStudio.setFingerMode('draw')"); return g
def at(g, u, v): return g.evaluate("([u,v]) => { const r = document.querySelector('canvas.ink').getBoundingClientRect(); return [r.left + u * r.width, r.top + v * r.height]; }", [u, v])
def drag(g, a, b, n=8): g.mouse.move(*at(g, *a)); g.mouse.down(); g.mouse.move(*at(g, *b), steps=n); g.mouse.up(); g.wait_for_timeout(120)
def tap(g, u, v): g.mouse.click(*at(g, u, v)); g.wait_for_timeout(150)
def items(g): return g.evaluate("JSON.parse(JSON.stringify(MedixaStudio.S.items))")
def tool(g, t): g.evaluate("t => MedixaStudio.setTool(t)", t); g.wait_for_timeout(100)
near = lambda a, b, e=.006: all(abs(x - y) < e for x, y in zip(a, b))
bar = lambda g: g.evaluate("!!document.querySelector('#studio-selbar.open')")
SAME = """async () => { const pg = MedixaStudio.page(1), g = () => pg.ink.getContext('2d').getImageData(0, 0, pg.ink.width, pg.ink.height).data, w = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))); await w(); const a = g(); MedixaStudio.invalidate(1); await w(); const b = g(); let bad = 0, ink = 0; for (let i = 3; i < a.length; i += 4) { if (b[i] > 20) ink++; if (Math.abs(a[i] - b[i]) > 40) bad++; } return [bad, ink]; }"""
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 1180, 'height': 820}, service_workers='block'); g = load(ctx, errs)
    # خط: طرفاه مقبضان مباشرة
    tool(g, 'line'); drag(g, (.1, .2), (.4, .3)); a = items(g)[-1]; chk(a['tool'] == 'line' and not bar(g), 'a drawn line shows no bar, only its ends'); OUT and g.screenshot(path=f'{OUT}/sh_line.png')
    drag(g, (.4, .3), (.45, .22)); i = items(g); chk(len(i) == 1 and near(i[0]['points'][1], [.45, .22]) and near(i[0]['points'][0], a['points'][0]), 'dragging an end moves that end only')
    drag(g, (.275, .21), (.275, .26)); i = items(g); chk(len(i) == 1 and near(i[0]['points'][0], [.1, .25]), 'dragging the line itself moves it')
    drag(g, (.1, .32), (.4, .323)); i = items(g); chk(len(i) == 2 and i[1]['points'][0][1] == i[1]['points'][1][1], 'elsewhere: a new line, and an almost level one becomes level')
    g.evaluate("MedixaStudio.undo()"); g.evaluate("MedixaStudio.undo()"); g.evaluate("MedixaStudio.undo()"); i = items(g); chk(len(i) == 1 and near(i[0]['points'][1], a['points'][1]), 'each step undoes on its own')
    # مستطيل داخل مستطيل، والمقابض
    tool(g, 'rectangle'); drag(g, (.5, .2), (.8, .34)); drag(g, (.55, .23), (.7, .3)); i = items(g); chk(len(i) == 3 and near(i[2]['points'][0], [.55, .23]), 'a shape can be drawn inside the one just drawn')
    f = 6 / g.evaluate("MedixaStudio.page(1).cssW"); drag(g, (.7 + f, .265), (.75, .265)); i = items(g); chk(len(i) == 3 and i[2]['points'][1][0] > .74 and near(i[2]['points'][1][1:], [.3]), 'a side handle stretches one way')
    tap(g, .55, .26); chk(bar(g), 'a tap on the shape opens its bar'); g.click('#sel-props'); g.wait_for_timeout(150); chk(g.is_visible('.sel-fill'), 'the bar offers fill'); g.click('.sel-fb[data-fill=tint]'); s = items(g)[2]; chk(s.get('fill') == s['color'], 'fill applied'); OUT and g.screenshot(path=f'{OUT}/sh_bar.png')
    g.click('#studio-selbar .sel-sw[data-color="#e43d56"]'); s = items(g)[2]; chk(s['color'] == s['fill'] == '#e43d56', 'the fill follows the colour'); g.click('.sel-fb[data-fill=none]'); chk(not items(g)[2].get('fill'), 'and can be removed')
    g.click('#sel-clear'); g.wait_for_timeout(100); chk(not bar(g) and g.evaluate("MedixaStudio.S.tool") == 'rectangle', 'closing keeps the shape tool'); tap(g, .5, .27); chk(bar(g), 'any older shape can be tapped'); tap(g, .3, .5); chk(not bar(g) and len(items(g)) == 3, 'a tap outside closes it and draws nothing')
    # ورقة الأشكال
    g.click('#st-quickbar .st-qset'); g.wait_for_timeout(300); OUT and g.screenshot(path=f'{OUT}/sh_sheet.png'); chk(g.locator('#st-toolset [data-form]').count() == 6, 'six shapes in the sheet')
    g.click('#st-toolset [data-form=triangle]'); g.click('#st-toolset [data-fill=solid]'); g.wait_for_timeout(100); OUT and g.screenshot(path=f'{OUT}/sh_sheet2.png'); g.keyboard.press('Escape'); drag(g, (.1, .36), (.3, .46)); s = items(g)[-1]; chk(s.get('poly') and len(s['points']) == 4 and s.get('fa') == 1 and near(s['points'][0], [.2, .36]), 'triangle, filled')
    g.evaluate("MedixaStudio.selection.clear ? MedixaStudio.selection.clear() : 0"); tap(g, .2, .43); chk(bar(g), 'a filled shape is picked from inside'); g.click('#sel-clear')
    g.click('#st-quickbar .st-qset'); g.click('#st-toolset [data-form=diamond]'); g.click('#st-toolset [data-fill=none]'); g.keyboard.press('Escape'); drag(g, (.4, .36), (.6, .46)); s = items(g)[-1]; chk(s.get('poly') and len(s['points']) == 5 and not s.get('fill'), 'diamond')
    drag(g, (.6 + f, .41), (.7, .41)); s = items(g)[-1]; xs = [q[0] for q in s['points']]; chk(max(xs) > .68 and abs(min(xs) - .4) < .006, 'a diamond stretches one way too')
    g.click('#st-quickbar .st-qset'); g.click('#st-toolset [data-form=arrow]'); g.wait_for_timeout(200); chk(g.evaluate("MedixaStudio.S.tool") == 'arrow' and g.is_visible('#st-toolset [data-head=both]') and not g.is_visible('#st-toolset [data-fill]'), 'choosing the arrow keeps the sheet open with its options'); g.click('#st-toolset [data-form=rectangle]'); g.keyboard.press('Escape')
    r = g.evaluate("async () => { const u = new URL(new URLSearchParams(location.search).get('file'), location.href), b = await (await fetch(u)).arrayBuffer(); return (await MedixaStudio.exportPdf(b, {})).length - b.byteLength; }"); chk(r > 500, 'PDF export')
    OUT and g.screenshot(path=f'{OUT}/sh_all.png')
    tool(g, 'text'); g.evaluate("MedixaStudio.toolSettings()"); g.wait_for_timeout(300); chk(g.is_visible('#ts-size') and g.is_visible('#ts-bold'), 'text sheet'); OUT and g.screenshot(path=f'{OUT}/sh_text.png'); g.keyboard.press('Escape')
    # الرسم الجزئي = الكامل بعد المسح والتراجع، ومع التكبير
    g.evaluate("""() => { const M = MedixaStudio, ops = []; for (let i = 0; i < 160; i++) { const u = .06 + .045 * (i % 19), v = .12 + .03 * Math.floor(i / 19), pts = [], pr = []; for (let j = 0; j < 30; j++) { pts.push([u + .0014 * j, v + .012 * Math.sin(j / 4)]); pr.push(.3 + .3 * Math.sin(j / 9)); } ops.push(M.addItem({ id: 'z' + i, v: 2, rev: 1, page: 1, tool: 'pen', pen: ['fountain', 'pencil', 'brush'][i % 3], wr: [.25, 2.2], sh: i % 9 === 1 ? .6 : undefined, color: '#18334b', width: 4, points: pts, pr })); } M.commit(ops); }""")
    for mode in ('precise', 'stroke'):
        g.evaluate("m => { MedixaStudio.setTool('eraser'); MedixaStudio.setStyle('eraser', { mode: m, size: 10 }); }", mode); n = len(items(g)); drag(g, (.08, .13), (.6, .27), 20); r = g.evaluate(SAME); chk(len(items(g)) != n and r[1] > 3000 and r[0] <= 3, f'{mode} erasing redraws only its area, same picture ({r})')
        g.evaluate("MedixaStudio.undo()"); r = g.evaluate(SAME); chk(len(items(g)) == n and r[0] <= 3, f'undo too ({r})')
    g.evaluate("MedixaStudio.reader.zoomAt(4, 400, 400)"); g.wait_for_timeout(1500); g.mouse.move(400, 400); g.mouse.down(); g.mouse.move(700, 480, steps=15); g.mouse.up(); g.wait_for_timeout(200)
    r = g.evaluate("""async () => { const c = document.querySelector('canvas.ink-hd'); if (!c) return null; const w = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40)))), g = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data; await w(); const a = g(); MedixaStudio.invalidate(1); await w(); const b = g(); let bad = 0, ink = 0; for (let i = 3; i < a.length; i += 4) { if (b[i] > 20) ink++; if (Math.abs(a[i] - b[i]) > 40) bad++; } return [bad, ink]; }""")
    chk(r is None or (r[1] > 1000 and r[0] <= 10), f'zoomed in: the sharp layer too ({r})')
    # إعادة الفتح
    before = g.evaluate("JSON.stringify(MedixaStudio.S.items)"); g.wait_for_timeout(1500); g.reload(); g.wait_for_timeout(2500); chk(before == g.evaluate("JSON.stringify(MedixaStudio.S.items)"), 'reopened exactly as drawn'); ctx.close()
    # الهاتف
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 440, 'height': 894}, has_touch=True, is_mobile=True, service_workers='block'); g = load(ctx, errs); tool(g, 'rectangle'); drag(g, (.2, .3), (.7, .5)); chk(len(items(g)) == 1 and not bar(g), 'phone: drawn, no bar'); g.evaluate("MedixaStudio.toolSettings && MedixaStudio.toolSettings()"); g.wait_for_timeout(300); OUT and g.screenshot(path=f'{OUT}/sh_phone.png')
    chk(g.evaluate("(() => { const t = document.querySelector('#st-toolset'); if (!t || t.hidden) return true; const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && t.scrollWidth <= t.clientWidth + 1; })()"), 'phone: the sheet fits')
    chk(not errs, f'no page errors {errs[:3]}'); br.close()
finally: srv.kill()
chk.done()
