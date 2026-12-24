"""فحص متصفح: تجهيز الملفات وفحصها قبل الرفع على /api الحقيقية (قاعدة في الذاكرة). Google محاكى بالكامل.
صور ← PDF، PDF تالف أو فارغ، PowerPoint عبر Drive، وصفحة الرفع المبسّطة. التشغيل: python3 -I tests/browser/convert.py  (المنفذ 8891)"""
import base64, json, os, subprocess, sys, tempfile, zipfile
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); B = "http://127.0.0.1:8891"
S = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "grades_server.mjs"), "8891"], stdout=subprocess.PIPE, text=True); S.stdout.readline()
tmp = tempfile.mkdtemp(); fails = []; errs = []
def ok(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
def node(code): return subprocess.run(["node", "--input-type=module", "-e", code, "--", HERE], capture_output=True, check=True).stdout
def write(name, data):
    path = os.path.join(tmp, name)
    with open(path, "wb") as f: f.write(data)
    return path
INK = node("const {inkPdf}=await import(process.argv[1]+'/../helpers/pdf.mjs');process.stdout.write(Buffer.from(inkPdf()))")
EXPORT = node("import {createRequire} from 'node:module';const P=createRequire(process.argv[1]+'/x.js')('../../site/vendor/pdf-lib/pdf-lib.min.js');"
  "const d=await P.PDFDocument.create(),f=await d.embedFont(P.StandardFonts.Helvetica);for(let i=1;i<=2;i++)d.addPage([595,842]).drawText('Innate immunity page '+i,{x:50,y:780,size:24,font:f});"
  "process.stdout.write(Buffer.from(await d.save({useObjectStreams:false})))")
BLANK = node("const {tinyPdf}=await import(process.argv[1]+'/../helpers/pdf.mjs');process.stdout.write(Buffer.from(tinyPdf()))")
broken = write("Lecture 3 broken.pdf", b"%PDF-1.7\n" + os.urandom(3000))
blank = write("Lecture 9 blank.pdf", BLANK)
def pptx(name, slides):
    path = os.path.join(tmp, name)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for i, t in enumerate(slides, 1):
            z.writestr(f"ppt/slides/slide{i}.xml", f"<p:sld><p:txBody><a:p><a:r><a:t>{t}</a:t></a:r></a:p></p:txBody></p:sld>")
    return path
GIS = "window.google={accounts:{oauth2:{initTokenClient:function(o){return{requestAccessToken:function(){o.callback({access_token:'t'})}}}}}};"
seen = []
def drive(route):
    req = route.request; seen.append(req.method + " " + req.url.split("googleapis.com/")[1].split("?")[0])
    h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "location"}
    if req.method == "OPTIONS": return route.fulfill(status=204, headers=h)
    if req.method == "POST": return route.fulfill(status=200, headers={**h, "location": "https://www.googleapis.com/put/1"}, body="")
    if req.method == "PUT": return route.fulfill(status=200, headers=h, json={"id": "f1"})
    if req.method == "DELETE": return route.fulfill(status=204, headers=h)
    route.fulfill(status=200, headers={**h, "content-type": "application/pdf"}, body=EXPORT)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    def page(path, on):
        c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block", locale="ar")
        c.add_cookies([{"name": "ms_session", "value": "%064x" % 6, "url": B}])
        g = c.new_page(); g.on("pageerror", lambda e: errs.append(str(e)[:200])); google = []
        def any_(r):
            u = r.request.url
            if u.startswith(B): return r.continue_()
            google.append(u)
            if u.startswith("https://www.googleapis.com/"): return drive(r)
            if u.startswith("https://accounts.google.com/gsi/client"): return r.fulfill(body=GIS, content_type="text/javascript")
            r.abort()
        g.route("**/*", any_)
        if on: g.route("**/api/convert/config", lambda r: r.fulfill(json={"ok": True, "driveConvert": "cid"}))
        g.goto(B + path); g.wait_for_timeout(1500); return g, google
    def settled(g, i, word):
        try: g.wait_for_function("([i,w]) => ((document.querySelectorAll('#queue .up-row-status')[i]||{}).textContent||'').includes(w)", arg=[i, word], timeout=20000)
        except Exception: print("  status:", g.locator("#queue .up-row-status").nth(i).inner_text())
        return word in g.locator("#queue .up-row-status").nth(i).inner_text()

    # الإعداد مطفأ: لا شيء إلى Google، وملف Office يُشرح كيف يُحفظ PDF
    g, google = page("/upload.html?dept=1&stage=1", False); g.select_option("#course", "s13")
    g.set_input_files("#file", pptx("Lecture 4 - Immunity.pptx", ["a", "b"]))
    ok("مطفأ: يشرح الحفظ PDF", settled(g, 0, "لا يمكن تحويل"))
    ok("مطفأ: لا زر تحويل", not g.locator("#queue button", has_text="حوّل").is_visible())
    ok("مطفأ: لا طلب إلى Google", not google and not g.locator("#send").is_enabled())
    g.context.close()

    g, google = page("/upload.html?dept=1&stage=1", True); g.select_option("#course", "s13")
    pics = []
    for n, color in ((1, "red"), (2, "blue")):
        data = g.evaluate("(c) => { const v=document.createElement('canvas'); v.width=900; v.height=1200; const x=v.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,900,1200); x.fillStyle=c; x.fillRect(100,100,500,500); return v.toDataURL('image/png').split(',')[1]; }", color)
        pics.append(write(f"Lecture 2 - Shot {n}.png", base64.b64decode(data)))
    g.set_input_files("#file", pics)
    ok("صورتان = ملف واحد", g.locator("#queue .up-row").count() == 1)
    ok("الصور تحولت إلى PDF بصفحتين", settled(g, 0, "سليم: 2 صفحة"))
    g.locator("#queue .up-row button", has_text="معاينة").click(); g.wait_for_function("document.querySelectorAll('.cv-dlg canvas').length === 2")
    g.locator(".cv-dlg button", has_text="إغلاق").click()
    ok("لا تمرير أفقي", g.evaluate("document.documentElement.scrollWidth") <= 390)
    g.set_input_files("#file", broken); ok("التالف يُرفض", settled(g, 1, "تالف"))
    g.locator("#queue .up-row").nth(1).locator(".r-number").fill("3")
    ok("سبب الرفض يبقى بعد تعديل الخانات", "تالف" in g.locator("#queue .up-row-status").nth(1).inner_text())
    g.set_input_files("#file", blank); ok("الفارغ يُرفض", settled(g, 2, "فارغة"))
    g.set_input_files("#file", pptx("Lecture 4 - Immunity.pptx", ["Innate immunity page 1", "Innate immunity page 2"]))
    ok("PowerPoint ينتظر موافقة الرافع", settled(g, 3, "اضغط"))
    ok("لا يُرسل شيء إلى Drive قبل الضغط", not any(x.startswith("POST") for x in seen))
    row = g.locator("#queue .up-row").nth(3); row.locator("button", has_text="حوّل").click()
    ok("بعد التحويل تلزم المراجعة", settled(g, 3, "راجع الصفحات"))
    ok("النسخة المؤقتة تُحذف من Drive", "DELETE drive/v3/files/f1" in seen)
    row.locator("button", has_text="راجع").click(); g.wait_for_selector(".cv-dlg canvas")
    g.locator(".cv-dlg button", has_text="الصفحات سليمة").click(); ok("بعد المراجعة يصير جاهزاً", settled(g, 3, "روجعت"))
    g.set_input_files("#file", pptx("Lecture 5 - More.pptx", ["page 1", "page 2", "page 3"])); ok("صفحات أقل من الشرائح: مرفوض", settled(g, 4, "ناقصة"))
    g.click("#send"); g.wait_for_function("document.querySelectorAll('#queue .up-row').length === 3", timeout=30000)
    ok("رُفع السليمان فقط عبر فحص الخادم", "تم رفع 2" in g.inner_text("#formMsg"))
    g.context.close()

    # صفحة الرفع المبسّطة
    g, google = page("/contribute.html?subject=13", False); g.wait_for_selector("#form", state="visible"); g.wait_for_function("document.getElementById('s').value === '13'")
    g.set_input_files("#f", blank); g.wait_for_function("/فارغة/.test(document.getElementById('prep').textContent)")
    g.fill("#ti", "صور"); g.fill("#n", "7"); g.click("#go"); ok("المبسطة: الفارغ لا يُرفع", "انتظر" in g.inner_text("#msg"))
    g.set_input_files("#f", pics); g.wait_for_function("/سليم: 2/.test(document.getElementById('prep').textContent)")
    g.click("#go"); g.wait_for_selector(".ct-msg.ok"); ok("المبسطة: الصور تُرفع PDF", g.input_value("#n") == "8")
    g.context.close()
    ok("بلا أخطاء JavaScript " + str(errs), not errs)
    b.close()
finally:
    S.kill()
print("ALL OK" if not fails else "FAILED %d" % len(fails))
raise SystemExit(1 if fails else 0)
