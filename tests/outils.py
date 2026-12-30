"""Démarre une copie du QG avec de fausses données, un faux serveur de messagerie et un faux Claude."""
import base64, http.server, json, os, pathlib, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request

RACINE = pathlib.Path(__file__).resolve().parent.parent
PARENT, MALO, DORIS = 'code-parents', 'code-malo', 'code-doris'

def port_libre():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

class FauxMail:
    def __init__(self):
        self.mails = []; self.s = socket.socket(); self.s.bind(('127.0.0.1', 0)); self.s.listen(9); self.port = self.s.getsockname()[1]
        threading.Thread(target=self._boucle, daemon=True).start()
    def _boucle(self):
        while True:
            try: c = self.s.accept()[0]
            except OSError: return
            threading.Thread(target=self._client, args=(c,), daemon=True).start()
    def _client(self, c):
        f = c.makefile('rwb'); dit = lambda x: (f.write(x + b'\r\n'), f.flush()); dit(b'220 test'); data = None
        for l in f:
            if data is not None:
                if l == b'.\r\n': self.mails.append(data); data = None; dit(b'250 ok')
                else: data += l
            elif l.startswith(b'DATA'): data = b''; dit(b'354 go')
            elif l.startswith(b'QUIT'): break
            else: dit(b'250 ok')
        c.close()

class FauxClaude:
    """Répond ce qu'on met dans .reponse et garde les demandes reçues dans .demandes."""
    def __init__(self):
        moi = self; self.demandes = []; self.reponse = {}; self.stop = 'end_turn'; self.code = 200
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def _rend(self, code, j):
                b = json.dumps(j).encode(); self.send_response(code); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
            def do_GET(self):
                bon = self.headers.get('x-api-key') == 'sk-ant-' + 'a' * 30
                self._rend(200 if bon else 401, {'id': 'x'} if bon else {'error': {'message': 'invalid x-api-key'}})
            def do_POST(self):
                moi.demandes.append(json.loads(self.rfile.read(int(self.headers['content-length']))))
                if moi.code != 200: return self._rend(moi.code, {'error': {'message': 'Your credit balance is too low'}})
                self._rend(200, {'stop_reason': moi.stop, 'usage': {'input_tokens': 10, 'output_tokens': 5}, 'content': [{'type': 'text', 'text': json.dumps(moi.reponse)}]})
        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); self.port = self.srv.server_port
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

class Qg:
    def __init__(self, workers=4):
        self.dir = pathlib.Path(tempfile.mkdtemp(prefix='qg-test-')); self.mail = FauxMail(); self.claude = FauxClaude()
        shutil.copytree(RACINE, self.dir / 'site', ignore=shutil.ignore_patterns('.git', '.github', 'tests'))
        self.site = self.dir / 'site'; self.data = self.site / 'data'
        for f in self.data.iterdir():
            if f.name != '.htaccess': shutil.rmtree(f) if f.is_dir() else f.unlink()
        h = lambda c: subprocess.check_output(['php', '-r', 'echo password_hash($argv[1], PASSWORD_BCRYPT, ["cost"=>4]);', c], text=True)
        self.conf = {'parent_hash': h(PARENT), 'kids': [{'name': 'Malo', 'hash': h(MALO)}, {'name': 'Doris', 'hash': h(DORIS)}], 'cron_key': 'c' * 32, 'ical_key': 'i' * 32}
        self.config()
        self.port = port_libre(); self.url = f'http://127.0.0.1:{self.port}/'
        self.env = {**os.environ, 'PHP_CLI_SERVER_WORKERS': str(workers), 'QG_AI_URL': f'http://127.0.0.1:{self.claude.port}'}
        self.log = open(self.dir / 'php.log', 'w')
        self.php = subprocess.Popen(['php', '-S', f'127.0.0.1:{self.port}', '-t', str(self.site)], stdout=self.log, stderr=self.log, env=self.env)
        for _ in range(100):
            try: socket.create_connection(('127.0.0.1', self.port), .2).close(); break
            except OSError: time.sleep(.05)
    def config(self, **k):
        """Complète la configuration (None retire une clé)."""
        f = self.data / 'config.json'; c = json.loads(f.read_text()) if f.exists() else dict(self.conf)
        for a, b in k.items(): c.pop(a, None) if b is None else c.__setitem__(a, b)
        f.write_text(json.dumps(c)); return c
    def avec_mail(self, *adresses, **k):
        self.config(notify_emails=list(adresses), smtp={'host': '127.0.0.1', 'port': self.mail.port, 'secure': 'none', 'user': '', 'pass': '', 'from': 'qg@ex.fr'}, **k)
    def pose(self, doc, data, version=1):
        (self.data / f'{doc}.json').write_text(json.dumps({'version': version, 'data': data, 'updated': '2026-01-01T10:00:00+01:00'}))
    def lis(self, doc): return json.loads((self.data / f'{doc}.json').read_text())
    def client(self, code=None):
        c = Client(self); 
        if code: assert c.post('action=login', {'code': code})[0] == 200
        return c
    def attend_mails(self, n, delai=8):
        fin = time.time() + delai
        while len(self.mail.mails) < n and time.time() < fin: time.sleep(.05)
        time.sleep(.25); return self.mail.mails
    def alertes_php(self):
        self.log.flush(); return [l for l in (self.dir / 'php.log').read_text().splitlines() if any(m in l for m in ('Warning', 'Fatal', 'Deprecated', 'Notice'))]
    def stop(self):
        self.php.terminate(); self.php.wait(); self.log.close(); self.mail.s.close(); self.claude.srv.shutdown(); self.claude.srv.server_close(); shutil.rmtree(self.dir, ignore_errors=True)

class Client:
    def __init__(self, qg): self.qg = qg; self.cookie = ''
    def req(self, q, corps=None, methode=None, entetes=None):
        e = {'X-QG': '1', **(entetes or {})}
        if self.cookie: e['Cookie'] = self.cookie
        r = urllib.request.Request(self.qg.url + 'api.php?' + q, data=None if corps is None else json.dumps(corps).encode(), method=methode or ('GET' if corps is None else 'POST'), headers=e)
        try: rep = urllib.request.urlopen(r, timeout=20)
        except urllib.error.HTTPError as x: rep = x
        for c in rep.headers.get_all('Set-Cookie') or []:
            if c.startswith('qgfamille='): self.cookie = c.split(';')[0]
        t = rep.read().decode()
        try: return rep.status, json.loads(t)
        except ValueError: return rep.status, t
    def get(self, q): return self.req(q)
    def post(self, q, corps, **k): return self.req(q, corps, **k)
    def ecris(self, doc, data, version=None):
        if version is None: version = self.get('doc=' + doc)[1]['version']
        return self.post('doc=' + doc, {'data': data, 'version': version})

IMAGE = base64.b64encode(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC')).decode()
