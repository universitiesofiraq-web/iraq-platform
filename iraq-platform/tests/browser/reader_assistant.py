"""لوحة المساعد داخل القارئ — python3 -I tests/browser/reader_assistant.py [مجلد صور]
مدخل واحد، اللوحة لا تُحمَّل قبل الضغط، جسر IqReaderAssistant بحقوله، الرجوع إلى المرشد السابق، وعدم فهرسة الملفات الخاصة.
اللوحة هنا هي صفحة assistant.html الحقيقية؛ الوهمي هو رد الخادم وحده (وفحص الصفحة مستقلة: assistant.py)."""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else None
PORT = 8816; B = "http://127.0.0.1:%d/" % PORT; ID = "0" * 32
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 3/Kids[3 0 R 4 0 R 5 0 R]>>endobj\n" + b"".join(b"%d 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\n" % n for n in (3, 4, 5)) + b"trailer<</Size 6/Root 1 0 R>>\n%%EOF"
ME = {"ok": True, "ready": True, "vision": True, "name": "نور", "quota": {"limit": 50, "used": 0, "remaining": 50}, "knows": 1, "mistakes": 0, "medical": False, "stage": {"department": "الهندسة المدنية", "number": 2, "departmentId": 1},
  "subjects": [{"id": "s1", "name": "ميكانيك الموائع", "en": "Fluids"}], "files": [{"id": "00000001-0000-4000-8000-000000000000", "course": "s1", "number": 3, "title": "معادلة برنولي", "type": "lecture"}]}
def reply(r, asked):
    u = r.request.url
    if "/assistant/me" in u: return r.fulfill(status=200, content_type="application/json", body=json.dumps(ME))
    if "/assistant/ask" in u:
        asked.append(json.loads(r.request.post_data)); return r.fulfill(status=200, content_type="text/event-stream", body="data: " + json.dumps({"d": "هذه صفحة عن الجريان."}) + "\n\ndata: " + json.dumps({"done": True, "conversation": "11111111-1111-4111-8111-111111111111"}) + "\n\n")
    r.fulfill(status=200, content_type="application/json", body='{"ok":true,"items":[]}')
