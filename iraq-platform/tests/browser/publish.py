"""فحص متصفح: «نشر محاضرة للطلاب» من دفتري على /api الحقيقية (قاعدة في الذاكرة): ممثل ينشر، رافع ينتظر المراجعة، طالب لا يرى الخيار.
التشغيل: python3 -I tests/browser/publish.py  (المنفذ 8892)"""
import os, subprocess
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); B = "http://127.0.0.1:8892"
S = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "grades_server.mjs"), "8892"], stdout=subprocess.PIPE, text=True); S.stdout.readline()
PDF = subprocess.run(["node", "--input-type=module", "-e", "import {inkPdf} from '%s/../helpers/pdf.mjs';process.stdout.write(Buffer.from(inkPdf()))" % HERE], capture_output=True, check=True).stdout
fails, errs = [], []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(u):
        c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block", locale="ar")
        c.add_cookies([{"name": "ms_session", "value": "%064x" % u, "url": B}])
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e)[:200])); asked = []
        def route(r):
            url = r.request.url
            if not url.startswith(B): return r.abort()
            if "/api/upload-options" in url: asked.append(url)
            if "/dafter.html" in url:   # كما يختمها functions/_middleware.js
                res = r.fetch(); return r.fulfill(response=res, body=res.text().replace("<html ", '<html data-reader-owner="%d" ' % u))
            r.continue_()
        g.route("**/*", route); g.goto(B + "/dafter.html?dept=1&stage=1"); g.wait_for_selector(".daf-part, #dfEmpty:not([hidden])"); g.wait_for_timeout(1500); return g, asked
    def add(g): g.click("#dfAdd"); return g.locator('#dfMenu button:has-text("نشر محاضرة للطلاب")')
    def publish(g, name):
        add(g).click(); d = g.locator(".cv-pub"); d.locator("select").first.select_option("s13")
        d.locator("#pubFile").set_input_files({"name": name, "mimeType": "application/pdf", "buffer": PDF})
        g.wait_for_function("/سليم/.test(document.querySelector('.cv-status').textContent)"); return d
    listed = lambda g: g.evaluate("fetch('api/uploads.js').then(r => r.text())")

    g, asked = page(3); ok("الطالب لا يرى خيار النشر", add(g).count() == 0); ok("ولا يُطلب له نطاق رفع", not asked); g.context.close()

    g, _ = page(6)
    d = publish(g, "Lecture 2 - Loops.pdf")
    ok("الرقم والعنوان من اسم الملف", d.locator("input[type=number]").input_value() == "2" and d.locator("input[type=text]").first.input_value() == "Loops")
    ok("مواد قسمه ومرحلته فقط", sorted(d.locator("select").first.locator("option").evaluate_all("o => o.map(x => x.value)")) == ["s11", "s13", "s14"])
    ok("النافذة بلا فيض", g.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    d.locator("button[type=submit]").click(); g.wait_for_function("/نُشرت/.test(document.querySelector('.cv-status').textContent)")
    ok("الممثل: ظهرت للطلاب", "Loops" in listed(g)); g.context.close()

    g, _ = page(11)
    d = publish(g, "Lecture 3 - Arrays.pdf")
    ok("الرافع: الزر «إرسال للمراجعة»", d.locator("button[type=submit]").inner_text() == "إرسال للمراجعة")
    d.locator("button[type=submit]").click(); g.wait_for_function("/موافقة ممثل/.test(document.querySelector('.cv-status').textContent)")
    ok("الرافع: لا تظهر للطلاب قبل المراجعة", "Arrays" not in listed(g)); g.context.close()
    ok("بلا أخطاء JavaScript " + str(errs), not errs)
    b.close()
finally:
    S.kill()
print("ALL OK" if not fails else "FAILED %d" % len(fails))
raise SystemExit(1 if fails else 0)
