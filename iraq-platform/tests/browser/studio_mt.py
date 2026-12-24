# python3 -I tests/browser/studio_mt.py — المترجم على الجهاز: لا تنزيل قبل ضغطة الطالب (مع ذكر الحجم)، ترجمة بلا إنترنت
# بعدها، قاموس المصطلحات لطالب الطب المؤكَّد وحده، ولا فارسية.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio_env import *
from playwright.sync_api import sync_playwright
PORT = 8886 + PORT_OFFSET; BASE = f'http://localhost:{PORT}/'; srv = start_server(PORT); chk = Checker('STUDIO OFFLINE TRANSLATOR'); URL = 'files/uploaded/studio-mixed.pdf'
BIG = lambda: [p for p in SEEN if '/vendor/bergamot/' in p or '/vendor/mt/' in p]
SEL = "MedixaStudio.smart.translate({pageId:1,rects:[[.1,.05,.6,.08]],quote:'',text:'The proximal convoluted tubule reabsorbs about 65 percent of the filtered sodium and water.'})"
with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    def open_(med):
        ctx = new_context(br, {URL: 'mixed.pdf'}, viewport={'width': 1180, 'height': 820}, service_workers='allow')
        if med: ctx.add_cookies([{'name': 't_med', 'value': '1', 'url': BASE}])
        g = ctx.new_page(); g.on('pageerror', lambda e: errs.append(str(e)) if 'Transition' not in str(e) else None)
        g.goto(reader(BASE, URL)); g.wait_for_selector('section.page .st-text span', timeout=20000); return ctx, g
    # طالب من كلية أخرى
    del SEEN[:]; ctx, g = open_(False)
    chk(g.evaluate("MedixaMT.supported"), 'supported here')
    g.wait_for_timeout(9000); chk(not BIG(), f'nothing is downloaded just by opening the reader: {BIG()}')
    g.evaluate(SEL); g.wait_for_selector('#st-tx-download', timeout=8000)
    txt = g.inner_text('#st-tx'); chk('م.ب' in txt and '30' in txt, f'the size is shown before downloading: {txt}')
    g.wait_for_timeout(1500); chk(not BIG(), f'still nothing before the press: {BIG()}')
    g.click('#st-tx-download'); g.wait_for_selector('#st-tx-out:not([hidden])', timeout=90000)
    chk(g.evaluate("MedixaMT.has('ar')"), 'the Arabic translator is kept on the device')
    chk(not any('terms-ar' in s for s in SEEN), 'no medical dictionary for a non-medicine student')
    chk(g.locator('.st-tx-term').count() == 0 and 'المعجم' not in g.inner_text('#st-tx'), 'no medical terms shown')
    r = g.evaluate("MedixaMT.lookup('pancreatic islets')"); chk(r == {'exact': '', 'list': []} and not any('terms-ar' in s for s in SEEN), f'lookup is empty: {r}')
    chk(not g.evaluate("MedixaMT.has('fa')") and g.evaluate("MedixaMT.download('fa').then(()=>'ok', e=>e.message)") == 'unsupported', 'no Persian translator')
    g.wait_for_function('!!navigator.serviceWorker.controller', timeout=40000); g.wait_for_timeout(2000)
    ctx.set_offline(True)
    out = g.evaluate("MedixaMT.translate('Aldosterone increases sodium reabsorption in the collecting duct.', 'ar')"); chk('الصوديوم' in out, f'translates offline: {out}')
    out = g.evaluate("MedixaMT.translate('The median nerve passes through the car-\\npal tunnel.', 'ar')"); chk('العصب' in out and '-' not in out, f'line breaks of the PDF joined: {out}')
    ctx.set_offline(False); ctx.close()
    # طالب طب مؤكَّد
    del SEEN[:]; ctx, g = open_(True)
    g.wait_for_timeout(2000); chk(not BIG(), f'medicine student: no silent download either: {BIG()}')
    g.evaluate(SEL); g.wait_for_selector('#st-tx-download', timeout=8000); g.click('#st-tx-download'); g.wait_for_selector('.st-tx-term', timeout=90000)
    chk(any('terms-ar' in s for s in SEEN), 'the medical dictionary loads for a confirmed medicine student')
    r = g.evaluate("MedixaMT.lookup('pancreatic islets')"); chk('البنكرياس' in r['exact'], f'a selected term comes from the dictionary: {r}')
    r = g.evaluate("MedixaMT.lookup('The proximal convoluted tubule and the loop of Henle reabsorb sodium in the kidney.')"); ens = [x[0] for x in r['list']]
    chk('proximal convoluted tubule' in ens and 'loop of henle' in ens and 'the' not in ens, f'terms inside a sentence: {r}')
    chk(not errs, f'no page errors {errs[:3]}'); br.close()
srv.kill()
chk.done()
