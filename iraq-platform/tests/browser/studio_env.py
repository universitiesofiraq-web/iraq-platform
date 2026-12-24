# Shared harness for the Study Studio browser tests (Playwright + a small local server + synthetic PDFs). Run with python3 -I.
# The server serves site/ and, like functions/_middleware.js, stamps the reader page with its owner. API: only what the
# reader asks: /api/anatomy/access (cookie t_med=1 = confirmed medicine student) and /api/ai/status; anything else is 404.
import atexit, functools, http.server, json, os, subprocess, sys, tempfile, threading, urllib.parse
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SITE = os.path.join(ROOT, 'site')
FX = tempfile.mkdtemp(prefix='studio-fx-')
PORT_OFFSET = 300 + int(os.environ.get('STUDIO_PORT_OFFSET') or 0)   # away from the other browser checks
subprocess.run(['node', os.path.join(ROOT, 'tests', 'browser', 'make_studio_pdfs.cjs'), FX, os.path.join(SITE, 'vendor', 'pdf-lib', 'pdf-lib.min.js')], check=True, stdout=subprocess.DEVNULL)
SEEN = []                                                             # every path the server was asked for
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.wasm': 'application/wasm', '.js': 'text/javascript'}
    def log_message(self, *a): pass
    def send(self, status, ctype, body):
        self.send_response(status); self.send_header('content-type', ctype); self.send_header('content-length', str(len(body)))
        self.send_header('cache-control', 'no-store'); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path; SEEN.append(path)
        if path.startswith('/api/'):
            med = 't_med=1' in (self.headers.get('cookie') or '')
            if path == '/api/anatomy/access': body, st = ({'ok': True}, 200) if med else ({'ok': False, 'error': 'medicine_only'}, 403)
            elif path == '/api/ai/status': body, st = {'translate': False, 'explain': False, 'signedIn': False}, 200
            else: body, st = {'ok': False, 'error': 'not_found'}, 404
            return self.send(st, 'application/json', json.dumps(body).encode())
        if path in ('/pdf-notes.html', '/pdf-notes'):
            html = open(os.path.join(SITE, 'pdf-notes.html'), encoding='utf-8').read()
            return self.send(200, 'text/html; charset=utf-8', html.replace('<html ', '<html data-reader-owner="guest" ', 1).encode())
        super().do_GET()
    def do_POST(self): self.send(404, 'application/json', b'{"ok":false}')
    do_PUT = do_POST
class Server:
    def __init__(self, port):
        self.s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=SITE))
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
    def kill(self): self.s.shutdown()
    terminate = kill
    def wait(self, *a): pass
def start_server(port): return Server(port)
def reader(base, f): return base + 'pdf-notes.html?file=' + urllib.parse.quote(f, safe='')
def new_context(browser, fixtures, **kw):
    kw.setdefault('service_workers', 'block')
    ctx = browser.new_context(**kw)
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.abort())
    def cdn(r):   # some checks open a second page with pdf.js to read the exported file: the site's own copy answers
        n = r.request.url.split('?')[0].split('/')[-1]; p = os.path.join(SITE, 'vendor', 'pdfjs', n)
        r.fulfill(path=p, content_type='application/javascript') if os.path.isfile(p) else r.abort()
    ctx.route('**/cdnjs.cloudflare.com/**', cdn)
    def serve(name): return lambda r: r.fulfill(path=os.path.join(FX, name), content_type='application/pdf')
    for url, name in fixtures.items(): ctx.route('**/' + url, serve(name))
    return ctx
class Checker:
    def __init__(self, title): self.title = title; self.n = 0; self.fails = []
    def __call__(self, cond, msg):
        self.n += 1
        if not cond: self.fails.append(msg); print('FAIL', msg)
    def done(self):
        print(f"{self.title} {'FAILED' if self.fails else 'OK'}: {self.n} checks"); sys.exit(1 if self.fails else 0)