res = []
def ck(name, ok, info=""): res.append(bool(ok)); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "reader_server.mjs"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h, theme in ((390, 844, "light"), (820, 1180, "light"), (1280, 860, "dark")):
            c = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=w < 1000, service_workers="block"); c.set_default_timeout(15000); c.add_cookies([{"name": "t_user", "value": "2", "url": B}])
            c.add_init_script("localStorage.setItem('ms.theme','\"%s\"')" % theme); state = {"ok": True}; seen = []
            c.route("**/assistant.html*", lambda r: r.fulfill(status=200, content_type="text/html", body="<!doctype html><title>x</title>") if not state["ok"] else r.fallback()); asked = []
            c.route("**/api/assistant/**", lambda r: reply(r, asked))
            c.route("**/api/file/**", lambda r: r.fulfill(status=200, content_type="application/pdf", body=PDF)); c.route("**/api/mine/file/**", lambda r: r.fulfill(status=200, content_type="application/pdf", body=PDF))
            c.route("**/api/study-assistant/**", lambda r: (seen.append(r.request.url), r.fulfill(status=200, content_type="application/json", body='{"ok":true,"items":[],"documents":[]}')))
            g = c.new_page(); errs = []; g.on("pageerror", lambda e: errs.append(str(e)[:200]))
            url = "pdf-notes.html?file=api/file/00000001-0000-4000-8000-000000000000"
            g.goto(B + url); g.wait_for_selector(".sab-fab"); g.wait_for_function("window.MedixaStudio && MedixaStudio.assistant && document.querySelectorAll('section.page').length === 3"); g.wait_for_timeout(1200)
            ck("%d: one AI button, nothing loaded before it is pressed" % w, g.locator(".sab-fab").count() == 1 and g.locator("#st-ai-btn, iframe[src*=assistant]").count() == 0)
            y = g.evaluate("scrollY"); g.click(".sab-fab"); f = g.frame_locator("#st-ai iframe"); f.locator(".ai-input").wait_for(); g.wait_for_timeout(500)
            i = g.evaluate("(() => { const h = IqReaderAssistant; return {keys: Object.keys(h).sort().join(), file: h.file, title: h.title, page: h.page(), pages: h.doc().numPages, back: h.back}; })()")
            ck("%d: the bridge has the agreed fields" % w, i["keys"] == "back,doc,file,page,save,title" and i["file"].startswith("api/file/") and i["page"] == 1 and i["pages"] == 3 and i["back"] == url and "Slides" in i["title"], i)
            f.locator(".ai-input").fill("اشرح الصفحة التي أمامي"); f.locator(".ai-send").click(); f.get_by_text("هذه صفحة عن الجريان").wait_for()
            ck("%d: a question about the page in front goes with the subject, and the open document is not downloaded twice" % w, asked and asked[0]["courseName"] == "ميكانيك الموائع" and (asked[0].get("image") or asked[0].get("pages")), asked and {k: str(v)[:60] for k, v in asked[0].items()})
            ck("%d: the panel has no overflow and links open outside it" % w, f.locator("html").evaluate("e => e.scrollWidth <= innerWidth && document.baseURI && document.querySelector('base').target === '_top'"))
            ck("%d: saves a card and a question through the reader's store" % w, g.evaluate("IqReaderAssistant.save('cards', [{q:'س', a:'ج', page:2}]) !== false && IqReaderAssistant.save('quiz', [{q:'س', options:['أ','ب','ج','د'], correct:1, page:1}]) !== false"))
            o = g.evaluate("(() => { const r = document.getElementById('st-ai').getBoundingClientRect(); return [r.left, innerWidth - r.right, r.top, innerHeight - r.bottom, r.width]; })()"); ck("%d: the panel fits%s" % (w, " beside the page" if w >= 700 else ""), min(o[:4]) >= -1 and (w < 700 or o[4] < w / 2), o)
            ck("%d: same light as the reader" % w, g.evaluate("document.querySelector('#st-ai iframe').contentDocument.documentElement.dataset.theme") == theme); OUT and g.screenshot(path=os.path.join(OUT, "ai-%d.png" % w))
            g.click("#st-ai .ai-x"); ck("%d: closes in the same place and the button returns" % w, g.locator("#st-ai").is_hidden() and g.locator(".sab-fab").is_visible() and g.evaluate("scrollY") == y)
            g.click(".sab-fab"); ck("%d: the conversation is kept" % w, g.locator("#st-ai iframe").count() == 1 and f.get_by_text("هذه صفحة عن الجريان").count() == 1); g.click("#st-ai .ai-old"); g.wait_for_timeout(500); ck("%d: the earlier guide is still there" % w, g.locator("#st-ai").is_hidden() and g.locator(".ag-root").is_visible())
            # الصفحة غير موجودة: المرشد نفسه بدل لوحة فارغة
            state["ok"] = False; g.goto(B + url); g.wait_for_function("window.MedixaStudio && MedixaStudio.assistant && document.querySelector('.sab-fab')"); g.wait_for_timeout(600); g.click(".sab-fab"); g.wait_for_selector(".ag-root"); ck("%d: without the assistant page the guide opens instead" % w, g.locator("#st-ai").count() == 0)
            # ملف خاص ودفتر: لا يُرسل نصهما للفهرسة
            seen.clear(); g.goto(B + "pdf-notes.html?file=api/mine/file/" + ID); g.wait_for_selector("section.page"); g.wait_for_timeout(2500); g.goto(B + "pdf-notes.html?file=notebook:nabc123"); g.wait_for_selector("#pages canvas"); g.wait_for_timeout(2000)
            ck("%d: a private file or notebook is never sent for indexing" % w, not [u for u in seen if "documents/index" in u], seen); ck("%d: a notebook has no file for the assistant" % w, g.evaluate("IqReaderAssistant.file") == "")
            ck("%d: no page errors" % w, not errs, errs[:3]); c.close()
        b.close()
finally: srv.terminate()
print("%d/%d" % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
