import datetime as dt, email, json, pathlib, re, subprocess, sys, unittest
from email.header import decode_header, make_header
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from outils import DORIS, IMAGE, MALO, PARENT, RACINE, Qg

J = lambda n: (dt.date.today() + dt.timedelta(days=n)).isoformat()
ev = lambda i, t='Dentiste', n=10, **k: {'id': i, 'title': t, 'date': J(n), 'time': '17:00', 'who': 'Toute la famille', 'whos': [], **k}
def lu(brut):
    m = email.message_from_bytes(brut); ics = [p for p in m.walk() if p.get_content_type() == 'text/calendar']
    return m['To'].strip('<>'), str(make_header(decode_header(m['Subject']))), (ics[0].get_param('method') if ics else None), (ics[0].get_payload(decode=True).decode() if ics else '')

class Base(unittest.TestCase):
    def setUp(self): self.q = Qg()
    def tearDown(self):
        a = self.q.alertes_php(); self.q.stop(); self.assertEqual(a, [], 'avertissements PHP')

class Acces(Base):
    def test_sans_code_rien_ne_sort(self):
        c = self.q.client()
        for q in ('doc=agenda', 'doc=noel', 'action=me', 'action=backup', 'action=notify', 'action=history&name=agenda', 'action=ai_cfg'):
            self.assertEqual(c.get(q)[0], 401, q)
        self.assertEqual(c.get('action=cron')[0], 403); self.assertEqual(c.get('action=ical&key=faux')[0], 403)
    def test_csrf(self):
        c = self.q.client(PARENT); self.assertEqual(c.post('doc=agenda', {'data': {'events': []}, 'version': 0}, entetes={'X-QG': ''})[0], 403)
    def test_droits_enfant(self):
        c = self.q.client(MALO); self.assertEqual(c.get('action=me')[1], {'role': 'enfant', 'kid': 'Malo'})
        self.assertEqual(c.get('doc=noel')[0], 403)
        for d in ('menu', 'stock', 'maison', 'anniv', 'noel'): self.assertEqual(c.post('doc=' + d, {'data': {'items': []}, 'version': 0})[0], 403, d)
        for a in ('kids', 'notify', 'backup', 'icalkey', 'history&name=agenda', 'ai_cfg'): self.assertEqual(c.get('action=' + a)[0], 403, a)
        for a in ('restore', 'digest', 'update', 'parentcode', 'logoutall', 'ai_event', 'ai_menu', 'ai_recipe', 'history'): self.assertEqual(c.post('action=' + a, {})[0], 403, a)
    def test_enfant_ne_supprime_pas_de_rendez_vous(self):
        self.q.pose('agenda', {'events': [ev('a'), ev('b')]}); c = self.q.client(MALO)
        self.assertEqual(c.ecris('agenda', {'events': [ev('a')]})[0], 403)
        self.assertEqual(c.ecris('agenda', {'events': [ev('a'), ev('b'), ev('c')]})[0], 200)
    def test_listes_de_noel_cloisonnees(self):
        self.q.pose('voeux', {'items': [{'id': 'm', 'pour': 'Malo', 'titre': 'Vélo'}, {'id': 'd', 'pour': 'Doris', 'titre': 'SECRET'}]}); c = self.q.client(MALO)
        self.assertNotIn('SECRET', json.dumps(c.get('doc=voeux')[1]))
        s, j = c.post('doc=voeux', {'data': {'items': []}, 'version': 99}); self.assertEqual(s, 409)      # conflit : ne doit rien révéler non plus
        self.assertNotIn('SECRET', json.dumps(j))
        self.assertEqual(c.ecris('voeux', {'items': [{'id': 'x', 'pour': 'Doris', 'titre': 'Livre'}]})[0], 200)
        it = self.q.lis('voeux')['data']['items']; self.assertEqual([(i['id'], i['pour']) for i in it], [('d', 'Doris'), ('x', 'Malo')])
    def test_trop_d_essais(self):
        c = self.q.client(); self.q.data.joinpath('attempts.json').write_text('{}')
        for _ in range(2): self.assertEqual(c.post('action=login', {'code': 'faux'})[0], 401)
        a = json.loads(self.q.data.joinpath('attempts.json').read_text()); k = next(iter(a)); a[k]['n'] = 10; self.q.data.joinpath('attempts.json').write_text(json.dumps(a))
        self.assertEqual(c.post('action=login', {'code': PARENT})[0], 429)
    def test_identifiants_malveillants_refuses(self):
        self.assertEqual(self.q.client(PARENT).ecris('agenda', {'events': [{'id': '"><script>', 'title': 'x'}]})[0], 400)

