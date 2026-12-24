# python3 -I tests/browser/studio_textbox_browser.py [مجلد للصور] — مربع النص على الصفحة (studio-textbox.js): كتابة، تعديل، نقل، تكبير من الزاوية،
# عرض من الطرف، الشريط، لوحة المفاتيح، التراجع، وضع اليد، اللمس مع وضع القلم، والتحديد الحر.
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio_env import *
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8858 + PORT_OFFSET; BASE = f'http://localhost:{PORT}/'; srv = start_server(PORT); chk = Checker('STUDIO TEXTBOX')
URL = 'files/uploaded/studio-mixed.pdf'
def load(ctx, errs):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)) if 'Transition' not in str(e) else None); pg.goto(reader(BASE, URL))
    pg.wait_for_function("document.querySelectorAll('section.page').length===5", timeout=20000); pg.wait_for_timeout(1200)
    pg.evaluate("() => { MedixaStudio.setTool('text'); scrollTo(0, document.querySelector('canvas.ink').getBoundingClientRect().top + scrollY - 140); }"); pg.wait_for_timeout(500); return pg
def at(pg, u, v): return pg.evaluate("([u,v]) => { const r = document.querySelector('canvas.ink').getBoundingClientRect(); return [r.left + u * r.width, r.top + v * r.height]; }", [u, v])
def T(pg): return pg.evaluate("JSON.parse(JSON.stringify(MedixaStudio.S.items.filter(s => s.tool === 'text' || s.tool === 'sticky')))")
def act(pg): return pg.evaluate("MedixaStudio.textbox.active")
def hist(pg): return pg.evaluate("MedixaStudio.S.hist.undoStack.length")
def mid(pg, q): b = pg.locator(q).bounding_box(); return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
def drag(pg, a, b): pg.mouse.move(*a); pg.mouse.down(); pg.mouse.move(*b, steps=8); pg.mouse.up(); pg.wait_for_timeout(120)
def shot(pg, k): OUT and pg.screenshot(path=f'{OUT}/tb_{k}.png')
def ink(pg, b): return pg.evaluate("""b => { const p = MedixaStudio.page(1), a = p.px(b[0], b[1]), c = p.px(b[2], b[3]), d = p.ink.getContext('2d').getImageData(a[0], a[1], c[0] - a[0], c[1] - a[1]).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n; }""", b)
try:
  with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 1366, 'height': 768}, service_workers='block'); pg = load(ctx, errs)
    pg.mouse.click(*at(pg, .2, .3)); pg.wait_for_timeout(150)
    chk(act(pg)['mode'] == 'edit' and pg.evaluate("document.activeElement.matches('.st-tb textarea')"), 'one click: the caret is ready')
    chk(pg.evaluate("getComputedStyle(document.querySelector('.st-tb textarea')).backgroundColor") == 'rgba(0, 0, 0, 0)', 'the page stays visible behind the text')
    pg.keyboard.type('Potassium'); w1 = act(pg)['d']['w']; pg.keyboard.type(' is the major cation'); w2 = act(pg)['d']['w']; chk(w2 > w1 * 1.6, 'the box grows with the text'); shot(pg, 'edit')
    pg.mouse.click(*at(pg, .7, .7)); pg.wait_for_timeout(200); t = T(pg)
    chk(len(t) == 1 and t[0]['text'] == 'Potassium is the major cation' and t[0].get('aw') is True and act(pg) is None, 'a click outside finishes, and opens no second box')
    b = [t[0]['points'][0][0], t[0]['points'][0][1], t[0]['points'][0][0] + t[0]['w'], t[0]['points'][0][1] + t[0]['h']]; chk(ink(pg, b) > 200, 'drawn on the page after saving')
    # نقل نص غير محدد بسحبة واحدة
    c = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); h0 = hist(pg); drag(pg, at(pg, *c), at(pg, c[0] + .1, c[1] + .1)); t1 = T(pg)[0]
    chk(abs(t1['points'][0][0] - b[0] - .1) < .01 and abs(t1['points'][0][1] - b[1] - .1) < .01 and hist(pg) == h0 + 1, 'one drag moves it: one undo step'); chk(act(pg)['mode'] == 'select', 'it stays selected, without a keyboard'); shot(pg, 'select')
    chk(ink(pg, b) < 5, 'nothing is left at the old place')
    # الزاوية تكبّر الخط
    s0 = t1['size']; x, y = mid(pg, '.th-se'); drag(pg, (x, y), (x + 150, y + 25)); t2 = T(pg)[0]; chk(t2['size'] > s0 * 1.3 and t2['h'] > t1['h'] * 1.2 and abs(t2['points'][0][0] - t1['points'][0][0]) < .002, f"corner makes the text bigger {s0} -> {t2['size']}")
    # الطرف يغيّر العرض
    x, y = mid(pg, '.th-e'); drag(pg, (x, y), (x - 220, y)); t3 = T(pg)[0]; chk(t3['w'] < t2['w'] * .75 and t3['h'] > t2['h'] * 1.4 and t3['size'] == t2['size'] and not t3.get('aw'), 'side changes the width and rewraps, same size'); shot(pg, 'wrap')
    dom = pg.evaluate("() => { const a = document.querySelector('.st-tb textarea'); return [a.scrollHeight, a.clientHeight]; }"); chk(dom[0] <= dom[1] + 2, f'the text fits its frame {dom}')
    # الشريط
    pg.click('.tb-plus'); chk(T(pg)[0]['size'] > t3['size'], 'the + button enlarges'); pg.select_option('.st-ed-size', '20'); pg.click('.st-ed-b'); pg.click('.tb-color'); pg.click('.tb-pal [data-color="#e43d56"]'); pg.wait_for_timeout(100); t4 = T(pg)[0]
    chk(t4['size'] == 20 and t4['bold'] is True and t4['color'] == '#e43d56', 'size, bold and colour from the bar'); shot(pg, 'bar'); pg.click('.tb-al'); chk(T(pg)[0]['al'] in 'lcr', 'alignment')
    pg.click('#st-quickbar .st-swatch[data-color="#2f6fed"]'); chk(T(pg)[0]['color'] == '#2f6fed', 'the colour row under the tools also restyles it')
    x0 = T(pg)[0]['points'][0][0]; pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('Shift+ArrowRight'); chk(T(pg)[0]['points'][0][0] > x0, 'arrow keys move'); pg.keyboard.press('Control+z'); pg.wait_for_timeout(150); chk(abs(T(pg)[0]['points'][0][0] - x0) < 1e-6 and act(pg) is not None, 'undo, and the box follows')
    # ضغطة على المحدد = تعديل، وEsc يحفظ
    bx = pg.locator('.st-tb').bounding_box(); pg.mouse.click(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); pg.wait_for_timeout(120); chk(act(pg)['mode'] == 'edit', 'a click on the selected box edits it'); pg.keyboard.press('Control+End'); pg.keyboard.type(' OK'); pg.keyboard.press('Escape'); chk(T(pg)[0]['text'].endswith(' OK') and act(pg)['mode'] == 'select', 'Esc keeps the text')
    pg.click('.tb-dup'); pg.wait_for_timeout(100); chk(len(T(pg)) == 2, 'duplicate'); pg.click('.st-tbbar .st-del'); pg.wait_for_timeout(100); chk(len(T(pg)) == 1 and act(pg) is None, 'delete')
    # عربي: يبدأ من موضع النقر ويمتد لليسار
    pg.mouse.click(*at(pg, .8, .3)); pg.keyboard.type('فرط بوتاسيوم الدم'); pg.keyboard.press('Enter'); pg.keyboard.type('سطر ثانٍ'); shot(pg, 'arabic'); d = act(pg)['d']; chk(abs(d['x'] + d['w'] - .8) < .01, 'Arabic grows to the left from the tap'); pg.keyboard.press('Control+Enter'); pg.wait_for_timeout(100); chk(T(pg)[-1]['text'] == 'فرط بوتاسيوم الدم\nسطر ثانٍ', 'Arabic lines kept')
    # نقر فارغ لا يترك شيئاً
    n = len(T(pg)); pg.mouse.click(*at(pg, .15, .4)); pg.wait_for_timeout(80); pg.keyboard.press('Escape'); chk(len(T(pg)) == n and act(pg) is None, 'an empty box leaves nothing')
    # رسم مربع بعرض محدد
    drag(pg, at(pg, .1, .2), at(pg, .4, .21)); pg.keyboard.type('fixed'); pg.keyboard.press('Control+Enter'); chk(abs(T(pg)[-1]['w'] - .3) < .02, 'a drag on the page sets the width')
    # أداة اليد: ضغطة تحدد، والقلم لا يتأثر
    pg.evaluate("MedixaStudio.setTool('hand')"); q = T(pg)[0]; pg.mouse.click(*at(pg, q['points'][0][0] + .03, q['points'][0][1] + .012)); pg.wait_for_timeout(150); chk((act(pg) or {}).get('mode') == 'select', 'hand tool: a click selects the text')
    pg.evaluate("MedixaStudio.setTool('pen')"); chk(act(pg) is None, 'another tool closes it')
    # التحديد الحر: الزاوية تكبّر الخط أيضاً
    pg.evaluate("id => MedixaStudio.selection.select([id])", q['id']); pg.wait_for_timeout(100); hs = pg.evaluate("MedixaStudio.selection.handles()"); a = at(pg, *hs['se']); drag(pg, a, (a[0] + 90, a[1] + 60)); chk(T(pg)[0]['size'] > q['size'], 'lasso corner scales the font too')
    pg.reload(); pg.wait_for_timeout(1800); chk(len(T(pg)) == 3, 'saved after reload'); ctx.close()
    # لمس: آيباد بوضع القلم (الإصبع للتنقل) ثم هاتف
    for name, vw, vh in (('ipad', 1180, 820), ('phone', 440, 894)):
        ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=True, service_workers='block'); pg = load(ctx, errs)
        for mode in ('nav', 'draw'):
            pg.evaluate("m => { MedixaStudio.setFingerMode(m); MedixaStudio.setTool('text'); }", mode); n = len(T(pg)); v = .2 if mode == 'nav' else .32
            pg.touchscreen.tap(*at(pg, .3, v)); pg.wait_for_timeout(250); chk((act(pg) or {}).get('mode') == 'edit', f'{name}/{mode}: a finger tap starts typing')
            pg.keyboard.type('Kidney ' + mode); pg.wait_for_timeout(100); shot(pg, f'{name}_{mode}')
            bb = pg.locator('.st-tbbar').bounding_box(); chk(pg.evaluate("(() => { const r = document.querySelector('.st-tbbar .tb-row'); return r.scrollWidth <= r.clientWidth + 1; })()"), f'{name}: every button of the bar is visible'); chk(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.st-tb textarea')).fontSize)") >= 16, f'{name}: no iPhone zoom on typing'); chk(bb['x'] >= 0 and bb['x'] + bb['width'] <= vw + 1 and bb['y'] >= 0 and bb['y'] + bb['height'] <= vh, f'{name}: the bar is on screen')
            pg.tap('.st-tbbar .st-ok'); pg.wait_for_timeout(150); chk(len(T(pg)) == n + 1, f'{name}/{mode}: saved')
        cdp = ctx.new_cdp_session(pg); q = T(pg)[-1]; pg.evaluate("MedixaStudio.setFingerMode('nav')"); pg.evaluate("id => MedixaStudio.textbox.open(id)", q['id']); pg.wait_for_timeout(150)
        def swipe(a, b):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': a[0], 'y': a[1]}]})
            for i in range(1, 9): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': a[0] + (b[0] - a[0]) * i / 8, 'y': a[1] + (b[1] - a[1]) * i / 8}]}); pg.wait_for_timeout(16)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(200)
        sy = pg.evaluate('scrollY'); bx = pg.locator('.st-tb').bounding_box(); m = (bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); swipe(m, (m[0] + 40, m[1] + 70)); q2 = T(pg)[-1]
        chk(q2['points'][0][1] > q['points'][0][1] + .02 and pg.evaluate('scrollY') == sy, f'{name}: a finger drags the text, the page stays'); x, y = mid(pg, '.th-se'); swipe((x + 6, y + 6), (x + 70, y + 26)); chk(T(pg)[-1]['size'] > q2['size'], f'{name}: a finger enlarges it from the corner'); shot(pg, f'{name}_sel')
        chk(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, f'{name}: no sideways scroll'); ctx.close()
    chk(not errs, f'no page errors {errs[:3]}'); br.close()
finally: srv.kill()
chk.done()
