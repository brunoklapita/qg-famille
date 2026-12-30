"""Parcours dans un vrai navigateur (Playwright + Chrome)."""
import datetime as dt, json, os, pathlib, sys, unittest
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from outils import MALO, PARENT, Qg
from test_api import J, ev

class Ecrans(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start(); cls.nav = cls.pw.chromium.launch(channel='chrome', args=['--no-sandbox'])
    @classmethod
    def tearDownClass(cls): cls.nav.close(); cls.pw.stop()
    def setUp(self): self.q = Qg(); self.err = []
    def tearDown(self): a = self.q.alertes_php(); self.q.stop(); self.assertEqual(self.err, []); self.assertEqual(a, [])
    def page(self, code, sw='block'):
        g = self.nav.new_context(viewport={'width': 360, 'height': 800}, service_workers=sw, locale='fr-FR', timezone_id='Europe/Paris').new_page(); g.set_default_timeout(8000)
        g.on('pageerror', lambda e: self.err.append(str(e))); g.on('console', lambda m: self.err.append(m.text) if 'Content Security Policy' in m.text else None); g.on('dialog', lambda d: (self.err.append('dialogue : ' + d.message), d.dismiss()))
        g.goto(self.q.url); g.fill('#loginCode', code); g.click('#loginBtn'); g.wait_for_selector('body:not(.locked)'); g.wait_for_selector('#syncPill:has-text("✅")'); g.wait_for_timeout(1300); return g
    def onglet(self, g, n): g.click(f'nav.tabs [data-tab={n}]')
    def photo(self, g, n):
        d = os.environ.get('QG_PHOTOS'); 
        if d: g.screenshot(path=f'{d}/{n}.png')
    def agenda(self): return self.q.lis('agenda')['data']['events']

    def test_agenda(self):
        g = self.page(PARENT); self.onglet(g, 'agenda'); g.click('#evToggle'); g.fill('#evTitle', 'Dentiste'); g.fill('#evDate', J(5)); g.fill('#evTime', '17:30'); g.click('#evWhoChips [data-who="Malo"]'); g.click('#evSubmit'); g.wait_for_timeout(600)
        e = self.agenda()[-1]; self.assertEqual((e['title'], e['time'], e['whos'], e['remind']), ('Dentiste', '17:30', ['Malo'], '15'))
        g.click(f'[data-editev="{e["id"]}"]'); g.fill('#evTitle', 'Trail de Pons'); g.click('#evKind [data-kind=run]'); g.fill('#evKm', '10'); g.click('#evSubmit'); g.wait_for_timeout(600)
        self.onglet(g, 'run'); self.assertIn('Trail de Pons', g.inner_text('#runList')); self.onglet(g, 'agenda'); g.click(f'[data-delev="{e["id"]}"]'); g.wait_for_timeout(600); self.assertEqual([x for x in self.agenda() if x['id'] == e['id']], [])
        g.click('#toast button'); g.wait_for_timeout(600); self.assertEqual(len([x for x in self.agenda() if x['id'] == e['id']]), 1)
    def test_enfant(self):
        self.q.pose('agenda', {'events': [ev('a')]}); g = self.page(MALO); self.onglet(g, 'agenda'); self.assertFalse(g.is_visible('[data-delev=a]')); self.onglet(g, 'plus')
        for s in ('#notifyForm', '#pcForm', '#hList', '#kidForm', '#bkMail'): self.assertFalse(g.is_visible(s), s)
    def test_textes_pieges(self):
        """Un texte contenant du code ne doit jamais s'exécuter, dans aucun onglet."""
        x = '<img src=x onerror=alert(1)>"\'><script>alert(2)</script>'
        self.q.pose('agenda', {'events': [ev('a', x, 0, who=x, whos=[x], place=x, lien='javascript:alert(3)', kind='run'), ev('b', '10 km ' + x, -5)], 'people': [x]})
        self.q.pose('courses', {'checked': {}, 'extras': [{'id': 'c', 'n': x, 'name': x, 'q': x}]}); self.q.pose('stock', {'items': [{'id': 's', 'name': x, 'qty': x, 'zone': 'congelo'}]}); self.q.pose('anniv', {'items': [{'id': 'n', 'name': x, 'date': '2000-01-01'}]})
        self.q.pose('voeux', {'items': [{'id': 'v', 'pour': x, 'titre': x, 'lien': 'javascript:alert(4)', 'prix': 1}]}); self.q.pose('sorties', {'items': [{'id': 'o', 'title': x, 'name': x, 'lieu': x, 'type': x, 'note': x}]})
        g = self.page(PARENT); self.assertEqual(g.locator('nav.tabs button').count(), 5); self.photo(g, 'accueil')
        for o in ('home', 'menus', 'agenda', 'run', 'plus'): self.onglet(g, o); g.wait_for_timeout(150)
        for b in g.evaluate("[...new Set([...document.querySelectorAll('[data-go]')].map(b=>b.dataset.go))]"): g.evaluate("v=>go(v)", b); g.wait_for_timeout(100)
        self.assertEqual(g.evaluate("document.querySelectorAll('img[src=x],a[href^=\"javascript\"]').length"), 0)
    def test_historique_et_code(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT); self.onglet(g, 'agenda'); g.click('[data-delev=a]'); g.wait_for_timeout(600); self.onglet(g, 'plus'); g.click('#hShow'); g.wait_for_selector('[data-hback]'); self.assertIn('Kiné', g.inner_text('#hList')); g.locator('#hList').scroll_into_view_if_needed(); self.photo(g, 'historique')
        g.click('[data-hback]'); g.click('[data-hback]'); g.wait_for_timeout(800); self.assertEqual([e['id'] for e in self.agenda()], ['a']); self.assertEqual(g.evaluate('state.agenda.events.length'), 1)
        g.fill('#pcOld', PARENT); g.fill('#pcNew', 'tres-nouveau'); g.fill('#pcNew2', 'tres-nouveau'); g.click('#pcForm button[type=submit]'); g.wait_for_selector('#pcInfo:has-text("✅")')
    def test_hors_ligne(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT, 'allow'); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.reload(); g.wait_for_timeout(1500); g.context.set_offline(True); self.q.php.terminate(); self.q.php.wait(); g.reload(); g.wait_for_timeout(1500); self.onglet(g, 'agenda'); self.assertIn('Kiné', g.inner_text('#v-agenda')); self.assertIn('Hors ligne', g.inner_text('#syncPill'))

if __name__ == '__main__': unittest.main(verbosity=1)