class Codes(Base):
    def test_code_enfant_change_ou_supprime(self):
        p, m, d = self.q.client(PARENT), self.q.client(MALO), self.q.client(DORIS)
        self.assertEqual(p.post('action=kids', {'op': 'set', 'name': 'Malo', 'code': 'nouveau-code'})[0], 200)
        self.assertEqual(m.get('action=me')[0], 401); self.assertEqual(d.get('action=me')[0], 200)
        p.post('action=kids', {'op': 'delete', 'name': 'Doris'}); self.assertEqual(d.get('action=me')[0], 401)
    def test_code_parents(self):
        a, b, m = self.q.client(PARENT), self.q.client(PARENT), self.q.client(MALO); post = lambda o, n: a.post('action=parentcode', {'old': o, 'new': n})[0]
        self.assertEqual(post('faux', 'tres-nouveau'), 400); self.assertEqual(post(PARENT, 'court'), 400); self.assertEqual(post(PARENT, MALO), 400)
        self.assertEqual(post(PARENT, 'tres-nouveau'), 200)
        self.assertEqual((a.get('action=me')[0], b.get('action=me')[0], m.get('action=me')[0]), (200, 401, 200))
        c = json.loads(self.q.data.joinpath('config.json').read_text()); self.assertEqual(c['ical_key'], 'i' * 32)   # les autres réglages restent
    def test_tout_deconnecter(self):
        a, b, m = self.q.client(PARENT), self.q.client(PARENT), self.q.client(MALO); self.assertEqual(a.post('action=logoutall', {})[0], 200)
        self.assertEqual((a.get('action=me')[0], b.get('action=me')[0], m.get('action=me')[0]), (200, 401, 401))
    def test_session_d_avant_la_mise_a_jour(self):
        c = self.q.client(PARENT); f = next(self.q.data.joinpath('sessions').iterdir()); f.write_text(re.sub(r'mark\|s:\d+:"[^"]*";', '', f.read_text()))
        self.assertEqual(c.get('action=me')[0], 200)

class Donnees(Base):
    def test_conflit(self):
        c = self.q.client(PARENT); self.assertEqual(c.ecris('agenda', {'events': [ev('a')]}, 0)[0], 200); self.assertEqual(c.ecris('agenda', {'events': []}, 0)[0], 409)
    def test_historique_et_retour(self):
        c = self.q.client(PARENT); self.q.pose('agenda', {'events': [ev('a', 'Kiné'), ev('b', 'Judo')]})
        c.ecris('agenda', {'events': []}); s, j = c.get('action=history&name=agenda'); self.assertEqual(s, 200)
        self.assertEqual((len(j['list']), j['list'][0]['count'], j['list'][0]['more']), (1, 2, ['Kiné', 'Judo']))
        self.assertEqual(c.post('action=history', {'name': 'agenda', 'id': j['list'][0]['id']})[0], 200)
        self.assertEqual(len(c.get('doc=agenda')[1]['data']['events']), 2)
        for mauvais in ('../../config', '1-1/../../x', ''): self.assertEqual(c.post('action=history', {'name': 'agenda', 'id': mauvais})[0], 404)
    def test_historique_espace(self):
        c = self.q.client(PARENT); self.q.pose('agenda', {'events': []})
        for n in range(4): c.ecris('agenda', {'events': [ev(str(i)) for i in range(n + 1)]})
        self.assertEqual(len(c.get('action=history&name=agenda')[1]['list']), 1)
    def test_sauvegarde_et_restauration(self):
        c = self.q.client(PARENT); self.q.pose('agenda', {'events': [ev('a')]}); s, b = c.get('action=backup'); self.assertEqual(s, 200)
        self.assertNotIn('hash', json.dumps(b)); c.ecris('agenda', {'events': []})
        self.assertEqual(c.post('action=restore', b)[0], 200); self.assertEqual(len(c.get('doc=agenda')[1]['data']['events']), 1)
        self.assertEqual(c.post('action=restore', {'app': 'autre'})[0], 400)

