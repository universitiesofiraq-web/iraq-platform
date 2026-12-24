# python3 -I tests/browser/studio_marker_browser.py [مجلد للصور] — التظليل الملتصق بالنص، الشطب للمسح، شريط الممحاة والتحديد، والرسالة العابرة.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio_env import *
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8862 + PORT_OFFSET; BASE = f'http://localhost:{PORT}/'; srv = start_server(PORT); chk = Checker('STUDIO MARKER'); URL = 'files/uploaded/studio-mixed.pdf'
def load(ctx, errs):
    g = ctx.new_page(); g.on('pageerror', lambda e: errs.append(str(e)) if 'Transition' not in str(e) else None); g.goto(reader(BASE, URL))
    g.wait_for_function("document.querySelectorAll('section.page').length===5 && MedixaStudio.textsel.model(1)", timeout=20000); g.wait_for_timeout(500); g.evaluate("MedixaStudio.setFingerMode('draw')"); return g
def at(g, u, v): return g.evaluate("([u,v]) => { const r = document.querySelector('canvas.ink').getBoundingClientRect(); return [r.left + u * r.width, r.top + v * r.height]; }", [u, v])
def draw(g, pts, steps=6):
    g.mouse.move(*at(g, *pts[0])); g.mouse.down()
    for q in pts[1:]: g.mouse.move(*at(g, *q), steps=steps)
    g.mouse.up(); g.wait_for_timeout(120)
