"""فحص متصفح: دردشة المجموعة والرسائل الخاصة على /api الحقيقية بقاعدة في الذاكرة، بحسابين يتراسلان فعلاً.
التشغيل: python3 -I tests/browser/messenger.py [مجلد الصور]    (المنفذ 8842)"""
import json, os, subprocess, sys, urllib.error, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = "8842"; B = "http://127.0.0.1:" + PORT; SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
PHOTO = os.path.join(HERE, "../../site/assets/icon-192.png")
srv = subprocess.Popen(["node", "--no-warnings", os.path.join(HERE, "messenger_server.mjs"), PORT], stdout=subprocess.PIPE, text=True); srv.stdout.readline()
fails, errs, n = [], [], 0
def ok(name, cond):
    global n; n += 1; print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)
def ck(u): return "%064x" % u
def api(u, path, body=None):
    r = urllib.request.Request(B + "/api/" + path, None if body is None else json.dumps(body).encode(), {"content-type": "application/json", "cookie": "ms_session=" + ck(u), "origin": B})
    try: return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return json.load(e)
def seen(g, sel, ms=7000):
    try: g.wait_for_selector(sel, timeout=ms); return True
    except Exception: return False
def gone(g, sel, ms=15000):
    try: g.wait_for_selector(sel, state="detached", timeout=ms); return True
    except Exception: return False
def shot(g, name):
    if SHOTS: g.wait_for_timeout(350); g.screenshot(path=os.path.join(SHOTS, name + ".png"))