class Mails(Base):
    def test_alerte_a_l_ajout(self):
        self.q.avec_mail('a@ex.fr'); c = self.q.client(MALO); c.ecris('sorties', {'items': [{'id': 's', 'title': 'Zoo'}]})
        self.assertEqual([lu(m)[:2] for m in self.q.attend_mails(1)], [('a@ex.fr', 'Malo a ajouté du nouveau dans le QG')])
    def test_courses_sans_alerte(self):
        self.q.avec_mail('a@ex.fr'); self.q.client(PARENT).ecris('courses', {'checked': {}, 'extras': [{'id': 'x', 'n': 'Lait'}]}); self.assertEqual(self.q.attend_mails(1, 1), [])
    def test_invitations_par_personne(self):
        self.q.avec_mail('b@ex.fr', 'm@ex.fr', notify_cal=True, notify_who={'m@ex.fr': 'Malo'}); c = self.q.client(PARENT)
        podo = ev('p', 'Podo', who='Bruno', whos=['Bruno'], remind='30'); c.ecris('agenda', {'events': [podo]}); m = [lu(x) for x in self.q.attend_mails(2)]
        inv = [x for x in m if x[2]]; self.assertEqual([(x[0], x[2]) for x in inv], [('b@ex.fr', 'REQUEST')]); self.assertIn('TRIGGER:-PT30M', inv[0][3])
        self.assertEqual([x[0] for x in m if not x[2]], ['m@ex.fr'])                       # Malo : simple alerte
        n = len(m); c.ecris('agenda', {'events': [{**podo, 'whos': ['Bruno', 'Malo'], 'who': 'Bruno, Malo'}]}); m = [lu(x) for x in self.q.attend_mails(n + 2)][n:]
        self.assertEqual(sorted((x[0], x[2]) for x in m), [('b@ex.fr', 'REQUEST'), ('m@ex.fr', 'REQUEST')])
        n += len(m); c.ecris('agenda', {'events': []}); m = [lu(x) for x in self.q.attend_mails(n + 2)][n:]
        self.assertEqual(sorted((x[0], x[2]) for x in m), [('b@ex.fr', 'CANCEL'), ('m@ex.fr', 'CANCEL')])
    def test_abonnement_sans_doublon(self):
        import hashlib
        self.q.avec_mail('b@ex.fr', notify_cal=True); self.q.pose('agenda', {'events': [ev('a', 'Ancien')]}); c = self.q.client(PARENT)
        c.ecris('agenda', {'events': [ev('a', 'Ancien'), ev('n', 'Nouveau')]}); self.q.attend_mails(1); u = 'action=ical&key=' + 'i' * 32
        tout, sans = c.get(u)[1], c.get(u + '&sans=' + hashlib.sha1(b'b@ex.fr').hexdigest()[:10])[1]
        self.assertTrue('Ancien' in tout and 'Nouveau' in tout); self.assertTrue('Ancien' in sans and 'Nouveau' not in sans)
        self.assertTrue(all(len(l.encode()) <= 75 for l in tout.split('\r\n')))