def items(g): return g.evaluate("JSON.parse(JSON.stringify(MedixaStudio.S.items))")
def tool(g, t): g.evaluate("t => MedixaStudio.setTool(t)", t); g.wait_for_timeout(80)
def shot(g, k): OUT and g.screenshot(path=f'{OUT}/mk_{k}.png')
def undo(g): g.evaluate("MedixaStudio.undo()"); g.wait_for_timeout(80)
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 1366, 'height': 768}, service_workers='block'); g = load(ctx, errs)
    L = g.evaluate("(() => { const m = MedixaStudio.textsel.model(1), l = m.lines[0]; return { u0: l.u0, u1: l.u1, v0: l.v0, v1: l.v1 }; })()"); mv = (L['v0'] + L['v1']) / 2; h = L['v1'] - L['v0']; w = L['u1'] - L['u0']
    # الرسالة تختفي مع تغيير الأداة
    tool(g, 'select'); chk(g.is_visible('#studio-banner'), 'first-use hint shows'); tool(g, 'highlight'); chk(not g.is_visible('#studio-banner'), 'the hint leaves with the tool')
    # تظليل على النص بيد مهتزة
    draw(g, [(L['u0'] + w * .05, mv), (L['u0'] + w * .25, mv + h * .4), (L['u0'] + w * .36, mv - h * .3)]); t = items(g)[-1]
    chk(t['tool'] == 'texthl' and t['quote'] == 'Mixed fixture', f"a shaky stroke marks whole words ({t.get('quote')})"); chk(len(t['rects']) == 1 and abs(t['rects'][0][1] - L['v0']) < .002 and t['op'] == .3, 'one band, exactly the line height, the marker strength'); shot(g, 'text')
    chk(g.evaluate("MedixaStudio.S.hist.undoStack.length") == 1, 'one undo step')
    # لمسة على التظليل تفتح لونه، ولمسة على كلمة تظللها
    q = at(g, L['u0'] + w * .1, mv); g.mouse.click(*q); g.wait_for_timeout(200); chk(g.is_visible('#st-hlpop') and len(items(g)) == 1, 'a tap on it opens its colours, adds nothing'); shot(g, 'pop'); g.keyboard.press('Escape'); g.wait_for_timeout(100)
    g.mouse.click(*at(g, L['u1'] - w * .03, mv)); g.wait_for_timeout(150); chk(items(g)[-1].get('quote') == 'Beta', 'a tap on a word marks it'); undo(g)
    # بعيداً عن النص وعمودياً: حر
    draw(g, [(.2, .5), (.5, .51)]); chk(items(g)[-1]['tool'] == 'highlight', 'off the text it stays a free marker'); undo(g)
    draw(g, [(L['u0'] + w * .3, mv), (L['u0'] + w * .31, mv + .1)]); chk(items(g)[-1]['tool'] == 'highlight', 'a downward stroke stays free'); undo(g)
    g.evaluate("MedixaStudio.setStyle('highlight', { textSnap: false })"); draw(g, [(L['u0'], mv), (L['u1'], mv)]); chk(items(g)[-1]['tool'] == 'highlight', 'the switch turns it off'); undo(g); g.evaluate("MedixaStudio.setStyle('highlight', { textSnap: true })")
    # ممحاة دقيقة تقص التظليل ولا تحذفه كله
    undo(g) if len(items(g)) > 1 else None; draw(g, [(L['u0'] + .002, mv), (L['u1'] - .002, mv)]); full = items(g)[-1]
    tool(g, 'eraser'); chk(g.is_visible('#st-quickbar .st-qmode') and g.locator('#st-quickbar .st-esz').count() == 3 and g.locator('#st-quickbar .st-swatch').count() == 0, 'the eraser has its own quick bar'); g.click('#st-quickbar [data-emode="precise"]'); g.click('#st-quickbar [data-esz="16"]'); shot(g, 'eraser')
    chk(g.evaluate("MedixaStudio.style('eraser').mode + MedixaStudio.style('eraser').size") == 'precise16', 'type and size from the bar'); n = len(items(g)); g.mouse.click(*at(g, L['u0'] + w * .5, mv)); g.wait_for_timeout(150); t = [x for x in items(g) if x['tool'] == 'texthl'][-1]
    chk(len(t['rects']) == 2 and len(t['quote']) < len(full['quote']), f"the precise eraser cuts the band ({len(t['rects'])}, {t['quote']})"); undo(g); chk(len([x for x in items(g) if x['tool'] == 'texthl'][-1]['rects']) == 1, 'undo restores it')
    # الشطب يمسح
    zig = [(.3 + .1 * (i % 2), .3 + .002 * i) for i in range(9)]
    tool(g, 'pen'); draw(g, [(.31, .305), (.35, .308), (.39, .312)]); n = len(items(g)); draw(g, zig, 8); chk(len(items(g)) == n + 1, 'off by default: a scribble is ink'); undo(g)
    g.evaluate("MedixaStudio.setInput({ scribble: true })"); draw(g, zig, 8); chk(len(items(g)) == n - 1 and g.is_visible('#st-toast.on'), f"on: the scribbled word goes, the scribble too ({len(items(g))} of {n}, {g.is_visible('#st-toast.on')})"); undo(g); chk(len(items(g)) == n, 'undo brings it back')
    draw(g, [(.6 + x, .3 + y) for x, y in zip([0, .1, 0, .1, 0, .1, 0], [0, .002, .004, .006, .008, .01, .012])], 8); chk(len(items(g)) == n + 1, 'over empty paper it stays ink'); undo(g)
    # الورقات: الألوان ظاهرة دون تمرير
    for tn in ('pen', 'highlight', 'eraser'):
        tool(g, tn); g.click(f'#studio-toolbar .st-tools [data-tool="{tn}"]'); g.wait_for_timeout(250); shot(g, 'set_' + tn)
        if tn != 'eraser': chk(g.evaluate("(() => { const a = document.querySelector('#st-toolset .ts-sw').getBoundingClientRect(), b = document.querySelector('#st-toolset').getBoundingClientRect(); return a.bottom < b.bottom && a.top > b.top; })()"), f'{tn}: colours visible at once')
        g.keyboard.press('Escape')
    # التحديد
    tool(g, 'lasso'); chk(g.locator('#studio-selbar input[type=checkbox]').count() == 0 and g.inner_text('#sel-types').strip() == 'يحدد الكل', 'lasso bar without checkboxes'); g.click('#sel-types'); g.wait_for_timeout(200); chk(g.is_visible('#st-toolset'), 'it opens the lasso settings'); g.click('#ts-lasso-type-img'); shot(g, 'lasso'); g.keyboard.press('Escape'); g.wait_for_timeout(100); chk('4' in g.inner_text('#sel-types'), 'the bar says what is limited'); shot(g, 'lasso_bar')
    # شريط العناصر المحددة: صف قصير، والباقي لوحة
    tool(g, 'lasso'); g.evaluate("MedixaStudio.selection.selectAll()"); g.wait_for_timeout(150); chk(g.evaluate("[...document.querySelectorAll('#studio-selbar .sel-b')].filter(e => e.offsetParent).length") <= 7 and not g.is_visible('#sel-front'), 'selection bar is one short row')
    g.click('#sel-more'); chk(g.is_visible('#sel-front') and g.is_visible('#sel-cut') and not g.is_visible('#sel-width'), '«more» opens the rest'); g.click('#sel-props'); chk(g.is_visible('#sel-width') and not g.is_visible('#sel-front') and g.locator('#studio-selbar .sel-sw').count() >= 8, 'colour panel replaces it'); g.click('#studio-selbar .sel-sw[data-color="#7c4dff"]'); chk(any(x['color'] == '#7c4dff' for x in items(g)), 'recolours the selection'); undo(g); g.click('#sel-clear')
    # الرسالة لا تغطي شريط النص المحدد
    g.evaluate("MedixaStudio.commit(MedixaStudio.removeItems(MedixaStudio.S.items.map(x => x.id))); localStorage.removeItem('medixa.studio.selhint')"); tool(g, 'select'); up = g.is_visible('#studio-banner'); g.mouse.click(*at(g, L['u1'] - w * .03, mv)); g.wait_for_timeout(400); chk(up and not g.is_visible('#studio-banner'), 'the hint leaves once text is selected')
    ctx.close()
    # الهاتف
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 440, 'height': 894}, has_touch=True, is_mobile=True, service_workers='block'); g = load(ctx, errs)
    for tn in ('pen', 'eraser', 'lasso', 'text', 'rectangle', 'select'):
        tool(g, tn); g.wait_for_timeout(120); hh = g.locator('#studio-toolbar').bounding_box()['height']; chk(hh < 62, f'phone {tn}: one row ({hh})')
    tool(g, 'lasso'); bb = g.evaluate("(() => { const e = document.querySelector('#studio-selbar'); return e.scrollWidth - e.clientWidth; })()"); chk(bb <= 1, f'phone: the lasso bar fits ({bb})'); shot(g, 'phone_lasso')
    tool(g, 'highlight'); g.touchscreen.tap(*at(g, L['u0'] + w * .1, mv)); g.wait_for_timeout(200); chk(items(g) and items(g)[-1].get('quote') == 'Mixed', 'phone: a finger tap marks the word'); g.tap('#studio-toolbar [data-tool="highlight"]'); g.wait_for_timeout(250); shot(g, 'phone_hl'); g.keyboard.press('Escape'); tool(g, 'eraser'); g.tap('#studio-toolbar [data-tool="eraser"]'); g.wait_for_timeout(250); shot(g, 'phone_er'); ctx.close()
    chk(not errs, f'no page errors {errs[:3]}'); br.close()
finally: srv.kill()
chk.done()
