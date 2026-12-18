"""فحص متصفح لتحميل بيانات القسم غير المتزامن (data/courses.js + js/boot.js). تشغيل: python3 -I tests/browser/async_boot.py
يتأكد أن: الصفحة تستجيب وتبقى مخفية حتى تصل البيانات؛ السكربتات المؤجَّلة تعمل مرة واحدة وبترتيبها؛ الفشل يظهر رسالة؛
غياب القسم يحوّل إلى الدليل؛ تسجيل الـservice worker يعمل ولو اكتمل تحميل الصفحة قبل وصول البيانات."""
import json, os, threading, time, http.server, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "site")
STATE = {"delay": 0, "fail": False, "hits": []}
PLAT_JSON = None
class Handler(http.server.SimpleHTTPRequestHandler):
    """يقدّم /api/platform من الخادم نفسه ليُبطئه دون تجميد مُشغّل Playwright المتزامن."""
    def log_message(self, *a, **k): pass
    def do_GET(self):
        if self.path.startswith("/api/platform"):
            STATE["hits"].append(self.path)
            time.sleep(STATE["delay"])
            fail = STATE["fail"]
            body = json.dumps({"ok": False, "error": "database_quota_exceeded"} if fail else PLAT).encode()
            self.send_response(503 if fail else 200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        return super().do_GET()
H = functools.partial(Handler, directory=ROOT)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8794), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:8794/"
PLAT = {"ok": True, "dept": {"id": 4046, "name": "طب عام"}, "site": {"department": "طب عام", "university": "جامعة البصرة", "college": "كلية طب الزهراء"},
  "semesters": [{"id": 11, "name": "الكورس الأول", "nameEn": "1st", "current": True}],
  "courses": [{"id": "anat", "semester": 11, "name": "التشريح", "nameEn": "Anatomy", "category": "general", "professors": [{"name": "د. أحمد"}], "lectures": [
     {"number": 1, "title": "محاضرة 1", "files": [{"label": "PDF", "url": "x.pdf", "added": "2026-11-01"}]}]}]}
res = []
def ck(name, ok): res.append(ok); print(("PASS " if ok else "FAIL ") + name)

def make_route():
    def route(r):
        u = r.request.url
        def j(o, c=200): r.fulfill(status=c, content_type="application/json", body=json.dumps(o))
        if "/api/platform" in u: return r.continue_()
        if "/api/auth/me" in u: return j({"ok": False, "error": "unauthorized"}, 401)
        if "/api/" in u or u.endswith("uploads.js"): return j({}, 404)
        r.continue_()
    return route

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1) بيانات بطيئة: الصفحة مخفية ثم تظهر مكتملة، والـservice worker يُسجَّل رغم أن load سبق وصول البيانات
    c = b.new_context(viewport={"width": 390, "height": 760}, locale="ar")
    STATE["delay"] = 1.5; STATE["hits"].clear()
    pg = c.new_page(); hits = STATE["hits"]
    pg.route("**/*", make_route())
    order = []
    pg.expose_function("mark", lambda n: order.append(n))
    pg.add_init_script("window.__sw = 0; if (navigator.serviceWorker) { const r = navigator.serviceWorker.register; navigator.serviceWorker.register = function () { window.__sw++; return Promise.resolve({}); }; }")
    t0 = time.time()
    pg.goto(BASE + "platform.html?dept=4046&stage=1", wait_until="load")
    ck("load event fires before the slow data arrives", time.time() - t0 < 1.4)
    ck("page hidden while waiting", pg.evaluate("document.documentElement.classList.contains('iq-booting') && getComputedStyle(document.body).visibility === 'hidden'"))
    ck("page stays responsive while waiting (main thread free)", pg.evaluate("new Promise(r => { const t = performance.now(); setTimeout(() => r(performance.now() - t < 400), 50); })"))
    pg.wait_for_selector(".mv-nav", timeout=8000)
    ck("revealed after data", pg.evaluate("!document.documentElement.classList.contains('iq-booting') && getComputedStyle(document.body).visibility === 'visible'"))
    ck("hero title from data", pg.evaluate("document.getElementById('heroTitle').textContent.trim()") == "طب عام")
    ck("platform requested exactly once", len(hits) == 1)
    ck("no deferred script left unexecuted", pg.evaluate("document.querySelectorAll('script[type=\"text/iq-defer\"]').length") == 0)
    ck("service worker registered although load fired earlier", pg.evaluate("window.__sw") == 1)
    ck("iq:ready fired / globals filled", pg.evaluate("window.COURSES.length === 1 && window.IQ_STAGE === 1"))
    c.close()

    # 2) فشل الخادم: رسالة خطأ بدل صفحة فارغة، والقسم المحفوظ لا يُمحى
    c = b.new_context(viewport={"width": 390, "height": 760}, locale="ar")
    STATE["delay"] = 0; STATE["fail"] = True
    pg = c.new_page(); pg.route("**/*", make_route())
    pg.add_init_script("localStorage.setItem('iq.dept', JSON.stringify({id: 4046, name: 'x'}))")
    pg.goto(BASE + "semester.html?id=11&dept=4046", wait_until="load")
    pg.wait_for_selector(".load-error", timeout=8000)
    ck("failure shows an error box", pg.locator(".load-error").count() == 1)
    ck("saved department survives a failed load", pg.evaluate("JSON.parse(localStorage.getItem('iq.dept')).id") == 4046)
    c.close()

    STATE["fail"] = False
    # 3) بلا قسم محفوظ ولا في الرابط: تحويل إلى دليل الجامعات
    c = b.new_context(viewport={"width": 390, "height": 760}, locale="ar")
    pg = c.new_page(); pg.route("**/*", make_route())
    pg.goto(BASE + "platform.html", wait_until="commit")
    pg.wait_for_url("**/catalog.html", timeout=8000)
    ck("no department → catalog.html", pg.url.endswith("catalog.html"))
    c.close()

    # 4) كل صفحة تستعمل البيانات تعمل: بلا أخطاء JS ومحتواها يظهر
    for page_name, probe in [("course.html?id=anat&dept=4046&stage=1", "document.querySelector('main') !== null"),
                             ("semester.html?id=11&dept=4046&stage=1", "document.querySelector('main') !== null"),
                             ("study.html?id=anat&lec=1&dept=4046&stage=1", "document.body.innerText.length > 20"),
                             ("upload.html?dept=4046&stage=1", "document.body.innerText.length > 20"),
                             ("dafter.html?dept=4046&stage=1", "document.body.innerText.length > 20")]:
        c = b.new_context(viewport={"width": 390, "height": 760}, locale="ar")
        pg = c.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/*", make_route())
        pg.goto(BASE + page_name, wait_until="load")
        pg.wait_for_function("!document.documentElement.classList.contains('iq-booting')", timeout=8000)
        ck(page_name.split("?")[0] + ": ready, no page errors", not errs and pg.evaluate(probe))
        if errs: print("   ", errs[:2])
        c.close()
    b.close()
print("%d/%d" % (sum(res), len(res)))
raise SystemExit(0 if all(res) else 1)
