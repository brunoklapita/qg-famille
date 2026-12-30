# 🏠 Le QG de la famille

Menus, courses, agenda, Noël, anniversaires, congélo et placards, carnet de la maison, sorties. Application web PHP sans base de données : on entre avec un code, sans compte.

## ⚠️ À retenir

- **`data/` contient tout** : données, codes, réglages. Ne la supprime jamais et ne la mets jamais dans Git. Ni un déploiement Git ni une mise à jour n'y touchent.
- **Choisis les codes juste après l'installation** : tant que ce n'est pas fait, toute personne qui connaît l'adresse peut les définir à ta place.
- **`https://ton-sous-domaine/data/config.json` doit répondre 403.** Sinon, voir [Sécurité](#-sécurité).
- **Garde secrets le lien du calendrier et l'adresse du cron** : ils contiennent une clé.

## 📦 Installation

**Il faut** PHP 7.4 ou plus récent, Apache et un sous-domaine en HTTPS (le site redirige tout vers HTTPS).

### Par Git chez OVH (recommandé)

Chaque modification envoyée sur `main` arrive toute seule sur le site.

1. OVH → **Web Cloud → Hébergements** → ton hébergement → **Multisite** : ajoute le sous-domaine avec un **dossier racine vide** et active le SSL.
2. Sur sa ligne : **`...` → Associer Git**, dépôt `https://github.com/brunoklapita/qg-famille`, branche `main` (dépôt public, pas de clé SSH).
3. Copie l'**URL de webhook** d'OVH dans GitHub : **Settings → Webhooks → Add webhook**, type `application/json`, événement *push*. Sans webhook, clique sur **Déployer** dans Multisite.
4. Passe à [Choisir les codes](#choisir-les-codes).

### Par FTP

1. Envoie tout le contenu du dossier, **fichiers cachés compris** (`.htaccess`, `data/.htaccess`, `seed/.htaccess`).
2. Vérifie que PHP peut écrire dans `data/` (droits `755`, ou `775` selon l'hébergeur).
3. Passe à [Choisir les codes](#choisir-les-codes).

### Choisir les codes

1. Ouvre `https://ton-sous-domaine/setup.php` et choisis un code parents et un code enfants (6 caractères minimum, différents).
2. `setup.php` se verrouille ensuite tout seul. En FTP, supprime-le par précaution ; en Git, laisse-le.
3. Dans le QG, en mode parent : **✨ Plus → 🔑 Codes des enfants** pour donner un code à chaque enfant. Le code enfants commun est alors désactivé.

## 👨‍👩‍👧‍👦 Qui peut faire quoi

| | Parents | Enfants |
|---|---|---|
| Courses, agenda, sorties | tout | voir, ajouter, modifier ; pas de suppression de rendez-vous |
| Liste au Père Noël | tout | la leur seulement, avec un code personnel |
| Menus, maison, stock, anniversaires | tout | voir |
| Coin Noël 🎁 | tout | rien, le serveur refuse aussi |
| Codes, e-mails, sauvegarde, mises à jour | tout | rien |

Un appareil reste connecté 6 mois. Le 🔒 en haut à droite déconnecte.

## 🏃 Course à pied

Dans l'agenda, choisis **🏃 Course à pied** au lieu de **📅 Rendez-vous** : la course apparaît aussi dans l'onglet **Running**, avec distance, dénivelé et lieu. C'est le même événement : le modifier ou le supprimer d'un côté le change de l'autre. Une fois la course passée, note le chrono et la place avec ✏️ : l'allure et les records sur route se calculent tout seuls. **📥 Importer une liste de courses** (parents) en ajoute plusieurs d'un coup, sans doublon.

## 📱 Sur les téléphones

Safari ou Chrome : **Partager** ou **⋮**, puis **Sur l'écran d'accueil**. Hors connexion, le QG reste lisible mais pas modifiable. Les appareils se synchronisent toutes les 15 secondes.

## 🔔 Alertes et envois automatiques

| Quoi | Quand | Par |
|---|---|---|
| Ajout dans le QG (sauf courses et menus) | tout de suite | e-mail |
| Anniversaires | 7 jours avant, puis le jour J | e-mail, notification |
| Résumé de la semaine | dimanche dès 17 h, rattrapage lundi matin | e-mail |
| Sauvegarde | chaque semaine | e-mail |
| Rendez-vous avec une heure | environ 1 h avant | notification |
| Rendez-vous sans heure | la veille dès 18 h | notification |
| Rendez-vous ajoutés ou modifiés, courses, envies de Noël (parents), entretien | selon les choix de l'appareil | notification |

- **E-mails** : adresses et serveur SMTP se règlent dans **✨ Plus**. Outlook et Hotmail personnels refusent l'envoi par SMTP : utilise une adresse OVH (`ssl0.ovh.net`, port 465, SSL).
- **Notifications** : chaque appareil s'abonne dans **✨ Plus → 🔔 Notifications**. Sur iPhone et iPad, ajoute d'abord le QG à l'écran d'accueil (iOS 16.4 minimum).

### Tâche planifiée (cron)

Sans cron, les e-mails programmés attendent que quelqu'un ouvre le QG et les rappels par notification ne partent pas.

- **OVH** : commande `<dossier racine>/cron.php`, langage PHP 8.x, fréquence `0 * * * *`. OVH refuse plus d'un passage par heure ; cela suffit, car le rappel part dans les 75 minutes avant le rendez-vous.
- **Plus précis** : un service de cron externe peut appeler l'adresse affichée dans la carte Anniversaires.
- Rien n'est envoyé en double. En cas d'erreur, OVH t'écrit, et désactive la tâche après 10 échecs de suite.

## 📅 Calendrier (Outlook, Google, iPhone)

La carte **Agenda sur ton téléphone / Outlook** donne un lien d'abonnement avec les rendez-vous et les anniversaires. C'est l'application de calendrier qui décide quand relire le lien : dans Outlook, une modification peut mettre plusieurs heures à apparaître.

**Pour avoir de vrais rappels** : Outlook et Google ignorent en général ceux d'un calendrier abonné. Coche **📅 Mettre les rendez-vous dans le calendrier de ces adresses** dans **✨ Plus → 📧 Alertes e-mail** : chaque rendez-vous ajouté, modifié ou supprimé part alors en invitation, avec le rappel choisi dans le formulaire. Pour chaque adresse, choisis tous les rendez-vous, ou seulement ceux d'une personne et de toute la famille. Pour éviter les doublons, prends dans la carte **📆** un lien d'abonnement sans les invitations déjà reçues par cette adresse.

## ✨ Claude (facultatif, parents)

- **Rendez-vous** : une phrase ou la photo d'un mot de l'école, et Claude propose. Tu coches, tu corriges, tu ajoutes.
- **Menus** : une semaine composée selon le stock et l'agenda.
- **Réglage** : **✨ Plus → Claude dans le QG**, avec une clé API de [platform.claude.com](https://platform.claude.com). Elle est facturée à l'usage, à part de l'abonnement Claude. 40 demandes par jour au plus (`AI_DAILY` dans `ai.php`).
- **Envoyé à Anthropic** : ta phrase, ta photo et les prénoms ; pour les menus, le stock et l'agenda de la semaine. Jamais les listes de Noël. La clé reste sur le serveur.

## 🕰️ Revenir en arrière

**✨ Plus → Revenir en arrière** : le QG garde les versions des 30 derniers jours de chaque partie (une toutes les 10 minutes au plus, et toujours avant une suppression). Revenir à une version garde aussi l'état d'avant.

## 💾 Sauvegarde et restauration

**✨ Plus → Sauvegarde** : télécharger, recevoir par e-mail ou restaurer. Le fichier contient les données, **y compris le coin Noël**, mais ni les codes ni les réglages. Pour tout garder, copie `data/` par FTP (sans `sessions/`).

## 🔄 Mises à jour

- **Git** : automatiques.
- **FTP** : une notification prévient les parents, puis **✨ Plus → Mises à jour → Installer**. `data/` et `setup.php` ne sont jamais remplacés. Il faut l'extension PHP `zip` et les connexions sortantes (actives par défaut chez OVH).

## 🔐 Sécurité

- **`data/config.json` ne répond pas 403 ?** L'hébergeur ignore les `.htaccess` (nginx). Bloque `/data/` dans sa configuration, ou déplace `data/` hors du dossier web et modifie `DATA_DIR` dans `api.php` et `setup.php`.
- **Changer les codes des enfants** : **✨ Plus → 🔑 Codes des enfants**.
- **Changer le code parents** : **✨ Plus → 🔐 Code parents**. Les autres appareils des parents doivent se reconnecter ; codes des enfants, e-mails et liens restent. Code oublié : supprime `data/config.json` et repasse par `setup.php` (tous les réglages sont à refaire, les données restent).
- **Téléphone perdu, code divulgué** : change le code concerné, ou **🔐 Code parents → Déconnecter tous les autres appareils**. Changer ou supprimer le code d'un enfant déconnecte aussi ses appareils.
- Les codes sont hachés (bcrypt). Après 10 essais ratés, l'adresse IP est bloquée 15 minutes.
- Les notifications partent vides : l'appareil vient lire le message sur le serveur. Clés et abonnements sont dans `data/push.json`.

## 🧪 Développement

- Travaille sur la branche **`dev`**, jamais directement sur `main` : à chaque envoi, GitHub lance les tests, puis recopie `dev` sur `main` s'ils passent. OVH déploie `main`.
- Tests en local : `python3 tests/test_api.py` et `python3 tests/test_ecrans.py` (PHP, Chrome et `pip install playwright`).
- À chaque version, change le numéro dans `version.json` **et** les `?v=` d'`index.html` ; un test le vérifie.
- Code : `api.php` (données, comptes, e-mails), `push.php` (notifications), `ai.php` (Claude), `js/` et `app.css` (écrans).
