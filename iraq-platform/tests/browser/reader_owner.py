"""في الإنتاج يختم functions/_middleware.js صفحتي pdf-notes.html وdafter.html بصاحب الجلسة
(data-reader-owner: رقم الحساب أو guest)، وreader-storage.js يرفض فتح القارئ بلا ختم (فشل مغلق).
خادم الفحص ملفات ثابتة بلا middleware، فهذه الدالة تختم الصفحة كما يفعل الخادم الحقيقي."""
from urllib.parse import urlsplit

READER_PAGES = ("/pdf-notes.html", "/dafter.html")

def is_reader_page(url):
    return urlsplit(url).path in READER_PAGES

def fulfill_stamped(route, owner):
    """owner: رقم الحساب كنص (مثل "7") أو "guest"، كما في functions/_middleware.js."""
    resp = route.fetch()
    html = resp.text()
    assert html.startswith("<!doctype html><html "), "unexpected reader page shape"
    route.fulfill(response=resp, body=html.replace("<html ", '<html data-reader-owner="%s" ' % owner, 1))
