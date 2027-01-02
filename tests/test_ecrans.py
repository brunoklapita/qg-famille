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
        self.q.pose('courses', {'extras': [{'id': 'c', 'name': x, 'ray': x}, {'id': 'd', 'name': x, 'done': True}], 'memo': {x: {'n': x, 'r': x, 'c': 9}}, 'order': [x], 'rayons': {x: x}}); self.q.pose('stock', {'items': [{'id': 's', 'name': x, 'qty': x, 'zone': 'congelo'}]}); self.q.pose('anniv', {'items': [{'id': 'n', 'name': x, 'date': '2000-01-01'}]})
        self.q.pose('voeux', {'items': [{'id': 'v', 'pour': x, 'titre': x, 'lien': 'javascript:alert(4)', 'prix': 1}]}); self.q.pose('sorties', {'items': [{'id': 'o', 'title': x, 'name': x, 'lieu': x, 'type': x, 'note': x}]})
        g = self.page(PARENT); self.assertEqual(g.locator('nav.tabs button').count(), 6); self.photo(g, 'accueil')
        for o in ('home', 'menus', 'courses', 'agenda', 'run', 'plus'): self.onglet(g, o); g.wait_for_timeout(150)
        for b in g.evaluate("[...new Set([...document.querySelectorAll('[data-go]')].map(b=>b.dataset.go))]"): g.evaluate("v=>go(v)", b); g.wait_for_timeout(100)
        self.assertEqual(g.evaluate("document.querySelectorAll('img[src=x],a[href^=\"javascript\"]').length"), 0)
    def test_historique_et_code(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT); self.onglet(g, 'agenda'); g.click('[data-delev=a]'); g.wait_for_timeout(600); self.onglet(g, 'plus'); g.click('#hShow'); g.wait_for_selector('[data-hback]'); self.assertIn('Kiné', g.inner_text('#hList')); g.locator('#hList').scroll_into_view_if_needed(); self.photo(g, 'historique')
        g.click('[data-hback]'); g.click('[data-hback]'); g.wait_for_timeout(800); self.assertEqual([e['id'] for e in self.agenda()], ['a']); self.assertEqual(g.evaluate('state.agenda.events.length'), 1)
        g.fill('#pcOld', PARENT); g.fill('#pcNew', 'tres-nouveau'); g.fill('#pcNew2', 'tres-nouveau'); g.click('#pcForm button[type=submit]'); g.wait_for_selector('#pcInfo:has-text("✅")')
    def liste(self): return {x['name']: x for x in self.q.lis('courses')['data']['extras']}
    def test_courses(self):
        g = self.page(PARENT); self.onglet(g, 'courses')
        cas = {'yaourts aux fraises': 'frais', 'Lait de coco': 'sale', 'lait': 'frais', '2 kg de pommes de terre': 'fl', "jus d'orange": 'boisson', 'haricots verts surgelés': 'surgele', 'haricots verts': 'fl', 'Œufs': 'frais', 'sacs poubelle': 'entretien', 'pâtes': 'sale', 'pâte à tartiner': 'dej', 'steaks hachés': 'viande', 'Papier toilette': 'entretien', 'truc bizarre': 'divers', 'pain': 'pain', 'pain de mie': 'dej', 'filet de saumon': 'poisson', 'saumon fumé': 'traiteur', 'vinaigre blanc': 'entretien', 'croquettes chat': 'animaux', 'thé': 'dej', 'tomates': 'fl', 'sauce tomate': 'sale', 'Eau': 'boisson', 'poireaux': 'fl', '6 œufs': 'frais', 'pommes': 'fl', 'bar': 'poisson',
               'pizza': 'traiteur', 'pizzas surgelées': 'surgele', 'Jambon': 'charc', 'lardons': 'charc', 'comté': 'fromage', 'fromage blanc': 'frais', 'fromage râpé': 'fromage', 'pâte feuilletée': 'traiteur', 'pâtes fraîches': 'traiteur', 'lasagnes': 'sale', 'lasagnes surgelées': 'surgele', 'thon': 'conserve', 'maïs': 'conserve', 'chips': 'apero', 'bière': 'alcool', 'vin rouge': 'alcool', 'café': 'dej', 'couches': 'bebe', 'glace vanille': 'surgele', 'bûche de chèvre': 'fromage', 'blanc de poulet': 'charc', 'poulet': 'viande', 'beurre': 'frais', 'petit beurre': 'sucre', 'riz au lait': 'frais', 'riz': 'sale', 'crème fraîche': 'frais', 'soupe': 'conserve', 'houmous': 'traiteur', 'quiche lorraine': 'traiteur', 'sacs congélation': 'entretien', 'chocolat': 'sucre', 'chocolat en poudre': 'dej', 'rosé': 'alcool', 'rosette': 'charc', 'olives': 'apero', "huile d'olive": 'sale'}
        self.assertEqual({k: g.evaluate('guessRay', k) for k in cas}, cas)
        g.fill('#extraName', 'Lait, 1,5 L de jus, pommes, truc bizarre'); g.click('#addExtra button'); g.wait_for_timeout(700); self.assertEqual({k: v['ray'] for k, v in self.liste().items()}, {'Lait': 'frais', '1,5 L de jus': 'boisson', 'pommes': 'fl', 'truc bizarre': 'divers'})
        g.fill('#extraName', '2 kg de pommes'); g.click('#addExtra button'); g.wait_for_timeout(600); self.assertEqual(len(self.liste()), 4); self.assertIn('2 kg de pommes', self.liste())
        g.click('#shopEditBtn'); i = self.liste()['truc bizarre']['id']; g.select_option(f'[data-sray="{i}"]', 'hygiene'); g.wait_for_timeout(500); g.click(f'[data-sdelx="{i}"]'); g.wait_for_timeout(500); g.click('#shopEditBtn'); g.fill('#extraName', 'Truc bizarre'); g.click('#addExtra button'); g.wait_for_timeout(600); self.assertEqual(self.liste()['Truc bizarre']['ray'], 'hygiene')
        g.locator('#v-courses details summary').click(); g.click('[data-rdown=fl]'); g.wait_for_timeout(600); self.assertEqual(self.q.lis('courses')['data']['order'][:2], ['pain', 'fl']); g.locator('#v-courses details summary').click()
        g.fill('#extraName', 'pain, tomates, steaks hachés, lessive, pizza, café'); g.click('#addExtra button'); g.wait_for_timeout(600); self.photo(g, 'courses-maison')
        g.click('#shopModeBtn'); self.assertFalse(g.is_visible('#extraName')); g.locator('.shopline', has_text='Lait').click(); g.locator('.shopline', has_text='tomates').click(); g.wait_for_timeout(700); self.assertTrue(self.liste()['Lait']['done']); g.wait_for_timeout(2500); self.photo(g, 'courses-magasin')
        n = len(self.liste()); g.click('#shopEmpty'); g.wait_for_timeout(600); self.assertEqual(len(self.liste()), n - 2); g.click('#toast button'); g.wait_for_timeout(600); self.assertEqual(len(self.liste()), n)
    def test_frais_ou_surgele(self):
        self.q.pose('courses', {'extras': [{'id': 'a', 'name': 'Pizza', 'done': False, 'ray': 'surgele'}, {'id': 'b', 'name': 'Jambon', 'done': False, 'ray': 'viande'}, {'id': 'c', 'name': 'Emmental', 'done': False, 'ray': 'divers'}, {'id': 'd', 'name': 'Poulet', 'done': False, 'ray': 'surgele'}], 'memo': {'jambon': {'n': 'Jambon', 'r': 'viande', 'c': 1}}, 'order': ['pain', 'fl', 'viande', 'poisson', 'frais', 'sale', 'sucre', 'boisson', 'surgele', 'hygiene', 'entretien', 'animaux', 'divers']})
        g = self.page(PARENT); self.onglet(g, 'courses'); r = lambda: {x['name']: x['ray'] for x in self.q.lis('courses')['data']['extras']}   # anciens rayons repris, choix particuliers gardés
        self.assertEqual(r(), {'Pizza': 'traiteur', 'Jambon': 'charc', 'Emmental': 'fromage', 'Poulet': 'surgele'}); self.assertEqual(self.q.lis('courses')['data']['memo']['jambon']['r'], 'charc'); self.assertEqual(g.evaluate('rayOrder().slice(0,2)'), ['pain', 'fl']); self.assertEqual(g.evaluate('rayOrder().length'), 21)
        g.wait_for_timeout(600); self.photo(g, 'frais'); g.click('[data-sfroid=a]'); g.wait_for_timeout(600); self.assertEqual(r()['Pizza'], 'surgele'); self.assertFalse(self.q.lis('courses')['data']['extras'][0]['done']); g.click('[data-sfroid=a]'); g.wait_for_timeout(600); self.assertEqual(r()['Pizza'], 'traiteur'); self.assertEqual(g.locator('[data-sfroid=b]').count(), 0)
    def test_noel_en_saison(self):
        for code, tuile in ((PARENT, 'noel'), (MALO, 'voeux')):
            g = self.page(code); voit = lambda: (g.is_visible(f'#v-plus [data-go={tuile}]'), g.locator('.noel-only:visible').count() > 0)
            for jour, attendu in (('2027-01-02', False), ('2027-10-31', False), ('2027-11-01', True), ('2027-12-31', True), ('2028-01-01', False)):
                g.clock.set_fixed_time(dt.datetime.fromisoformat(jour + 'T12:00:00')); g.evaluate('render()')
                for o in ('home', 'plus'): self.onglet(g, o); self.assertEqual(g.locator('.noel-only:visible').count() > 0, attendu, (code, jour, o))
                self.assertEqual(voit()[0], attendu)
            g.context.close()
    def test_rayons(self):
        self.q.pose('courses', {'extras': [{'id': 'a', 'name': 'Graines de chia', 'done': False}]}); g = self.page(PARENT); self.onglet(g, 'courses'); d = lambda: self.q.lis('courses')['data']
        g.click('#shopEditBtn'); g.select_option('[data-sray=a]', '+'); g.fill('#rayNew', '🌱 Bio'); g.click('#rayForm button'); g.wait_for_timeout(600); r = d()['extras'][0]['ray']; self.assertEqual(d()['rayons'], {r: '🌱 Bio'}); self.assertIn('BIO', g.inner_text('#shopList').upper()); self.photo(g, 'rayons')
        g.fill('#rayNew', 'bio'); g.click('#rayForm button'); g.wait_for_timeout(300); self.assertEqual(len(d()['rayons']), 1)   # pas de doublon
        for _ in range(3): g.click(f'[data-rup="{r}"]'); g.wait_for_timeout(250)
        g.wait_for_timeout(400); self.assertEqual(d()['order'].index(r), len(d()['order']) - 4)
        g.fill('[data-rname=pain]', 'Pain et pâtisserie'); g.keyboard.press('Enter'); g.wait_for_timeout(600); self.assertEqual(d()['rayons']['pain'], 'Pain et pâtisserie'); self.assertEqual(g.locator('[data-rdel=pain]').count(), 0)
        g.click(f'[data-rdel="{r}"]'); g.wait_for_timeout(300); self.assertIn(r, d()['rayons']); g.click(f'[data-rdel="{r}"]'); g.wait_for_timeout(600); self.assertNotIn(r, d()['rayons']); self.assertIn('DIVERS', g.inner_text('#shopList').upper())
    def test_courses_sans_reseau_et_a_deux(self):
        self.q.pose('courses', {'extras': [{'id': 'a', 'name': 'Lait', 'done': False}, {'id': 'b', 'name': 'Pain', 'done': False}], 'checked': {}}); g, k = self.page(PARENT), self.page(MALO); self.onglet(g, 'courses'); self.onglet(k, 'courses')
        g.context.set_offline(True); g.locator('.shopline', has_text='Lait').click(); g.fill('#extraName', 'Beurre'); g.click('#addExtra button'); g.wait_for_timeout(400); self.assertIn('Sans réseau', g.inner_text('#shopWait')); self.assertFalse(self.liste()['Lait'].get('done'))
        k.locator('.shopline', has_text='Pain').click(); k.fill('#extraName', 'Céréales'); k.click('#addExtra button'); k.wait_for_timeout(600)
        g.context.set_offline(False); g.wait_for_timeout(2500); l = self.liste(); self.assertEqual({n: bool(x.get('done')) for n, x in l.items()}, {'Lait': True, 'Pain': True, 'Beurre': False, 'Céréales': False}); self.assertEqual(g.inner_text('#shopWait'), ''); self.assertEqual(g.inner_text('#shopCount'), '2 / 4')
    def test_hors_ligne(self):
        self.q.pose('agenda', {'events': [ev('a', 'Kiné')]}); g = self.page(PARENT, 'allow'); g.evaluate('navigator.serviceWorker.ready.then(()=>1)'); g.reload(); g.wait_for_timeout(1500); g.context.set_offline(True); self.q.php.terminate(); self.q.php.wait(); g.reload(); g.wait_for_timeout(1500); self.onglet(g, 'agenda'); self.assertIn('Kiné', g.inner_text('#v-agenda')); self.assertIn('Hors ligne', g.inner_text('#syncPill'))
        self.onglet(g, 'courses'); g.fill('#extraName', 'Sel'); g.click('#addExtra button'); g.wait_for_timeout(300); g.reload(); g.wait_for_timeout(1500); self.assertIn('Sel', g.inner_text('#shopList'))   # gardé même si l'appli se ferme

if __name__ == '__main__': unittest.main(verbosity=1)
