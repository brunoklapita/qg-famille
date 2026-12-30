"""Parcours dans un vrai navigateur (Playwright + Chrome)."""
import datetime as dt, json, os, pathlib, sys, unittest
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from outils import MALO, PARENT, Qg
from outils import IMAGE
from test_api import J, ev

CLE = 'sk-ant-' + 'a' * 30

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
        g = self.page(PARENT); self.onglet(g, 'agenda'); self.assertFalse(g.is_visible('#aiEvForm')); g.click('#evToggle'); g.fill('#evTitle', 'Dentiste'); g.fill('#evDate', J(5)); g.fill('#evTime', '17:30'); g.click('#evWhoChips [data-who="Malo"]'); g.click('#evSubmit'); g.wait_for_timeout(600)
        e = self.agenda()[-1]; self.assertEqual((e['title'], e['time'], e['whos'], e['remind']), ('Dentiste', '17:30', ['Malo'], '15'))
        g.click(f'[data-editev="{e["id"]}"]'); g.fill('#evTitle', 'Trail de Pons'); g.click('#evKind [data-kind=run]'); g.fill('#evKm', '10'); g.click('#evSubmit'); g.wait_for_timeout(600)
        self.onglet(g, 'run'); self.assertIn('Trail de Pons', g.inner_text('#runList')); self.onglet(g, 'agenda'); g.click(f'[data-delev="{e["id"]}"]'); g.wait_for_timeout(600); self.assertEqual([x for x in self.agenda() if x['id'] == e['id']], [])
        g.click('#toast button'); g.wait_for_timeout(600); self.assertEqual(len([x for x in self.agenda() if x['id'] == e['id']]), 1)
    def test_enfant(self):
        self.q.pose('agenda', {'events': [ev('a')]}); g = self.page(MALO); self.onglet(g, 'agenda'); self.assertFalse(g.is_visible('[data-delev=a]')); self.onglet(g, 'plus')
        for s in ('#notifyForm', '#aiForm', '#pcForm', '#hList', '#kidForm', '#bkMail'): self.assertFalse(g.is_visible(s), s)
    def test_textes_pieges(self):
        """Un texte contenant du code ne doit jamais s'exécuter, dans aucun onglet."""
        x = '<img src=x onerror=alert(1)>"\'><script>alert(2)</script>'
        self.q.pose('agenda', {'events': [ev('a', x, 0, who=x, whos=[x], place=x, lien='javascript:alert(3)', kind='run'), ev('b', '10 km ' + x, -5)], 'people': [x]})
        self.q.pose('courses', {'checked': {}, 'extras': [{'id': 'c', 'n': x, 'name': x, 'q': x}]}); self.q.pose('stock', {'items': [{'id': 's', 'name': x, 'qty': x, 'zone': 'congelo'}]}); self.q.pose('anniv', {'items': [{'id': 'n', 'name': x, 'date': '2000-01-01'}]})
        self.q.pose('voeux', {'items': [{'id': 'v', 'pour': x, 'titre': x, 'lien': 'javascript:alert(4)', 'prix': 1}]}); self.q.pose('sorties', {'items': [{'id': 'o', 'title': x, 'name': x, 'lieu': x, 'type': x, 'note': x}]})
        g = self.page(PARENT)
        for o in ('home', 'menus', 'courses', 'agenda', 'run', 'plus'): self.onglet(g, o); g.wait_for_timeout(150)
        for b in g.evaluate("[...new Set([...document.querySelectorAll('[data-go]')].map(b=>b.dataset.go))]"): g.evaluate("v=>go(v)", b); g.wait_for_timeout(100)
        self.assertEqual(g.evaluate("document.querySelectorAll('img[src=x],a[href^=\"javascript\"]').length"), 0)
    def test_historique_et_code(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT); self.onglet(g, 'agenda'); g.click('[data-delev=a]'); g.wait_for_timeout(600); self.onglet(g, 'plus'); g.click('#hShow'); g.wait_for_selector('[data-hback]'); self.assertIn('Kiné', g.inner_text('#hList')); g.locator('#hList').scroll_into_view_if_needed(); self.photo(g, 'historique')
        g.click('[data-hback]'); g.click('[data-hback]'); g.wait_for_timeout(800); self.assertEqual([e['id'] for e in self.agenda()], ['a']); self.assertEqual(g.evaluate('state.agenda.events.length'), 1)
        g.fill('#pcOld', PARENT); g.fill('#pcNew', 'tres-nouveau'); g.fill('#pcNew2', 'tres-nouveau'); g.click('#pcForm button[type=submit]'); g.wait_for_selector('#pcInfo:has-text("✅")')
    def test_claude(self):
        g = self.page(PARENT); self.onglet(g, 'plus'); g.fill('#aiKey', CLE); g.click('#aiSave'); g.wait_for_selector('body.ai'); g.locator('#aiForm').scroll_into_view_if_needed(); self.photo(g, 'cle')
        self.q.claude.reponse = {'question': "Je n'ai pas trouvé l'heure de la sortie.", 'events': [{'title': 'Dentiste (Pons)', 'date': J(6), 'time': '17:30', 'endDate': '', 'endTime': '', 'who': ['Malo']}, {'title': 'Sortie scolaire', 'date': J(9), 'time': '', 'endDate': '', 'endTime': '', 'who': []}]}
        self.onglet(g, 'agenda'); g.fill('#aiText', 'Dentiste Malo à 17 h 30'); import base64
        g.set_input_files('#aiPhoto', {'name': 'mot.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(IMAGE)}); g.wait_for_selector('#aiPhotoDel:not([hidden])'); g.click('#aiGo'); g.wait_for_selector('#aiAdd'); self.photo(g, 'proposition')
        self.assertEqual(self.q.claude.demandes[-1]['messages'][0]['content'][0]['source']['media_type'], 'image/jpeg'); n = len(g.evaluate('state.agenda.events')); g.uncheck('[data-aiev="1"]'); g.click('#aiAdd'); g.wait_for_timeout(700)
        self.assertEqual((len(self.agenda()) - n, self.agenda()[-1]['title'], self.agenda()[-1]['whos']), (1, 'Dentiste (Pons)', ['Malo']))
        ids = g.evaluate("[allSlots(),aiPool().filter(r=>r.t==='semaine').slice(0,5).map(r=>r.id).concat(aiPool().filter(r=>r.t==='weekend').slice(0,4).map(r=>r.id))]"); self.q.claude.reponse = {'meals': [{'slot': s, 'recipe': r, 'why': 'déjà au congélateur'} for s, r in list(zip(*ids))[:8]]}
        self.onglet(g, 'menus'); g.fill('#aiWish', 'plus de poisson'); g.click('#aiWeek'); g.wait_for_selector('#aiUse'); self.photo(g, 'menus'); avant = g.evaluate('JSON.stringify(state.menu.slots)'); g.click('#aiUse'); g.wait_for_timeout(700)
        m = self.q.lis('menu')['data']; self.assertEqual(set(m['slots']), set(ids[0])); self.assertEqual(m['slots'][ids[0][0]], ids[1][0]); self.assertNotEqual(json.dumps(m['slots']), avant)
        self.q.claude.reponse = {'n': 'Dahl de lentilles', 'e': '🍛', 'm': 20, 'a': 'Cookeo', 'ing': [{'n': 'Lentilles', 'q': '300 g', 'r': 'épicerie'}], 'st': ['Cuire.']}; g.locator('[data-claude]').first.click(); g.wait_for_timeout(700); self.assertIn('Dahl de lentilles', g.inner_text('#v-menus'))
    def test_hors_ligne(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT, 'allow'); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.reload(); g.wait_for_timeout(1500); g.context.set_offline(True); self.q.php.terminate(); self.q.php.wait(); g.reload(); g.wait_for_timeout(1500); self.onglet(g, 'agenda'); self.assertIn('Kiné', g.inner_text('#v-agenda')); self.assertIn('Hors ligne', g.inner_text('#syncPill'))

if __name__ == '__main__': unittest.main(verbosity=1)