def fits(g): return g.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
SMALL = """() => [...document.querySelectorAll('button,a[href],input:not([type=checkbox]),textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0' && !e.closest('.notice,.msg-text,.visually-hidden,.message,[hidden]') && !e.classList.contains('visually-hidden') && (r.height < 43.5 || r.width < 40); }).map(e => (e.id || e.className) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
    def page(u, url="group-chat.html", w=390, lang="ar", theme="light", h=844):
        c = b.new_context(viewport={"width": w, "height": h}, service_workers="block", locale="ar", permissions=["microphone", "clipboard-read", "clipboard-write"])
        if u: c.add_cookies([{"name": "ms_session", "value": ck(u), "url": B}])
        c.add_init_script("localStorage.setItem('ms.lang','\"%s\"');localStorage.setItem('ms.theme','\"%s\"')" % (lang, theme))
        g = c.new_page(); g.reqs = []
        g.on("pageerror", lambda e: errs.append(url + " " + str(e)[:200])); g.on("dialog", lambda d: d.accept("سبب تجريبي"))
        g.on("request", lambda r: "/api/" in r.url and g.reqs.append(r.url))
        g.route("**/*", lambda r: r.continue_() if r.request.url.startswith((B, "blob:", "data:")) else r.abort())
        g.goto(B + "/" + url); return g
    def menu(g, text, item):
        q = g.locator('.message:has-text("%s") .msg-text' % text).last; q.scroll_into_view_if_needed(); g.wait_for_timeout(250); q.click(); m = "#ctx" if "group-chat" in g.url else "#dmCtx"
        g.click('%s button:has-text("%s")' % (m, item))
    # ---------- المجموعة ----------
    a = page(3); ok("group: messages load", seen(a, ".message")); s = page(9, w=1280, theme="dark", h=800); seen(s, ".message")
    ok("group: unread divider before the first unread message", "رسائل غير مقروءة" in a.inner_text("#conversation")); ok("group: phone fits", fits(a)); shot(a, "g-phone")
    s.locator("#messageInput").press_sequentially("مر"); ok("typing shown to the other member", seen(a, "#activeSubtitle:has-text(\"يكتب الآن\")"))
    s.fill("#messageInput", "https://example.com"); s.press("#messageInput", "Enter"); s.fill("#messageInput", "مرحبا <b>علي</b>"); s.press("#messageInput", "Enter")
    ok("message arrives live", seen(a, 'text=مرحبا <b>علي</b>')); ok("text is never HTML", a.locator(".msg-text b").count() == 0)
    ok("link opens safely", "noopener" in (a.locator('.msg-text a[href^="https://example.com"]').get_attribute("rel") or ""))
    ok("read mark reaches the sender", seen(s, '.message:has-text("مرحبا") [aria-label*="شاهدها"]', 13000)) # تصل خلال 10 ثوانٍ: القراءة لا توقظ كل الأعضاء
    a.locator('.message:has-text("مرحبا") .msg-text').last.click(); a.click("#ctx .mx-bar-b >> nth=1"); ok("reaction reaches the other member", seen(s, '.message:has-text("مرحبا") .mx-rx-b'))
    menu(a, "مرحبا", "رد"); a.fill("#messageInput", "رد على الرسالة"); a.click("#sendBtn"); ok("reply shows the quoted message", seen(s, '.message:has-text("رد على الرسالة"):has-text("سارة أحمد")'))
    menu(a, "رد على الرسالة", "تعديل"); a.fill("#messageInput", "رد معدّل"); a.click("#sendBtn"); ok("edit reaches the other member", seen(s, '.message:has-text("رد معدّل"):has-text("مُعدَّلة")'))
    a.fill("#messageInput", "@سار"); ok("mention suggestions", seen(a, ".mx-at-b")); shot(a, "g-mention"); a.click(".mx-at-b >> nth=0"); a.locator("#messageInput").press_sequentially("انتبه"); a.click("#sendBtn")
    ok("mention sent with the member name", seen(s, '.message:has-text("@سارة أحمد"):has-text("انتبه")'))
    # تصويت
    a.click("#attachBtn"); a.click('#sheetList .sheet-row:has-text("إنشاء تصويت")'); a.fill(".mx-pf textarea", "متى نراجع؟"); i = a.locator(".mx-pf-o input"); i.nth(0).fill("الخميس"); i.nth(1).fill("السبت"); shot(a, "g-pollform"); a.click(".mx-pf .mx-comp-go")
    ok("poll arrives", seen(s, '.mx-poll:has-text("متى نراجع؟")')); s.locator(".mx-poll-o").nth(0).click(); ok("vote is counted; shares stay hidden until you vote", seen(a, '.mx-poll:has-text("عدد المصوّتين: 1")') and "%" not in a.inner_text(".mx-poll") and seen(s, '.mx-poll:has-text("100%")')); shot(s, "g-poll-dark")
    # صور
    a.click("#attachBtn")
    with a.expect_file_chooser() as fc: a.click('#sheetList .sheet-row:has-text("صورة")')
    fc.value.set_files([PHOTO, PHOTO]); ok("photo preview with caption", seen(a, ".mx-comp-cap")); a.fill(".mx-comp-cap", "صورة السبورة"); shot(a, "g-compose"); a.click(".mx-comp-go >> nth=-1")
    ok("photos arrive", seen(s, ".message .mx-photo img", 12000)); s.wait_for_timeout(1500); ok("both photos are readable images", s.evaluate("[...document.querySelectorAll('.message .mx-photo img')].filter(i=>i.naturalWidth>0).length") == 2)
    s.locator(".mx-photo").first.click(); ok("photo viewer", seen(s, ".mx-view")); shot(s, "g-view"); s.keyboard.press("Escape"); s.wait_for_timeout(300); ok("viewer closes with Escape", s.locator(".mx-view:visible").count() == 0)
    # صوت
    a.click("#micBtn"); ok("recording bar", seen(a, ".mx-rec")); a.wait_for_timeout(1800); shot(a, "g-rec"); a.click(".mx-rec-go"); ok("voice message arrives", seen(s, ".message .mx-voice", 12000)); shot(a, "g-media")
    # ملف من جهازك
    pdf = {"name": "ملزمة.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4" + b" " * 3000}
    a.click("#attachBtn")
    with a.expect_file_chooser() as fc: a.click('#sheetList .sheet-row:has-text("ملف من جهازك")')
    fc.value.set_files(pdf); ok("file preview", seen(a, ".mx-comp .mx-file")); a.click(".mx-comp-go >> nth=-1"); ok("file arrives in the group", seen(s, '.message .mx-file:has-text("ملزمة.pdf")', 12000)); shot(s, "g-file")
    a.click("#findBtn"); a.fill("#findBar input", "المختبر القديم"); ok("search finds an old message", seen(a, ".mx-find-b")); shot(a, "g-find"); a.click(".mx-find-b"); ok("jump to a result outside the loaded page", seen(a, '.message:has-text("موعد المختبر القديم")'))
    a.keyboard.press("Escape"); r = page(6, theme="dark"); seen(r, ".message"); menu(r, "مرحبا", "تثبيت"); ok("pinned bar for members", seen(s, "#pinBar:not([hidden]) .mx-pin-b")); shot(r, "g-pin")
    ok("a student has no pin action", (s.locator('.message:has-text("مرحبا") .msg-text').last.click(), s.locator('#ctx button:has-text("تثبيت")').count())[1] == 0); s.keyboard.press("Escape")
    menu(s, "مرحبا", "إعادة توجيه"); ok("forward list", seen(s, ".mx-sheet-row")); s.fill(".mx-sheet input", "زينب"); s.click('.mx-sheet-row:has-text("زينب كريم")'); s.wait_for_timeout(700)
    t = api(6, "dm/threads"); ok("forward reached the private chat", t["items"][0]["peer"]["id"] == 9 and t["items"][0]["unread"] == 1)
    ok("unread counter for the menu badge", api(6, "msg/unread")["dm"] == 1)
    menu(s, "انتبه", "إبلاغ"); s.wait_for_timeout(500); ok("report reaches the stage representative", len(api(6, "group-chat/manage?room_id=1&kind=reports")["items"]) == 1)
    menu(a, "رد معدّل", "حذف للجميع"); s.wait_for_timeout(2500); ok("deleted for everyone", s.locator('.message:has-text("رد معدّل")').count() == 0)
    menu(a, "انتبه", "حذف من عندي"); a.wait_for_timeout(600); ok("deleted for me only", a.locator('.message:has-text("انتبه")').count() == 0 and s.locator('.message:has-text("انتبه")').count() == 1)
    a.fill("#messageInput", "مسودة لم ترسل"); a.wait_for_timeout(500); a.reload(); seen(a, ".message"); a.wait_for_timeout(500); ok("draft survives an update or reload", a.input_value("#messageInput") == "مسودة لم ترسل"); a.fill("#messageInput", "")
    a.evaluate("document.getElementById('conversation').scrollTop = 0"); ok("older history loads", seen(a, '.message:has-text("رسالة سابقة رقم 12")'))
    x = page(5); x.wait_for_timeout(900); ok("another department sees none of this", x.locator(".message").count() == 0 and "هندسة الحاسوب — المرحلة 1" not in x.inner_text("#roomList"))
    # ---------- الخاص ----------
    d = page(3, "dm.html?u=9", w=1280, lang="en", h=800); seen(d, '#dmTitle:has-text("سارة")'); e = page(9, "dm.html", theme="dark"); seen(e, ".dm-row")
    d.fill("#msg", "Hi Sara"); d.press("#msg", "Enter"); ok("dm: list updates live with an unread badge", seen(e, '.dm-row:has-text("Hi Sara") .unread')); shot(e, "d-list-dark")
    e.click('.dm-row:has-text("Hi Sara")'); ok("dm: thread opens", seen(e, '#log .message:has-text("Hi Sara")')); ok("dm: seen mark", seen(d, '#log .message:has-text("Hi Sara") [aria-label="Seen"]'))
    e.locator("#msg").press_sequentially("هل"); ok("dm: typing", seen(d, '#dmSub:has-text("typing")')); e.fill("#msg", "أهلاً علي"); e.click("#send"); ok("dm: answer arrives", seen(d, '#log .message:has-text("أهلاً علي")'))
    menu(d, "أهلاً علي", "Reply"); d.fill("#msg", "quoted"); d.press("#msg", "Enter"); ok("dm: reply quote", seen(e, '.message:has-text("quoted"):has-text("أهلاً علي")'))
    menu(d, "quoted", "Edit"); d.fill("#msg", "edited text"); d.press("#msg", "Enter"); ok("dm: edit", seen(e, '.message:has-text("edited text")'))
    d.locator('#log .message:has-text("أهلاً علي") .msg-text').first.click(); d.click("#dmCtx .mx-bar-b >> nth=0"); ok("dm: reaction", seen(e, "#log .mx-rx-b"))
    with d.expect_file_chooser() as fc: d.click("#dmPhoto")
    fc.value.set_files(PHOTO); seen(d, ".mx-comp"); d.click(".mx-comp-go >> nth=-1"); ok("dm: photo", seen(e, "#log .mx-photo img", 12000)); shot(d, "d-desktop-en"); shot(e, "d-thread-dark")
    # فيديو (يسجَّل في المتصفح نفسه) وملف في الخاص
    clip = d.evaluate("""async () => { const c = document.createElement('canvas'); c.width = 160; c.height = 120; const g = c.getContext('2d'); const r = new MediaRecorder(c.captureStream(15), {mimeType:'video/webm'}); const parts = []; r.ondataavailable = e => parts.push(e.data); r.start(); for (let i = 0; i < 12; i++) { g.fillStyle = 'hsl(' + i * 30 + ',70%,50%)'; g.fillRect(0, 0, 160, 120); await new Promise(f => setTimeout(f, 80)); } await new Promise(f => { r.onstop = f; r.stop(); }); return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer())); }""")
    with d.expect_file_chooser() as fc: d.click("#dmPhoto")
    fc.value.set_files({"name": "clip.webm", "mimeType": "video/webm", "buffer": bytes(clip)}); ok("dm: video preview", seen(d, ".mx-comp-video")); d.click(".mx-comp-go >> nth=-1"); ok("dm: video arrives", seen(e, "#log .mx-video", 12000))
    with d.expect_file_chooser() as fc: d.click("#dmPhoto")
    fc.value.set_files(pdf); seen(d, ".mx-comp"); d.click(".mx-comp-go >> nth=-1"); ok("dm: file arrives", seen(e, '#log .mx-file:has-text("ملزمة.pdf")', 12000)); shot(e, "d-media"); shot(d, "d-media-en")
    e.locator("#log .mx-video").last.click(); ok("dm: video player opens", seen(e, ".mx-view video")); e.keyboard.press("Escape")
    # مكالمة مرئية ثم صوتية بين الحسابين
    for u in (d, e): u.context.grant_permissions(["camera", "microphone"])
    d.click("#videoCallBtn"); ok("call: caller screen", seen(d, ".mx-call")); ok("call: the other side rings", seen(e, ".mx-call-b.is-yes", 15000)); shot(e, "c-ring")
    e.click(".mx-call-b.is-yes"); ok("call: connects with media", seen(d, ".mx-call.is-live", 30000) and seen(e, ".mx-call.is-live", 30000)); d.wait_for_timeout(1500); shot(d, "c-live")
    d.click(".mx-call-b.is-end"); ok("call: hang up closes both sides", gone(d, ".mx-call") and gone(e, ".mx-call"))
    d.click("#callBtn"); ok("voice call: rings", seen(e, ".mx-call-b.is-yes", 15000)); e.click(".mx-call-b.is-end"); ok("voice call: decline reaches the caller", gone(d, ".mx-call"))
    menu(d, "Hi Sara", "Pin"); ok("dm: pinned message", seen(e, "#pinBar:not([hidden]) .mx-pin-b"))
    d.click("#findBtn"); d.fill("#findBar input", "Hi Sa"); ok("dm: search", seen(d, ".mx-find-b")); d.keyboard.press("Escape")
    menu(e, "Hi Sara", "إبلاغ"); e.wait_for_timeout(500)
    ad = page(1, "group-chat-admin.html?view=dm", w=820); ok("dm: report reaches the general admin", seen(ad, '#dmReportList li:has-text("Hi Sara")') and ad.locator("#dmReportList > li").count() == 1); shot(ad, "admin-dm"); ok("admin page fits", fits(ad))
    ad.click('#dmReportList button:has-text("لا مخالفة")'); ok("report closes", seen(ad, '#dmReportList:has-text("لا توجد بلاغات تنتظر")'))
    no = page(6, "group-chat-admin.html?view=dm"); no.wait_for_timeout(700); ok("a representative cannot review private reports", "للمشرف العام فقط" in no.inner_text("#manageStatus"))
    ra = page(6, "group-chat-admin.html?stage_id=11&room=1"); seen(ra, "#manageContent:not([hidden])"); ra.click('[data-kind="reports"]'); ok("representative reviews the group report", seen(ra, '#manageList:has-text("انتبه")'))
    e.click("#dmBack"); ok("dm: back returns to the list", seen(e, ".dm-row"))
    d.click("#dmMenuBtn"); d.click("#dmBlock"); d.wait_for_timeout(600); ok("dm: blocking hides the call buttons", not d.is_visible("#callBtn") and not d.is_visible("#videoCallBtn")); ok("dm: blocking hides the composer", not d.is_visible("#form") and d.is_visible("#dmBlocked")); ok("dm: a blocked account cannot send", api(9, "dm/send", {"peer": 3, "body": "س"})["ok"] is False)
    # مشاركة محاضرة من صفحة أخرى (كما تفعل course.html)
    c = page(9, "privacy.html"); c.add_style_tag(url="css/msgx.css?v=1"); c.add_script_tag(url="js/msgx.js?v=1"); c.evaluate("MsgX.forward({share:{type:'file',title:'المحاضرة 1',sub:'البرمجة',href:'course.html?id=s13&dept=1#lec-1'}}, () => {})")
    seen(c, ".mx-sheet-row"); shot(c, "share"); c.click('.mx-sheet-row >> nth=0'); ok("shared lecture card in the group", seen(s, '.att-card:has-text("المحاضرة 1")'))
    # ---------- المقاسات واللغات ----------
    for w, h in ((390, 844), (820, 1100), (1280, 800)):
        for lang, theme in (("ar", "light"), ("en", "dark")):
            for u, url, sel in ((6, "group-chat.html", ".message"), (6, "dm.html?u=9", "#log .message")):
                g = page(u, url, w, lang, theme, h); seen(g, sel); g.wait_for_timeout(300); tag = "%s %d %s %s" % (url.split(".")[0], w, lang, theme)
                small = g.evaluate(SMALL); ok(tag + " fits, direction, touch targets " + ("" if not small else str(small)), fits(g) and g.evaluate("document.documentElement.dir") == ("ltr" if lang == "en" else "rtl") and not small); shot(g, "size-" + tag.replace(" ", "-")); g.context.close()
    # لوحة المفاتيح: الحقل يبقى ظاهراً فوقها
    a.set_viewport_size({"width": 390, "height": 480}); a.wait_for_timeout(400); bx = a.locator("#sendForm").bounding_box(); ok("composer stays visible when the keyboard opens", bx["y"] + bx["height"] <= 481)
    # الكلفة: الانتظار الطويل لا يتكرر بلا سبب، ويتوقف عند إخفاء الصفحة
    a.reqs.clear(); a.wait_for_timeout(20000); w = [u for u in a.reqs if "msg/wait" in u]; print("requests in 20 idle seconds:", len(a.reqs), "wait:", len(w)); ok("long poll stays under 5 requests per 20 seconds", len(a.reqs) <= 5)
    a.evaluate("Object.defineProperty(document,'hidden',{get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); a.wait_for_timeout(1500); a.reqs.clear(); a.wait_for_timeout(8000); ok("no requests while hidden", len(a.reqs) == 0)
    z = page(None, "group-chat.html"); z.wait_for_timeout(700); ok("signed-out visitor gets a sign-in link", z.locator('#authBanner a[href*="login.html"]').count() == 1); z = page(None, "dm.html"); z.wait_for_timeout(700); ok("dm signed-out link", z.locator('#dmNote a[href*="login.html"]').count() == 1)
    z = page(3, "dm.html"); z.route("**/api/dm/threads*", lambda r: r.fulfill(status=503, content_type="application/json", body='{"ok":false,"error":"unavailable"}')); z.reload(); ok("load failure offers retry", seen(z, '#dmList button:has-text("إعادة المحاولة")'))
    ok("no page errors " + str(errs[:3]), not errs)
finally: srv.kill()
print("%d/%d" % (n - len(fails), n)); sys.exit(1 if fails else 0)
