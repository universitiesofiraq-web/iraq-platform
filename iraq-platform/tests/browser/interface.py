"""واجهة الطالب المنقولة: صفحة المادة (عارض مدمج، ملاحظات، ملخص، مشاركة، عدة ملفات)، القائمة، الشريط السفلي، والهوية الطبية.
التشغيل: python3 -I tests/browser/interface.py   (يحتاج playwright وchromium)"""
import copy, functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ui_mock  # noqa: E402

SITE = os.path.join(HERE, "..", "..", "site")
PORT = 8883


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
B = "http://127.0.0.1:%d/" % PORT
res = []


def ck(name, ok):
    res.append(bool(ok)); print("PASS" if ok else "FAIL", name)


def make_pdf(n=3):
    objs = ["<</Type/Catalog/Pages 2 0 R>>",
            "<</Type/Pages/Count %d/Kids[%s]>>" % (n, " ".join("%d 0 R" % (3 + 2 * i) for i in range(n)))]
    for i in range(n):
        body = "0.2 0.4 0.8 rg 60 60 200 %d re f" % (100 + 60 * i)
        objs.append("<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents %d 0 R>>" % (4 + 2 * i))
        objs.append("<</Length %d>>\nstream\n%s\nendstream" % (len(body), body))
    out, offs = "%PDF-1.4\n", []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += "%d 0 obj\n%s\nendobj\n" % (i + 1, o)
    x = len(out)
    out += "xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1) + "".join("%010d 00000 n \n" % o for o in offs)
    return (out + "trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(objs) + 1, x)).encode()


PDF = make_pdf()
plat = copy.deepcopy(ui_mock.PLAT)
course = plat["courses"][0]
course["lectures"][0]["files"].append({"label": "Summary", "url": "/api/file/y1", "added": "2026-11-02", "size": 2000})
CID = course["id"]


def page(b, w=390, h=844, role="student", med=False, **kw):
    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block", **kw)
    pg = ctx.new_page(); pg.errs = []; pg.reqs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.on("request", lambda r: pg.reqs.append(r.url))
    mock = ui_mock.route_for(role)
    ctx.route("**/*", lambda r: mock(r, []))
    js = lambda r, d, s=200: r.fulfill(status=s, content_type="application/json", body=json.dumps(d, ensure_ascii=False))
    ctx.route("**/api/platform*", lambda r: js(r, plat))
    ctx.route("**/api/file/*", lambda r: r.fulfill(status=200, content_type="application/pdf", body=PDF))
    ctx.route("**/api/msg/unread*", lambda r: js(r, {"ok": True, "chat": 3, "dm": 1}))
    ctx.route("**/api/anatomy/access*", lambda r: js(r, {"ok": True} if med else {"ok": False, "error": "medicine_only"}, 200 if med else 403))
    return pg


COURSE = B + "course.html?id=%s&dept=41&stage=2" % CID
with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- صفحة المادة ----------
    for w, h in ((390, 844), (820, 1180), (1280, 800)):
        pg = page(b, w, h)
        pg.goto(COURSE); pg.wait_for_selector(".file-link")
        first = pg.locator("#lec-1")
        ck("%d two files are told apart" % w, first.locator(".file-row").count() >= 2 and "2 / %d" % first.locator(".file-row").count() in first.locator(".file-row").nth(1).inner_text())
        first.locator(".file-peek").first.click()
        pg.wait_for_selector(".viewer-page canvas", timeout=15000)
        ck("%d embedded viewer lists every page" % w, pg.locator(".viewer-page").count() == 3)
        ck("%d first page fits the window" % w, pg.evaluate("(()=>{const c=document.querySelector('.viewer-page').getBoundingClientRect(),b=document.querySelector('.viewer-pages').getBoundingClientRect();return c.width>200 && c.left>=b.left-1 && c.right<=b.right+1})()"))
        ck("%d viewer has no horizontal overflow" % w, pg.evaluate("(()=>{const v=document.getElementById('viewer');return v.scrollWidth<=v.clientWidth+1})()"))
        if os.environ.get("SHOTS"): pg.screenshot(path=os.environ["SHOTS"] + "/v%d.png" % w)
        pg.click("#viewerClose")
        if os.environ.get("SHOTS"): pg.wait_for_timeout(300); pg.screenshot(path=os.environ["SHOTS"] + "/k%d.png" % w)
        ck("%d no page overflow" % w, pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"))
        ck("%d no script errors" % w, not pg.errs) or None
        if pg.errs: print(pg.errs)
        pg.context.close()

    pg = page(b)
    pg.goto(B + "robots.txt")
    owner = str(ui_mock.respond("student", "/api/auth/me", "GET", None)["user"]["id"])
    pg.evaluate("""(o)=>{const abs=location.origin+'/api/file/x1', pre='iq.reader.v2:';
      localStorage.setItem(pre+o+':medixa.study.v1:'+abs, JSON.stringify({cards:[{due:1},{due:9e15}],notes:[{}]}));
      localStorage.setItem(pre+'999:medixa.study.v1:'+location.origin+'/api/file/y1', JSON.stringify({cards:[{},{},{}]}));}""", owner)
    pg.goto(COURSE); pg.wait_for_selector(".file-study")
    ck("study summary of the signed-in student only", pg.locator(".file-study").count() == 1 and "2" in pg.locator(".file-study").inner_text())
    pg.locator("#lec-1 .file-peek").first.click(); pg.fill("#lectureNotes", "مهم للامتحان"); pg.click("#viewerClose")
    ck("notes are stored under the owner", pg.evaluate("(o)=>Object.keys(localStorage).some(k=>k==='iq.reader.v2:'+o+':course.notes')", owner))
    pg.locator("#lec-1 .file-peek").nth(1).click(); ck("notes belong to one file", pg.input_value("#lectureNotes") == ""); pg.click("#viewerClose")
    pg.locator("#lec-1 .file-peek").first.click(); ck("notes return with their file", pg.input_value("#lectureNotes") == "مهم للامتحان"); pg.click("#viewerClose")

    # مشاركة: العقد مع نافذة الدردشة، ثم الرجوع إلى نسخ الرابط بلا ملفها
    pg.context.route("**/js/msgx.js*", lambda r: r.fulfill(content_type="text/javascript", body="window.MsgX={forward:function(o){window.__sh=o.share}}"))
    pg.locator("#lec-1 .share-lec").click(); pg.wait_for_function("window.__sh")
    sh = pg.evaluate("window.__sh")
    ck("share contract", sh["type"] == "file" and sh["href"] == "course.html?id=%s&dept=41#lec-1" % CID and sh["title"])
    pg.context.close()
    pg = page(b, permissions=["clipboard-read", "clipboard-write"])
    pg.context.route("**/js/msgx.js*", lambda r: r.fulfill(status=404, body=""))
    pg.goto(COURSE); pg.wait_for_selector(".share-lec"); pg.wait_for_timeout(400)
    pg.evaluate("navigator.share=undefined"); pg.locator("#lec-1 .share-lec").click()
    pg.wait_for_selector(".toast.show, .toast.is-on, .toast:not(:empty)", timeout=4000)
    ck("share falls back to copying the link", "#lec-1" in pg.evaluate("navigator.clipboard.readText()"))
    pg.evaluate("location.hash='#lec-3'"); pg.wait_for_timeout(200)
    ck("a new hash opens its lecture without reload", pg.evaluate("document.getElementById('lec-3').open"))
    pg.context.close()

    # ---------- الخط المستضاف: ملف متغيّر واحد، ولا طلب إلى Google ----------
    pg = page(b, 1280, 800)
    pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mv-tile")
    ck("no request leaves for Google Fonts", not [u for u in pg.reqs if "googleapis" in u or "gstatic" in u])
    ck("self-hosted Cairo has real weights", pg.evaluate("""async()=>{await document.fonts.load('400 40px Cairo','ا');await document.fonts.load('800 40px Cairo','ا');
      const c=document.createElement('canvas').getContext('2d'), w=n=>{c.font=n+' 40px Cairo';return c.measureText('المواد الدراسية Subjects').width};return w(800)>w(400)+2}"""))
    ck("session asked at most twice per page", len([u for u in pg.reqs if u.endswith("/api/auth/me")]) <= 2)
    pg.context.close()
    pg = page(b, reduced_motion="reduce")
    pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mv-tile")
    ck("reduced motion hides nothing", pg.locator(".mr").count() == 0)
    pg.context.close()

    # ---------- بلا إنترنت: عامل الخدمة الحقيقي ----------
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    mock = ui_mock.route_for("student"); state = {"off": False}
    def net(r):
        u = r.request.url
        if state["off"] or not u.startswith(B): return r.abort()
        if "/api/platform" in u: return r.fulfill(status=200, content_type="application/json", body=json.dumps(plat, ensure_ascii=False))
        if "/api/file/" in u: return r.fulfill(status=200, content_type="application/pdf", headers={"cache-control": "public, max-age=0", "etag": '"1"'}, body=PDF)
        if "/api/" in u: return mock(r, [])
        return r.continue_()
    ctx.route("**/*", net)
    pg = ctx.new_page(); pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mv-tile")
    pg.evaluate("navigator.serviceWorker.ready.then(()=>1)")
    pg.wait_for_function("navigator.serviceWorker.controller")
    pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mv-tile"); pg.goto(COURSE); pg.wait_for_selector(".file-link")
    pg.wait_for_function("(JSON.parse(localStorage.getItem('ms.offlineStat')||'{}').total||0)>0 && JSON.parse(localStorage.getItem('ms.offlineStat')).done===JSON.parse(localStorage.getItem('ms.offlineStat')).total", timeout=20000)
    keys = pg.evaluate("(async()=>{const o=[];for(const n of await caches.keys())for(const r of await (await caches.open(n)).keys())o.push(n+' '+new URL(r.url).pathname);return o})()")
    ck("lecture files are saved in the background", len([k for k in keys if k.startswith("ms-uploads-1 /api/file/")]) >= 5)
    ck("no private API reply is stored", not [k for k in keys if "/api/" in k and "/api/file/" not in k])
    state["off"] = True; ctx.set_offline(True)
    pg.goto(COURSE); pg.wait_for_selector(".file-link", timeout=15000)
    ck("course opens offline with its lectures", pg.locator("details.lecture").count() >= 5)
    ck("offline page keeps its styles", pg.evaluate("getComputedStyle(document.querySelector('.mv-nav')).position") == "fixed")
    pg.locator("#lec-1 .file-peek").first.click(); pg.wait_for_selector("#viewer[open]")
    ck("a saved file answers offline", pg.evaluate("fetch('/api/file/x1').then(r=>r.status)") == 200)
    pg.goto(B + "league.html"); ck("an unsaved page explains itself", "لا يوجد اتصال" in pg.inner_text("body"))
    ctx.close()

    # ---------- الهوية الطبية: للطلاب الذين وافق الخادم عليهم فقط ----------
    MED = ("medical-banner", "lab-card", "brain-pearl", "assets/lab/", "/anatomy/")
    pg = page(b); pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mv-tile"); pg.wait_for_timeout(800)
    loaded = [u for u in pg.reqs if any(m in u for m in MED) and "/api/" not in u]
    ck("other students load no medical file", not loaded)
    ck("other students see the neutral banner", pg.locator("#home .hero-grid").is_visible() and pg.locator(".mm-banner, #speedAnatomyCard").count() == 0)
    ck("other students have no lab link", pg.locator('.sidebar a[href*="anatomy"]:not([hidden])').count() == 0 or not pg.locator('.sidebar a[href*="anatomy"]').first.is_visible())
    pg.reqs.clear(); pg.goto(B + "anatomy/"); pg.wait_for_function("/كلية الطب فقط/.test(document.getElementById('mxLoad').textContent)")
    ck("the lab loads nothing of the game before approval", not [u for u in pg.reqs if "/anatomy/game/" in u or "home.js" in u])
    pg.context.close()
    for w, h in ((390, 844), (1280, 900)):
        pg = page(b, w, h, med=True); pg.goto(B + "platform.html?dept=41&stage=2"); pg.wait_for_selector(".mm-brain-image"); pg.wait_for_selector("#speedAnatomyCard")
        ck("%d medical banner replaces the neutral one" % w, not pg.locator("#home .hero-grid").is_visible() and pg.locator(".mm-cta").is_visible())
        ck("%d medical banner fits" % w, pg.evaluate("(()=>{const c=document.querySelector('.mm-cta').getBoundingClientRect(),h=document.querySelector('.mm-hero').getBoundingClientRect();return c.bottom<=h.bottom && h.left>=0 && h.right<=innerWidth+1 && document.documentElement.scrollWidth<=innerWidth+1})()"))
        pg.locator("#speedAnatomyCard").scroll_into_view_if_needed(); pg.wait_for_selector("#labArt.is-live", timeout=8000)
        ck("%d lab card is alive, no errors" % w, not pg.errs)
        pg.context.close()
    pg = page(b, med=True); pg.context.route("**/api/anatomy/progress*", lambda r: r.fulfill(status=200, content_type="application/json", body='{"snapshot":null,"revision":0}'))
    pg.goto(B + "anatomy/"); pg.wait_for_selector("#mxHome:not([hidden]) .mxh-rg", timeout=60000)
    ck("approved students get the new lab home", pg.locator(".mxh-rg").count() >= 8 and pg.locator("#mxLoad").count() == 0)
    ck("lab asks nobody outside", not [u for u in pg.reqs if not u.startswith(B) and not u.startswith(("data:", "blob:"))])
    pg.context.close()

    b.close()
print("%d/%d" % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