class Cron(Base):
    def cron(self):
        """Lance cron.php comme OVH."""
        return subprocess.run(['php', str(self.q.site / 'cron.php')], capture_output=True, text=True, env=self.q.env)
    def test_cron_ne_plante_pas(self):
        self.q.avec_mail('a@ex.fr'); n = dt.date.today() + dt.timedelta(days=3)
        self.q.pose('anniv', {'items': [{'id': 'x', 'name': 'Tom', 'date': f'2000-{n.month:02}-{n.day:02}'}]}) if (n.month, n.day) != (2, 29) else None
        r = self.cron(); self.assertEqual((r.returncode, r.stdout, r.stderr), (0, '', ''))
        n1 = len(self.q.attend_mails(1, 3)); self.assertTrue(any('Anniversaire' in lu(m)[1] for m in self.q.mail.mails))
        self.assertEqual(self.cron().returncode, 0); self.assertEqual(len(self.q.attend_mails(n1 + 1, 1)), n1)      # jamais deux fois
    def test_resume_et_sauvegarde_dans_tous_les_cas(self):
        """Le bug de décembre : le résumé du lundi plantait. On l'appelle ici quel que soit le jour."""
        self.q.avec_mail('a@ex.fr'); self.q.pose('agenda', {'events': [ev('a')]}); self.q.data.joinpath('daily.json').write_text(json.dumps({'backup': 1, 'sent': {}}))
        code = '$_GET["action"]="cron";$_SERVER["REQUEST_METHOD"]="GET";register_shutdown_function(function(){global $cfg;$e=null;echo json_encode([sendDigest($cfg,new DateTimeImmutable("monday this week"),$e),$e]);});require $argv[1];'
        r = subprocess.run(['php', '-r', code, str(self.q.site / 'api.php')], capture_output=True, text=True, env=self.q.env)
        self.assertTrue(r.stdout.endswith('[true,null]'), r.stdout + r.stderr); s = [lu(m)[1] for m in self.q.attend_mails(2)]
        self.assertTrue(any('Ta semaine' in x for x in s)); self.assertTrue(any('auvegarde' in x for x in s), s)
    def test_cron_web(self):
        c = self.q.client(); self.assertEqual(c.get('action=cron&key=' + 'c' * 32)[0], 200)

class Claude(Base):
    CLE = 'sk-ant-' + 'a' * 30
    def branche(self): c = self.q.client(PARENT); s, j = c.post('action=ai_cfg', {'key': self.CLE}); self.assertEqual((s, j['has_key']), (200, True)); return c
    def test_cle(self):
        c = self.q.client(PARENT); self.assertEqual(c.post('action=ai_event', {'text': 'x'})[0], 409)
        self.assertEqual(c.post('action=ai_cfg', {'key': 'nimporte'})[0], 400); self.assertEqual(c.post('action=ai_cfg', {'key': 'sk-ant-' + 'b' * 30})[0], 400)
        c = self.branche(); self.assertNotIn('sk-ant', json.dumps(c.get('action=ai_cfg')[1])); self.assertNotIn('sk-ant', json.dumps(c.get('action=backup')[1]))
        self.assertFalse(c.post('action=ai_cfg', {'key': ''})[1]['has_key'])
    def test_rendez_vous(self):
        c = self.branche(); self.q.claude.reponse = {'question': '', 'events': [
            {'title': 'Dentiste', 'date': J(3), 'time': '17:30', 'endDate': '', 'endTime': '', 'who': ['malo', 'Inconnu']},
            {'title': 'Faux', 'date': '2027-02-31', 'time': '', 'endDate': '', 'endTime': '', 'who': []}, {'title': 'Fin avant', 'date': J(4), 'time': '18:00', 'endDate': J(1), 'endTime': '09:00', 'who': []}]}
        s, j = c.post('action=ai_event', {'text': 'dentiste Malo', 'image': IMAGE, 'people': ['Bruno', 'Malo']}); self.assertEqual(s, 200)
        self.assertEqual(j['events'], [{'title': 'Dentiste', 'date': J(3), 'time': '17:30', 'endDate': '', 'endTime': '', 'who': ['Malo']}, {'title': 'Fin avant', 'date': J(4), 'time': '18:00', 'endDate': '', 'endTime': '', 'who': []}])
        d = self.q.claude.demandes[0]; self.assertEqual([b['type'] for b in d['messages'][0]['content']], ['image', 'text']); self.assertNotIn('temperature', d)
        self.assertFalse(self.q.data.joinpath('agenda.json').exists())                      # proposer n'enregistre rien
        self.assertEqual(c.post('action=ai_event', {'image': 'pasuneimage'})[0], 400)
    def test_menus_sans_noel(self):
        c = self.branche(); self.q.pose('noel', {'gifts': [{'id': 'g', 'idee': 'SECRET'}]}); self.q.pose('voeux', {'items': [{'id': 'v', 'titre': 'SECRET', 'pour': 'Malo'}]}); self.q.pose('stock', {'items': [{'id': 's', 'name': 'Steaks'}]})
        self.q.claude.reponse = {'meals': [{'slot': 'lun_d', 'recipe': 'WOK', 'why': 'rapide'}, {'slot': 'mar_d', 'recipe': 'wok', 'why': 'répété'}, {'slot': 'xxx', 'recipe': 'carbo', 'why': ''}]}
        corps = {'slots': [{'key': 'lun_d', 'date': J(1), 'label': 'Lundi soir', 'type': 'semaine'}, {'key': 'mar_d', 'date': J(2), 'label': 'Mardi soir', 'type': 'semaine'}], 'recipes': [{'id': 'wok', 'n': 'Wok', 'm': 18, 'type': 'semaine'}, {'id': 'carbo', 'n': 'Carbo', 'm': 15, 'type': 'semaine'}]}
        s, j = c.post('action=ai_menu', corps); self.assertEqual((s, j), (200, {'meals': {'lun_d': {'id': 'wok', 'why': 'rapide'}}}))
        d = json.dumps(self.q.claude.demandes[0], ensure_ascii=False); self.assertIn('Steaks', d); self.assertNotIn('SECRET', d)
    def test_pannes_et_limite(self):
        c = self.branche(); e = lambda: c.post('action=ai_event', {'text': 'x', 'people': []})
        self.q.claude.reponse = {'events': [], 'question': ''}; self.q.claude.stop = 'max_tokens'; self.assertEqual(e()[0], 502)
        self.q.claude.stop = 'refusal'; self.assertEqual(e()[1]['error'], 'refusal'); self.q.claude.code = 400; self.assertIn('crédit', e()[1]['message'])
        self.q.data.joinpath('ai.json').write_text(json.dumps({'day': dt.date.today().isoformat(), 'n': 40, 'tokens': 0})); n = len(self.q.claude.demandes); self.assertEqual(e()[0], 429); self.assertEqual(len(self.q.claude.demandes), n)

class Fichiers(unittest.TestCase):
    def test_versions_alignees(self):
        v = json.loads((RACINE / 'version.json').read_text())['version']; h = (RACINE / 'index.html').read_text(); self.assertEqual(set(re.findall(r'\?v=([\d.]+)', h)), {v})
        js = re.findall(r'src="(js/[a-z]+\.js)', h); sw = (RACINE / 'sw.js').read_text(); self.assertEqual({f'js/{f.name}' for f in (RACINE / 'js').iterdir()}, set(js)); self.assertTrue(all(f"'{f}'" in sw for f in js))
    def test_aucun_script_dans_la_page(self):
        h = (RACINE / 'index.html').read_text(); self.assertNotRegex(h, r'<script(?![^>]*src=)'); self.assertNotRegex(h, r'\son[a-z]+="')

if __name__ == '__main__': unittest.main(verbosity=1)
