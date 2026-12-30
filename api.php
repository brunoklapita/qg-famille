<?php
/**
 * QG de la famille — API de stockage (PHP 7.4+)
 * Rôles : "parent" (tout) et "enfant" (lecture limitée, écriture courses/agenda/sorties).
 */
declare(strict_types=1);
date_default_timezone_set('Europe/Paris');
ini_set('display_errors', '0');
header_remove('X-Powered-By');

const DATA_DIR  = __DIR__ . '/data';
const DOCS      = ['menu', 'courses', 'agenda', 'noel', 'stock', 'maison', 'sorties', 'voeux', 'anniv'];
const KID_READ  = ['menu', 'courses', 'agenda', 'stock', 'maison', 'sorties', 'voeux', 'anniv']; // pas "noel"
const KID_WRITE = ['courses', 'agenda', 'sorties', 'voeux'];
const MAX_BODY  = 512 * 1024;           // 512 Ko par document
const SESSION_DAYS = 180;               // reste connecté 6 mois sur un appareil
const MAX_ATTEMPTS = 10;                // essais de code…
const ATTEMPT_WINDOW = 900;             // …par tranche de 15 minutes et par IP
// Constantes utilisées par le cron (qui s'exécute avant la fin du fichier) : déclarées ici, en haut.
const NO_ALERT_DOCS = ['menu', 'courses'];
const DOC_LABEL = ['courses' => '🛒 Courses', 'agenda' => '📅 Agenda', 'sorties' => '🗺️ Sorties', 'voeux' => '🎅 Envies du Père Noël', 'noel' => '🎁 Coin Noël', 'stock' => '🧊 Congélo et placards', 'maison' => '🏠 Carnet de la maison', 'anniv' => '🎂 Anniversaires'];
const FIELD_LABEL = ['date' => 'Date', 'endDate' => "Jusqu'au", 'time' => 'Heure', 'endTime' => 'Fin', 'who' => 'Pour', 'pour' => 'Pour', 'place' => 'Lieu', 'lieu' => 'Lieu', 'km' => 'Distance (km)', 'dplus' => 'Dénivelé + (m)',
    'type' => 'Type', 'qty' => 'Quantité', 'zone' => 'Rangement', 'prix' => 'Prix', 'lien' => 'Lien', 'every' => 'Tous les (jours)', 'last' => 'Dernier passage',
    'job' => 'Métier', 'tel' => 'Téléphone', 'note' => 'Note', 'idee' => 'Idée', 'statut' => 'Statut'];
const TITLE_KEYS = ['title', 'titre', 'name', 'idee'];
const LIST_LABEL = ['events' => 'Rendez-vous', 'items' => 'Éléments', 'gifts' => 'Idées cadeaux', 'tasks' => 'Tâches', 'contacts' => 'Contacts'];
const HISTORY_DAYS = 30;                // versions précédentes gardées dans data/history
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $payload): void {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}
function config(): ?array {
    $f = DATA_DIR . '/config.json';
    if (!is_file($f)) return null;
    $c = json_decode((string)file_get_contents($f), true);
    return is_array($c) ? $c : null;
}
/** Les identifiants (id, src) ne doivent contenir que lettres, chiffres, _ et - */
function validIds($v, int $depth = 0): bool {
    if ($depth > 12) return false;
    if (!is_array($v)) return true;
    foreach ($v as $k => $x) {
        if (($k === 'id' || $k === 'src') && !(is_string($x) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $x))) return false;
        if (is_array($x) && !validIds($x, $depth + 1)) return false;
    }
    return true;
}
function docPath(string $doc): string { return DATA_DIR . '/' . $doc . '.json'; }
function readDoc(string $doc): array {
    $f = docPath($doc);
    if (!is_file($f)) {                       // première utilisation : données de départ fournies avec l'appli
        $seed = __DIR__ . '/seed/' . $doc . '.json';
        $j = is_file($seed) ? json_decode((string)file_get_contents($seed), true) : null;
        return is_array($j) ? ['version' => 0, 'data' => $j] : ['version' => 0, 'data' => null];
    }
    $j = json_decode((string)file_get_contents($f), true);
    return is_array($j) ? $j : ['version' => 0, 'data' => null];
}

/** Écrit à côté puis remplace d'un coup : une écriture ratée (disque plein…) ne touche jamais au fichier existant. */
function putAtomic(string $file, string $content, int $mode = 0): bool {
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $content) !== strlen($content)) { @unlink($tmp); return false; }
    if ($mode) @chmod($tmp, $mode);
    if (!@rename($tmp, $file)) { @unlink($tmp); return false; }
    return true;
}
/** Enregistre un document (verrou déjà pris) : garde l'ancienne version, puis remplace. Renvoie la nouvelle version, 0 si échec. */
function writeDoc(string $doc, array $cur, array $data, bool $forceSnap = false): int {
    historyKeep($doc, $cur, $data, $forceSnap);
    $v = (int)$cur['version'] + 1;
    $j = json_encode(['version' => $v, 'data' => $data, 'updated' => date('c')], JSON_UNESCAPED_UNICODE);
    return $j !== false && putAtomic(docPath($doc), $j) ? $v : 0;
}
/** Titres des éléments d'un document : [id => titre] */
function docTitles($d, int $depth = 0): array {
    if (!is_array($d) || $depth > 6) return [];
    $r = [];
    if (isset($d['id']) && is_string($d['id'])) { foreach (['title', 'titre', 'name', 'idee', 'n'] as $k) if (!empty($d[$k]) && is_string($d[$k])) { $r[$d['id']] = $d[$k]; break; } if (!$r) $r[$d['id']] = ''; }
    foreach ($d as $x) if (is_array($x)) $r += docTitles($x, $depth + 1);
    return $r;
}
function historyFiles(string $doc): array { $l = glob(DATA_DIR . "/history/$doc/*.json") ?: []; rsort($l); return $l; }
/** Une copie toutes les 10 minutes au plus, et toujours quand des éléments disparaissent. */
function historyKeep(string $doc, array $cur, array $new, bool $force): void {
    if (!is_array($cur['data'] ?? null) || (int)$cur['version'] === 0) return;
    $files = historyFiles($doc); $now = time();
    $last = $files ? (int)basename($files[0]) : 0;
    $lost = array_diff_key(docTitles($cur['data']), docTitles($new)) || ($doc === 'menu' && ($cur['data']['weekStart'] ?? '') !== ($new['weekStart'] ?? ''));
    if (!$force && !$lost && $now - $last < 600) return;
    $dir = DATA_DIR . "/history/$doc"; if (!is_dir($dir)) @mkdir($dir, 0700, true);
    putAtomic("$dir/$now-" . (int)$cur['version'] . '.json', (string)json_encode($cur, JSON_UNESCAPED_UNICODE));
    foreach ($files as $i => $f) if ($i >= 300 || $now - (int)basename($f) > HISTORY_DAYS * 86400) @unlink($f);
}
/** Empreinte du code qui a ouvert la session : si le code change ou disparaît, l'appareil doit se reconnecter. */
function codeMark(array $cfg, string $role, ?string $kid): ?string {
    $h = null;
    if ($role === 'parent') $h = $cfg['parent_hash'] ?? null;
    elseif ($kid === null) $h = $cfg['kid_hash'] ?? null;
    else foreach ($cfg['kids'] ?? [] as $k) if (($k['name'] ?? '') === $kid) $h = $k['hash'] ?? null;
    return $h ? substr(hash('sha256', $h . '|' . ($cfg['epoch'] ?? '')), 0, 24) : null;
}

require __DIR__ . '/push.php';
require __DIR__ . '/ai.php';

$cfg = config();
if ($cfg === null) out(503, ['error' => 'not_configured', 'message' => "Ouvre setup.php pour choisir les codes."]);

/* --- Tâche planifiée (CRON OVH ou service externe) : rappels + sauvegarde sans que personne ne se connecte --- */
$action = $_GET['action'] ?? '';
if ($action === 'cron') {
    $okKey = isset($_GET['key']) && !empty($cfg['cron_key']) && hash_equals((string)$cfg['cron_key'], (string)$_GET['key']);
    if (PHP_SAPI !== 'cli' && !$okKey) out(403, ['error' => 'forbidden']);
    try { runDaily($cfg, true); } catch (Throwable $e) { if (PHP_SAPI === 'cli') { fwrite(STDERR, "cron: " . $e->getMessage() . "\n"); exit(1); } out(500, ['error' => 'cron', 'detail' => $e->getMessage(), 'at' => basename($e->getFile()) . ':' . $e->getLine()]); }
    try { pushScheduled(); } catch (Throwable $e) { if (PHP_SAPI === 'cli') { fwrite(STDERR, "push: " . $e->getMessage() . "\n"); exit(1); } }
    if (PHP_SAPI === 'cli') exit(0);   // silencieux : OVH n'envoie un e-mail qu'en cas de problème
    out(200, ['ok' => true, 'at' => date('c')]);
}

/* --- Flux iCal : abonnement calendrier, protégé par un lien secret --- */
if ($action === 'ical') {
    $k = (string)($_GET['key'] ?? '');
    if (empty($cfg['ical_key']) || !hash_equals((string)$cfg['ical_key'], $k)) { http_response_code(403); header('Content-Type: text/plain'); echo 'forbidden'; exit; }
    header('Content-Type: text/calendar; charset=utf-8');
    header('Content-Disposition: inline; filename="qg-famille.ics"');
    header('Cache-Control: no-cache, must-revalidate');
    echo buildIcal(invitedOf($cfg, (string)($_GET['sans'] ?? '')));
    exit;
}

/* --- Session --- */
$sessDir = DATA_DIR . '/sessions';
if (!is_dir($sessDir)) @mkdir($sessDir, 0700, true);
session_save_path($sessDir);
ini_set('session.gc_maxlifetime', (string)(SESSION_DAYS * 86400));
ini_set('session.use_strict_mode', '1');
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
      || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('qgfamille');
session_set_cookie_params([
    'lifetime' => SESSION_DAYS * 86400, 'path' => '/', 'secure' => $https,
    'httponly' => true, 'samesite' => 'Strict',
]);
session_start();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';
$role   = $_SESSION['role'] ?? null;

/* Protection CSRF : toutes les requêtes d'écriture doivent venir de l'appli */
if ($method !== 'GET' && ($_SERVER['HTTP_X_QG'] ?? '') !== '1') out(403, ['error' => 'csrf']);

/* --- Connexion --- */
if ($action === 'login' && $method === 'POST') {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'inconnu';
    $bin = @inet_pton($ip); if ($bin !== false && strlen($bin) === 16) $ip = bin2hex(substr($bin, 0, 8));   // IPv6 : un foyer entier (/64)
    $af = DATA_DIR . '/attempts.json';
    $fh = fopen($af, 'c+');
    flock($fh, LOCK_EX);
    $att = json_decode((string)stream_get_contents($fh), true) ?: [];
    $now = time();
    foreach ($att as $k => $v) if ($now - ($v['t'] ?? 0) > ATTEMPT_WINDOW) unset($att[$k]);
    $key = hash('sha256', $ip);
    if (($att[$key]['n'] ?? 0) >= MAX_ATTEMPTS) {
        flock($fh, LOCK_UN); fclose($fh);
        out(429, ['error' => 'too_many', 'message' => 'Trop d\'essais. Réessaie dans 15 minutes.']);
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    $code = is_array($body) ? (string)($body['code'] ?? '') : '';
    $newRole = null; $kidName = null;
    if ($code !== '' && password_verify($code, $cfg['parent_hash'])) $newRole = 'parent';
    elseif ($code !== '') {
        foreach (($cfg['kids'] ?? []) as $k) {
            if (password_verify($code, (string)$k['hash'])) { $newRole = 'enfant'; $kidName = (string)$k['name']; break; }
        }
        if ($newRole === null && !empty($cfg['kid_hash']) && password_verify($code, $cfg['kid_hash'])) $newRole = 'enfant';
    }
    if ($newRole === null) {
        $att[$key] = ['n' => ($att[$key]['n'] ?? 0) + 1, 't' => $att[$key]['t'] ?? $now];
    } else {
        unset($att[$key]);
    }
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($att));
    flock($fh, LOCK_UN); fclose($fh);
    if ($newRole === null) { usleep(800000); out(401, ['error' => 'bad_code', 'message' => 'Code incorrect.']); }
    session_regenerate_id(true);
    $_SESSION['role'] = $newRole;
    $_SESSION['kid'] = $kidName;
    $_SESSION['mark'] = codeMark($cfg, $newRole, $kidName);
    out(200, ['role' => $newRole, 'kid' => $kidName]);
}
if ($action === 'logout' && $method === 'POST') {
    $_SESSION = [];
    session_destroy();
    out(200, ['ok' => true]);
}
$kid = $_SESSION['kid'] ?? null;
/* Le code qui a ouvert cette session a changé, ou a été supprimé : reconnexion obligatoire */
if ($role !== null) {
    $mark = codeMark($cfg, (string)$role, $kid);
    if (!isset($_SESSION['mark']) && $mark !== null && empty($cfg['epoch'])) $_SESSION['mark'] = $mark;   // sessions d'avant la 1.26
    if ($mark === null || !hash_equals($mark, (string)($_SESSION['mark'] ?? ''))) { $_SESSION = []; session_destroy(); $role = null; }
}
if ($role === null) out(401, ['error' => 'login_required']);
/* --- Code parents et déconnexion générale --- */
if (($action === 'parentcode' || $action === 'logoutall') && $method === 'POST') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $b = json_decode((string)file_get_contents('php://input'), true); if (!is_array($b)) $b = [];
    if ($action === 'parentcode') {
        $new = (string)($b['new'] ?? '');
        if (!password_verify((string)($b['old'] ?? ''), $cfg['parent_hash'])) { usleep(800000); out(400, ['error' => 'bad_code', 'message' => 'Code actuel incorrect.']); }
        if (mb_strlen($new) < 8) out(400, ['error' => 'short', 'message' => 'Le nouveau code doit faire au moins 8 caractères.']);
        foreach ($cfg['kids'] ?? [] as $k) if (password_verify($new, (string)$k['hash'])) out(400, ['error' => 'dup', 'message' => 'Ce code est déjà celui de ' . $k['name'] . '.']);
        if (!empty($cfg['kid_hash']) && password_verify($new, $cfg['kid_hash'])) out(400, ['error' => 'dup', 'message' => 'Ce code est déjà celui des enfants.']);
        $cfg['parent_hash'] = password_hash($new, PASSWORD_DEFAULT);
    } else $cfg['epoch'] = bin2hex(random_bytes(6));
    if (!saveConfig($cfg)) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    session_regenerate_id(true); $_SESSION['mark'] = codeMark($cfg, 'parent', null);   // cet appareil reste connecté
    out(200, ['ok' => true]);
}
session_write_close();   // la suite peut durer (e-mails, Claude) : ne pas bloquer les autres requêtes de l'appareil
if ($action === 'me') outThen(['role' => $role, 'kid' => $kid], fn() => runDaily($cfg));

/* --- Envoi d'e-mail (alertes) --- */
function mimeBody(string $text, ?string $html, ?array $attach = null): array {   // [en-têtes Content-*, corps]
    $part = function (string $type, string $content) { return "Content-Type: $type; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($content)); };
    if ($html === null && !$attach) return ["Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64", chunk_split(base64_encode($text))];
    $b = 'qg' . bin2hex(random_bytes(8));
    if (!empty($attach['method']))   // invitation : le calendrier est une 3e version du message, c'est ce que lisent Outlook et Gmail
        return ["Content-Type: multipart/alternative; boundary=\"$b\"", "--$b\r\n" . $part('text/plain', $text) . "--$b\r\n" . $part('text/html', (string)$html) . "--$b\r\n" . $part('text/calendar; method=' . $attach['method'], (string)$attach['content']) . "--$b--\r\n"];
    $alt = $html === null ? $part('text/plain', $text)
        : (function () use ($b, $part, $text, $html) { $a = $b . 'a'; return "Content-Type: multipart/alternative; boundary=\"$a\"\r\n\r\n--$a\r\n" . $part('text/plain', $text) . "--$a\r\n" . $part('text/html', $html) . "--$a--\r\n"; })();
    if (!$attach) return ["Content-Type: multipart/alternative; boundary=\"{$b}a\"", substr($alt, strpos($alt, "\r\n\r\n") + 4)];
    $fn = preg_replace('/[^A-Za-z0-9._-]/', '_', (string)$attach['name']);
    $body = "--$b\r\n$alt--$b\r\nContent-Type: " . ($attach['type'] ?? 'application/octet-stream') . "; name=\"$fn\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"$fn\"\r\n\r\n"
          . chunk_split(base64_encode((string)$attach['content'])) . "--$b--\r\n";
    return ["Content-Type: multipart/mixed; boundary=\"$b\"", $body];
}
function smtpSend(array $c, string $to, string $subject, string $body, ?string &$err, ?string $html = null, ?array $attach = null): bool {
    $host = (string)($c['host'] ?? ''); $port = (int)($c['port'] ?? 587); $sec = (string)($c['secure'] ?? 'tls');
    $remote = ($sec === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port;
    $fp = @stream_socket_client($remote, $en, $es, 10);
    if (!$fp) { $err = "Connexion impossible à $host:$port ($es)"; return false; }
    stream_set_timeout($fp, 10);
    $read = function () use ($fp) { $r = ''; while (($l = fgets($fp, 515)) !== false) { $r .= $l; if (strlen($l) < 4 || $l[3] === ' ') break; } return $r; };
    $cmd = function (string $x, string $ok) use ($fp, $read, &$err) {
        if ($x !== '') fwrite($fp, $x . "\r\n");
        $r = $read();
        if (strpos($r, $ok) !== 0) { $err = trim(preg_replace('/\s+/', ' ', $r)) ?: 'Pas de réponse du serveur'; return false; }
        return true;
    };
    $ehlo = preg_replace('/[^a-z0-9.-]/i', '', $_SERVER['HTTP_HOST'] ?? 'localhost') ?: 'localhost';
    $from = (string)($c['from'] ?: $c['user']);
    $ok = $cmd('', '220') && $cmd("EHLO $ehlo", '250');
    if ($ok && $sec === 'tls') {
        $ok = $cmd('STARTTLS', '220');
        if ($ok && !@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) { $err = 'Échec STARTTLS'; $ok = false; }
        if ($ok) $ok = $cmd("EHLO $ehlo", '250');
    }
    if ($ok && ($c['user'] ?? '') !== '') {
        $ok = $cmd('AUTH LOGIN', '334') && $cmd(base64_encode($c['user']), '334') && $cmd(base64_encode((string)($c['pass'] ?? '')), '235');
        if (!$ok && strpos((string)$err, '535') !== false) $err = 'Identifiant ou mot de passe refusé (535)';
    }
    $ok = $ok && $cmd("MAIL FROM:<$from>", '250') && $cmd("RCPT TO:<$to>", '250') && $cmd('DATA', '354');
    if ($ok) {
        [$ct, $mb] = mimeBody($body, $html, $attach);
        $msg = "From: QG famille <$from>\r\nTo: <$to>\r\nSubject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\nDate: " . date('r') . "\r\nMIME-Version: 1.0\r\n$ct\r\n\r\n" . $mb;
        fwrite($fp, $msg . "\r\n.\r\n");
        $ok = $cmd('', '250');
    }
    if ($fp) { @fwrite($fp, "QUIT\r\n"); fclose($fp); }
    return $ok;
}
function notifyMail(string $to, string $subject, string $body, ?string &$err = null, ?string $html = null, ?array $attach = null): bool {
    $cfg = config() ?: [];
    $smtp = $cfg['smtp'] ?? null;
    if (is_array($smtp) && !empty($smtp['host'])) return smtpSend($smtp, $to, $subject, $body, $err, $html, $attach);
    $host = preg_replace('/^www\./', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    $host = preg_replace('/[^a-z0-9.-]/i', '', $host);
    [$ct, $mb] = mimeBody($body, $html, $attach);
    $headers = "From: QG famille <noreply@$host>\r\nMIME-Version: 1.0\r\n$ct\r\nX-Mailer: QG";
    $ok = @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $mb, $headers);
    if (!$ok) $err = 'mail() du serveur a échoué';
    return $ok;
}
function notifyList(array $cfg): array {
    $l = $cfg['notify_emails'] ?? (empty($cfg['notify_email']) ? [] : [$cfg['notify_email']]);
    return array_values(array_filter(array_map('strval', (array)$l)));
}
function fmtVal(string $k, $v): string {
    if (is_bool($v) || $v === '' || $v === null || is_array($v)) return '';
    $v = (string)$v;
    if (in_array($k, ['date', 'endDate', 'last'], true) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) return "$m[3]/$m[2]/$m[1]";
    if ($k === 'prix') return ((float)$v > 0) ? rtrim(rtrim(number_format((float)$v, 2, ',', ' '), '0'), ',') . ' €' : '';
    return mb_substr($v, 0, 300);
}
/* Éléments (avec id) présents dans $new et absents de $old : [['list'=>..., 'title'=>..., 'fields'=>[libellé=>valeur]]] */
function addedItems(array $old, array $new): array {
    $res = [];
    foreach ($new as $key => $arr) {
        if (!is_array($arr) || $arr !== array_values($arr)) continue;
        $had = [];
        foreach (($old[$key] ?? []) as $x) if (is_array($x) && isset($x['id'])) $had[$x['id']] = true;
        foreach ($arr as $x) {
            if (!is_array($x) || !isset($x['id']) || isset($had[$x['id']])) continue;
            $title = '(sans titre)';
            foreach (TITLE_KEYS as $t) if (!empty($x[$t]) && is_string($x[$t])) { $title = mb_substr($x[$t], 0, 100); break; }
            $fields = [];
            foreach (FIELD_LABEL as $k => $lab) { $v = fmtVal($k, $x[$k] ?? null); if ($v !== '') $fields[$lab] = $v; }
            if (!empty($x['star'])) $fields['Envie'] = '⭐ en priorité';
            $res[] = ['list' => LIST_LABEL[$key] ?? ucfirst($key), 'title' => $title, 'fields' => $fields];
        }
    }
    return $res;
}
function h(string $x): string { return htmlspecialchars($x, ENT_QUOTES, 'UTF-8'); }
function buildAlert(string $who, string $docLabel, array $added, string $url): array {   // [texte, html]
    $n = count($added);
    $txt = "$who a ajouté " . ($n > 1 ? "$n éléments" : 'un élément') . " dans « $docLabel » :\n";
    $cards = '';
    foreach (array_slice($added, 0, 10) as $a) {
        $txt .= "\n• " . $a['title'] . "\n";
        $rows = '';
        foreach ($a['fields'] as $lab => $val) {
            $txt .= "   $lab : $val\n";
            $v = ($lab === 'Lien' && preg_match('#^https?://#i', $val)) ? '<a href="' . h($val) . '" style="color:#2a7f96">' . h(mb_strimwidth($val, 0, 50, '…')) . '</a>' : h($val);
            $rows .= '<tr><td style="padding:3px 12px 3px 0;color:#7a8791;font-size:13px;white-space:nowrap;vertical-align:top">' . h($lab) . '</td><td style="padding:3px 0;color:#1d2a33;font-size:14px">' . $v . '</td></tr>';
        }
        $cards .= '<div style="background:#f4f8fa;border-left:4px solid #5db3c9;border-radius:8px;padding:12px 14px;margin:0 0 10px"><div style="font-size:16px;font-weight:bold;color:#1d2a33">' . h($a['title']) . '</div>'
            . ($rows ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px">' . $rows . '</table>' : '') . '</div>';
    }
    if ($n > 10) { $txt .= "\n… et " . ($n - 10) . " autre(s).\n"; $cards .= '<div style="color:#7a8791;font-size:13px">… et ' . ($n - 10) . ' autre(s).</div>'; }
    $txt .= "\nOuvrir le QG : $url\n";
    $html = '<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:0;background:#e9f0f3;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9f0f3;padding:20px 10px"><tr><td align="center">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden">'
        . '<tr><td style="background:#2a7f96;padding:18px 22px;color:#ffffff"><div style="font-size:13px;opacity:.85">🏠 Le QG de la famille</div><div style="font-size:20px;font-weight:bold;margin-top:2px">' . h($docLabel) . '</div></td></tr>'
        . '<tr><td style="padding:20px 22px"><p style="margin:0 0 14px;font-size:15px;color:#1d2a33"><b>' . h($who) . '</b> a ajouté ' . ($n > 1 ? "$n éléments" : 'un élément') . ' :</p>' . $cards
        . '<p style="margin:18px 0 4px;text-align:center"><a href="' . h($url) . '" style="background:#2a7f96;color:#ffffff;text-decoration:none;padding:11px 24px;border-radius:999px;font-weight:bold;font-size:14px;display:inline-block">Ouvrir le QG</a></p></td></tr>'
        . '<tr><td style="padding:12px 22px;background:#f4f8fa;color:#7a8791;font-size:12px;text-align:center">Alerte automatique · ' . h(date('d/m/Y à H:i')) . '</td></tr>'
        . '</table></td></tr></table></body></html>';
    return [$txt, $html];
}

/* --- Mail générique (bandeau + contenu + bouton) --- */
function buildMailHtml(string $kicker, string $title, string $inner, string $url, string $btn = 'Ouvrir le QG'): string {
    return '<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:0;background:#e9f0f3;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9f0f3;padding:20px 10px"><tr><td align="center">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden">'
        . '<tr><td style="background:#2a7f96;padding:18px 22px;color:#ffffff"><div style="font-size:13px;opacity:.85">' . h($kicker) . '</div><div style="font-size:20px;font-weight:bold;margin-top:2px">' . h($title) . '</div></td></tr>'
        . '<tr><td style="padding:20px 22px">' . $inner
        . '<p style="margin:18px 0 4px;text-align:center"><a href="' . h($url) . '" style="background:#2a7f96;color:#ffffff;text-decoration:none;padding:11px 24px;border-radius:999px;font-weight:bold;font-size:14px;display:inline-block">' . h($btn) . '</a></p></td></tr>'
        . '<tr><td style="padding:12px 22px;background:#f4f8fa;color:#7a8791;font-size:12px;text-align:center">Message automatique · ' . h(date('d/m/Y à H:i')) . '</td></tr>'
        . '</table></td></tr></table></body></html>';
}
function siteUrl(): string {
    $h = preg_replace('/[^a-z0-9.-]/i', '', $_SERVER['HTTP_HOST'] ?? '');
    if ($h !== '') return 'https://' . $h . '/';
    $c = config() ?: [];
    return (string)($c['site_url'] ?? '');
}

/* --- Sauvegarde : tous les documents (jamais config.json : codes et mot de passe SMTP) --- */
function backupBundle(): array {
    $docs = [];
    foreach (DOCS as $d) $docs[$d] = readDoc($d);
    return ['app' => 'qg-famille', 'version' => localVersion(), 'date' => date('c'), 'docs' => $docs];
}
function sendBackupMail(array $cfg, ?string &$err = null): bool {
    $dests = notifyList($cfg);
    if (!$dests) { $err = "Aucune adresse e-mail n'est renseignée dans les alertes."; return false; }
    $json = json_encode(backupBundle(), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    $att = ['name' => 'qg-sauvegarde-' . date('Y-m-d') . '.json', 'type' => 'application/json', 'content' => $json];
    $txt = "Voici la sauvegarde du QG de la famille (pièce jointe).\nGarde-la précieusement : pour la restaurer, onglet ✨ Plus → Sauvegarde → Restaurer.\n" . siteUrl();
    $html = buildMailHtml('🏠 Le QG de la famille', '💾 Sauvegarde', '<p style="margin:0 0 10px;font-size:15px;color:#1d2a33">Voici la sauvegarde du QG, en <b>pièce jointe</b>.</p><p style="margin:0;font-size:13px;color:#7a8791">Pour la restaurer : onglet ✨ Plus → Sauvegarde → Restaurer. Elle ne contient ni les codes ni le mot de passe SMTP.</p>', siteUrl());
    $ok = true;
    foreach ($dests as $d) { $e = null; if (!notifyMail($d, 'QG : sauvegarde du ' . date('d/m/Y'), $txt, $e, $html, $att)) { $ok = false; $err = $e; } }
    return $ok;
}

/* --- Anniversaires : prochain passage --- */
function nextBirthday(array $x, DateTimeImmutable $today): ?array {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', (string)($x['date'] ?? ''), $m)) return null;
    [$y, $mo, $da] = [(int)$m[1], (int)$m[2], (int)$m[3]];
    for ($yr = (int)$today->format('Y'); $yr <= (int)$today->format('Y') + 1; $yr++) {
        $dd = ($mo === 2 && $da === 29 && !checkdate(2, 29, $yr)) ? 28 : $da;
        $d = DateTimeImmutable::createFromFormat('!Y-n-j', "$yr-$mo-$dd");
        if ($d && $d >= $today) return ['days' => (int)$today->diff($d)->days, 'date' => $d, 'age' => empty($x['noyear']) ? $yr - $y : null];
    }
    return null;
}

/* --- Flux iCal (abonnement calendrier) --- */
function icalEsc(string $t): string { return str_replace(["\\", ";", ",", "\r\n", "\n", "\r"], ["\\\\", "\;", "\\,", "\\n", "\\n", ''], $t); }
function icalFold(string $l): string {
    $out = ''; $first = true;
    while (strlen($l) > 0) {
        $max = $first ? 75 : 74;
        $chunk = mb_strcut($l, 0, $max, 'UTF-8');
        $out .= ($first ? '' : "\r\n ") . $chunk;
        $l = substr($l, strlen($chunk)); $first = false;
    }
    return $out . "\r\n";
}
/* Rappel choisi dans le rendez-vous ('none' ou minutes avant ; 15 par défaut). Sans heure : 8 h le jour même, ou la veille à 18 h. */
function icalTrigger(array $e, bool $timed): string {
    $r = (string)($e['remind'] ?? ''); if ($r === 'none') return '';
    $min = in_array($r, ['0', '15', '30', '60', '120', '1440'], true) ? (int)$r : 15;
    if (!$timed) return $min === 1440 ? '-PT6H' : 'PT8H';
    return $min === 0 ? 'PT0S' : "-PT{$min}M";
}
function icalEvent($e, int $seq, string $mod, string $stamp, array $extra = [], bool $alarm = true): array {
    $tz = new DateTimeZone('Europe/Paris'); $utc = new DateTimeZone('UTC');
    if (!is_array($e) || empty($e['id']) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($e['date'] ?? ''))) return [];
    $date = $e['date']; $time = preg_match('/^\d{2}:\d{2}$/', (string)($e['time'] ?? '')) ? $e['time'] : '';
    $endDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($e['endDate'] ?? '')) ? $e['endDate'] : '';
    $endTime = preg_match('/^\d{2}:\d{2}$/', (string)($e['endTime'] ?? '')) ? $e['endTime'] : '';
    $L = ['BEGIN:VEVENT', 'UID:' . $e['id'] . '@qg-famille', 'DTSTAMP:' . $stamp, 'LAST-MODIFIED:' . $mod, 'SEQUENCE:' . $seq];
    if ($time === '') {
        $d0 = new DateTimeImmutable($date); $d1 = new DateTimeImmutable($endDate !== '' && $endDate >= $date ? $endDate : $date);
        $L[] = 'DTSTART;VALUE=DATE:' . $d0->format('Ymd'); $L[] = 'DTEND;VALUE=DATE:' . $d1->modify('+1 day')->format('Ymd');
    } else {
        $st = new DateTimeImmutable("$date $time", $tz);
        if ($endTime !== '') $en = new DateTimeImmutable((($endDate !== '' && $endDate >= $date) ? $endDate : $date) . " $endTime", $tz);
        elseif ($endDate !== '' && $endDate > $date) $en = new DateTimeImmutable("$endDate 23:59", $tz);
        else $en = $st->modify('+1 hour');
        if ($en <= $st) $en = $st->modify('+1 hour');
        $L[] = 'DTSTART:' . $st->setTimezone($utc)->format('Ymd\THis\Z'); $L[] = 'DTEND:' . $en->setTimezone($utc)->format('Ymd\THis\Z');
    }
    $L[] = 'SUMMARY:' . icalEsc((($e['kind'] ?? '') === 'run' ? '🏃 ' : '') . mb_substr((string)($e['title'] ?? 'Sans titre'), 0, 120));
    $desc = []; if (!empty($e['who']) && is_string($e['who'])) $desc[] = 'Pour : ' . $e['who'];
    foreach (['km' => 'km', 'dplus' => 'm D+'] as $k => $u) if (!empty($e[$k]) && is_numeric($e[$k])) $desc[] = str_replace('.', ',', (string)$e[$k]) . " $u";
    foreach (['place' => 'Lieu', 'lien' => 'Lien', 'note' => 'Note'] as $k => $lab) if (!empty($e[$k]) && is_string($e[$k])) $desc[] = "$lab : " . $e[$k];
    if ($desc) $L[] = 'DESCRIPTION:' . icalEsc(implode("\n", $desc));
    foreach ($extra as $l) $L[] = $l;
    // Un seul rappel, et en dernier : Outlook n'en garde qu'un et exige les VALARM après les propriétés
    $trg = icalTrigger($e, $time !== '');
    if ($trg !== '' && $alarm) foreach (['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' . icalEsc(mb_substr((string)($e['title'] ?? 'Rendez-vous'), 0, 80)), 'TRIGGER:' . $trg, 'END:VALARM'] as $l) $L[] = $l;
    $L[] = 'END:VEVENT';
    return $L;
}
/* Invitations : le rendez-vous arrive dans le vrai calendrier du destinataire (rappels compris), pas dans un calendrier abonné. */
function sendInvites(array $dests, array $names, array $old, array $new, int $seq, string $who): void {
    $idx = function (array $d) { $r = []; foreach (is_array($d['events'] ?? null) ? $d['events'] : [] as $e) if (is_array($e) && !empty($e['id'])) $r[(string)$e['id']] = $e; return $r; };
    $o = $idx($old); $n = $idx($new); $todo = []; $had = invited();
    foreach ($n + $o as $id => $e) {
        $gone = !isset($n[$id]);
        if (!$gone && isset($o[$id]) && icalEvent($o[$id], 0, '', '') === icalEvent($e, 0, '', '')) continue;
        if (!eventLive($e) && !eventLive($o[$id] ?? null)) continue;
        foreach ($dests as $d) {
            $has = in_array($d, (array)($had[$id] ?? []), true);
            if (!$gone && inviteFor($e, (string)($names[$d] ?? ''))) $todo[] = ['REQUEST', $e, $has, $d];
            elseif ($has) $todo[] = ['CANCEL', $e, true, $d];   // supprimé, ou ne concerne plus cette personne
        }
    }
    $from = inviteFrom(); $stamp = gmdate('Ymd\THis\Z'); $url = siteUrl();
    foreach (array_slice($todo, 0, 30) as [$m, $e, $known, $d]) {
        $id = (string)$e['id'];
        $title = trim(preg_replace('/\s+/u', ' ', (string)($e['title'] ?? 'Rendez-vous')));
        $when = fmtVal('date', $e['date'] ?? '') . (!empty($e['time']) ? ' à ' . $e['time'] : '');
        $subj = ($m === 'CANCEL' ? 'Annulé : ' : ($known ? 'Modifié : ' : '')) . mb_substr($title, 0, 80) . ' (' . $when . ')';
        if ($known) {
            $t = $m === 'REQUEST' ? 'Ce rendez-vous a été modifié.' : (isset($n[$id]) ? 'Ce rendez-vous ne te concerne plus.' : 'Ce rendez-vous est annulé.');
            $txt = "$t\n\n$title\n$when\n"; $html = '<div style="font-family:Arial,sans-serif;padding:16px"><p>' . h($t) . '</p>' . digestBlock($title, digestRow('Quand', $when) . digestRow('Qui', (string)($e['who'] ?? ''))) . '</div>';
        } else [$txt, $html] = buildAlert($who, DOC_LABEL['agenda'] ?? 'agenda', addedItems([], ['events' => [$e]]), $url);
        $extra = ['ORGANIZER;CN=QG de la famille:mailto:' . $from, 'ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:' . $d, 'STATUS:' . ($m === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED')];
        $ev = icalEvent($e, $seq, $stamp, $stamp, $extra, $m !== 'CANCEL'); if (!$ev) continue;
        $ics = implode('', array_map('icalFold', array_merge(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//QG famille//FR', 'CALSCALE:GREGORIAN', 'METHOD:' . $m], $ev, ['END:VCALENDAR'])));
        $err = null; if (!notifyMail($d, $subj, $txt, $err, $html, ['method' => $m, 'content' => $ics])) continue;
        invited(function ($c) use ($id, $d, $m) { $l = array_values(array_diff((array)($c[$id] ?? []), [$d])); if ($m === 'REQUEST') $l[] = $d; $c[$id] = $l; return $c; });
    }
}
function inviteFrom(): string {
    $c = (config() ?: [])['smtp'] ?? null;
    if (is_array($c) && !empty($c['host'])) return (string)($c['from'] ?: $c['user']);
    return 'noreply@' . preg_replace('/[^a-z0-9.-]/i', '', preg_replace('/^www\./', '', $_SERVER['HTTP_HOST'] ?? 'localhost'));
}
/* Rendez-vous partis en invitation : data/invites.json = {id: [adresses]}. Le lien « sans=<mailTag> » ne redonne pas ceux que cette adresse a déjà. */
function invited(?callable $change = null): array {
    $f = DATA_DIR . '/invites.json'; $h = @fopen($f, 'c+'); if (!$h) return [];
    flock($h, $change ? LOCK_EX : LOCK_SH);
    $cur = json_decode((string)stream_get_contents($h), true); if (!is_array($cur)) $cur = [];
    if ($change) { $cur = array_filter($change($cur)); ftruncate($h, 0); rewind($h); fwrite($h, json_encode((object)$cur)); fflush($h); }
    flock($h, LOCK_UN); fclose($h);
    return $cur;
}
function mailTag(string $mail): string { return substr(sha1(mb_strtolower($mail)), 0, 10); }   // dans le lien, à la place de l'adresse
function invitedOf(array $cfg, string $tag): array {   // [id => adresses]
    if ($tag === '') return [];
    $mine = array_filter(notifyList($cfg), fn($m) => mailTag($m) === $tag);
    return array_filter(invited(), fn($a) => array_intersect((array)$a, $mine));
}
/* Ce rendez-vous concerne-t-il le propriétaire de l'adresse ? (adresse sans prénom, ou rendez-vous de toute la famille : oui) */
function inviteFor(array $e, string $name): bool {
    if ($name === '') return true;
    $whos = array_filter(array_map('strval', (array)($e['whos'] ?? [])));
    if (!$whos) { $w = trim((string)($e['who'] ?? '')); if ($w === '' || $w === 'Toute la famille') return true; $whos = preg_split('/,\s*| et /u', $w); }
    foreach ($whos as $w) if (pushLc($w) === pushLc($name)) return true;
    return false;
}
function eventLive($e): bool { return is_array($e) && max((string)($e['date'] ?? ''), (string)($e['endDate'] ?? '')) >= date('Y-m-d'); }
/* Invitations coupées : un rendez-vous modifié ou supprimé revient dans l'abonnement, sinon l'ancienne version resterait seule visible. */
function forgetInvites(array $old, array $new): void {
    $n = []; foreach ($new['events'] ?? [] as $e) if (is_array($e) && !empty($e['id'])) $n[(string)$e['id']] = $e;
    $del = []; $had = invited();
    foreach ($old['events'] ?? [] as $e) if (is_array($e) && !empty($e['id']) && isset($had[$e['id']]) && (!isset($n[$e['id']]) || icalEvent($n[$e['id']], 0, '', '') !== icalEvent($e, 0, '', ''))) $del[] = (string)$e['id'];
    if ($del) invited(fn($c) => array_diff_key($c, array_flip($del)));
}
function buildIcal(array $skip = []): string {
    $lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//QG famille//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'X-WR-CALNAME:QG de la famille', 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
    $stamp = gmdate('Ymd\THis\Z');
    $ag = readDoc('agenda'); $seq = (int)($ag['version'] ?? 0);
    $mod = gmdate('Ymd\THis\Z', strtotime((string)($ag['updated'] ?? 'now')) ?: time());
    $evs = $ag['data']['events'] ?? [];
    foreach (is_array($evs) ? $evs : [] as $e) {
        if (is_array($e) && isset($skip[(string)($e['id'] ?? '')])) continue;
        foreach (icalEvent($e, $seq, $mod, $stamp) as $l) $lines[] = $l;
    }
    $today = new DateTimeImmutable('today');
    $bd = readDoc('anniv')['data']['items'] ?? [];
    foreach (is_array($bd) ? $bd : [] as $x) {
        if (!is_array($x) || empty($x['id'])) continue;
        $nb = nextBirthday($x, $today); if (!$nb) continue;
        foreach (['BEGIN:VEVENT', 'UID:' . $x['id'] . '@qg-famille-anniv', 'DTSTAMP:' . $stamp, 'DTSTART;VALUE=DATE:' . $nb['date']->format('Ymd'),
            'DTEND;VALUE=DATE:' . $nb['date']->modify('+1 day')->format('Ymd'), 'RRULE:FREQ=YEARLY', 'SUMMARY:' . icalEsc('🎂 Anniversaire de ' . mb_substr((string)($x['name'] ?? ''), 0, 60)),
            'TRANSP:TRANSPARENT', 'END:VEVENT'] as $l) $lines[] = $l;
    }
    $lines[] = 'END:VCALENDAR';
    return implode('', array_map('icalFold', $lines));
}

/* --- Résumé de la semaine (dimanche soir) --- */
function digestRow(string $l, string $r): string { return '<tr><td style="padding:4px 12px 4px 0;color:#7a8791;font-size:13px;white-space:nowrap;vertical-align:top">' . h($l) . '</td><td style="padding:4px 0;color:#1d2a33;font-size:14px">' . h($r) . '</td></tr>'; }
function digestBlock(string $title, string $rows): string { return '<div style="background:#f4f8fa;border-left:4px solid #5db3c9;border-radius:8px;padding:12px 14px;margin:0 0 12px"><div style="font-size:16px;font-weight:bold;color:#1d2a33;margin-bottom:4px">' . h($title) . '</div><table role="presentation" cellpadding="0" cellspacing="0">' . $rows . '</table></div>'; }
function buildDigest(DateTimeImmutable $mon): array {   // [texte, html]
    $sun = $mon->modify('+6 days'); $mk = $mon->format('Y-m-d'); $sk = $sun->format('Y-m-d');
    $fr = fn(DateTimeImmutable $d) => JOURS[(int)$d->format('N') - 1] . ' ' . $d->format('j/m');
    $txt = 'Semaine du ' . $mon->format('d/m') . ' au ' . $sun->format('d/m') . "\n"; $html = '';
    // Menus
    $menu = readDoc('menu')['data'] ?? [];
    $rows = ''; $t = '';
    if (is_array($menu) && ($menu['weekStart'] ?? '') === $mk && !empty($menu['labels']) && is_array($menu['labels'])) {
        foreach (['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as $i => $dk) {
            foreach (['m' => 'midi', 'd' => 'soir'] as $sk2 => $lab) {
                $lbl = $menu['labels'][$dk . '_' . $sk2] ?? null; if (!$lbl) continue;
                $day = JOURS[$i] . ($sk2 === 'm' ? ' midi' : ' soir');
                $rows .= digestRow($day, (string)$lbl); $t .= "• $day : $lbl\n";
            }
        }
    }
    if ($rows !== '') { $html .= digestBlock('🍽️ Menus', $rows); $txt .= "\n🍽️ MENUS\n$t"; }
    else { $html .= digestBlock('🍽️ Menus', digestRow('', "Le menu de cette semaine n'est pas encore prévu dans le QG.")); $txt .= "\n🍽️ MENUS\nLe menu de cette semaine n'est pas encore prévu dans le QG.\n"; }
    // Agenda
    $evs = []; foreach ((readDoc('agenda')['data']['events'] ?? []) as $e) {
        if (!is_array($e) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($e['date'] ?? ''))) continue;
        $end = (!empty($e['endDate']) && $e['endDate'] >= $e['date']) ? $e['endDate'] : $e['date'];
        if ($end >= $mk && $e['date'] <= $sk) $evs[] = $e;
    }
    usort($evs, fn($a, $b) => [$a['date'], $a['time'] ?? ''] <=> [$b['date'], $b['time'] ?? '']);
    $rows = ''; $t = '';
    foreach ($evs as $e) {
        $d = new DateTimeImmutable($e['date']);
        $when = $fr($d) . (!empty($e['endDate']) && $e['endDate'] > $e['date'] ? ' → ' . $fr(new DateTimeImmutable($e['endDate'])) : '') . (!empty($e['time']) ? ' · ' . $e['time'] : '');
        $what = mb_substr((string)($e['title'] ?? ''), 0, 100) . (!empty($e['who']) && is_string($e['who']) ? ' (' . $e['who'] . ')' : '');
        $rows .= digestRow($when, $what); $t .= "• $when : $what\n";
    }
    $html .= digestBlock('📅 Agenda', $rows !== '' ? $rows : digestRow('', 'Rien de prévu pour le moment.')); $txt .= "\n📅 AGENDA\n" . ($t !== '' ? $t : "Rien de prévu pour le moment.\n");
    // Anniversaires
    $rows = ''; $t = '';
    foreach ((readDoc('anniv')['data']['items'] ?? []) as $x) {
        if (!is_array($x)) continue;
        $nb = nextBirthday($x, $mon); if (!$nb || $nb['date'] > $sun) continue;
        $name = mb_substr((string)($x['name'] ?? ''), 0, 60) . ($nb['age'] !== null ? ' (' . $nb['age'] . ' ans)' : '');
        $rows .= digestRow($fr($nb['date']), '🎂 ' . $name); $t .= '• ' . $fr($nb['date']) . " : $name\n";
    }
    if ($rows !== '') { $html .= digestBlock('🎂 Anniversaires', $rows); $txt .= "\n🎂 ANNIVERSAIRES\n$t"; }
    $url = siteUrl();
    return [$txt . "\n$url\n", buildMailHtml('🏠 Le QG de la famille', 'Ta semaine du ' . $mon->format('d/m') . ' au ' . $sun->format('d/m'), $html, $url)];
}
function sendDigest(array $cfg, DateTimeImmutable $mon, ?string &$err = null): bool {
    $dests = notifyList($cfg);
    if (!$dests) { $err = "Aucune adresse e-mail n'est renseignée dans les alertes."; return false; }
    [$txt, $html] = buildDigest($mon);
    $ok = true; $sub = '📅 Ta semaine au QG (du ' . $mon->format('d/m') . ')';
    foreach ($dests as $d) { $e = null; if (!notifyMail($d, $sub, $txt, $e, $html)) { $ok = false; $err = $e; } }
    return $ok;
}

/* --- Tâches de fond : rappels d'anniversaire + sauvegarde hebdo (déclenchées par l'usage, 1x/heure max) --- */
function runDaily(array $cfg, bool $force = false): void {
    $f = DATA_DIR . '/daily.json';
    $fh = @fopen($f, 'c+'); if (!$fh) return;
    if (!flock($fh, LOCK_EX | LOCK_NB)) { fclose($fh); return; }
    $st = json_decode((string)stream_get_contents($fh), true); if (!is_array($st)) $st = [];
    $now = time();
    if (!$force && $now - (int)($st['checked'] ?? 0) < 3600) { flock($fh, LOCK_UN); fclose($fh); return; }
    $st['checked'] = $now;
    $dests = notifyList($cfg);
    if ($dests) {
        $today = new DateTimeImmutable('today');
        $due = [];
        $items = readDoc('anniv')['data']['items'] ?? [];
        foreach (is_array($items) ? $items : [] as $x) {
            if (!is_array($x) || empty($x['id'])) continue;
            $nb = nextBirthday($x, $today);
            if (!$nb || $nb['days'] > 7) continue;
            $key = $x['id'] . ':' . $nb['date']->format('Y-m-d');
            $key0 = $key . ':j0';
            $send = false;
            if (!isset($st['sent'][$key])) { $st['sent'][$key] = $now; $send = true; }
            if ($nb['days'] === 0 && !isset($st['sent'][$key0])) { $st['sent'][$key0] = $now; $send = true; }
            if ($send) $due[] = [$x, $nb];
        }
        foreach (($st['sent'] ?? []) as $k => $t) if ($now - (int)$t > 40 * 86400) unset($st['sent'][$k]);
        if ($due) {
            usort($due, fn($a, $b) => $a[1]['days'] <=> $b[1]['days']);
            $txt = "🎂 Anniversaires à venir :\n"; $rows = '';
            foreach ($due as [$x, $nb]) {
                $when = $nb['days'] === 0 ? "AUJOURD'HUI" : ($nb['days'] === 1 ? 'demain' : 'dans ' . $nb['days'] . ' jours');
                $age = $nb['age'] !== null ? ' (' . $nb['age'] . ' ans)' : '';
                $name = mb_substr((string)($x['name'] ?? ''), 0, 60);
                $txt .= "\n• $name$age : $when, le " . $nb['date']->format('d/m');
                $rows .= '<div style="background:#f4f8fa;border-left:4px solid #e8a33d;border-radius:8px;padding:12px 14px;margin:0 0 10px"><div style="font-size:16px;font-weight:bold;color:#1d2a33">🎂 ' . h($name) . h($age) . '</div><div style="font-size:14px;color:#1d2a33;margin-top:3px">' . h($when) . ' · le ' . h($nb['date']->format('d/m')) . '</div></div>';
            }
            $html = buildMailHtml('🏠 Le QG de la famille', '🎂 Anniversaires', $rows, siteUrl());
            foreach ($dests as $d) { $e = null; notifyMail($d, '🎂 Anniversaire à souhaiter !', $txt . "\n\n" . siteUrl(), $e, $html); }
        }
        // résumé de la semaine : dimanche dès 17h (rattrapage le lundi matin)
        $dow = (int)date('N'); $hr = (int)date('G');
        if (($dow === 7 && $hr >= 17) || ($dow === 1 && $hr < 12)) {
            $mon = $dow === 7 ? $today->modify('+1 day') : $today;
            $dk = $mon->format('Y-m-d');
            if (($st['digest'] ?? '') !== $dk) { $st['digest'] = $dk; $e = null; sendDigest($cfg, $mon, $e); }
        }
        // sauvegarde hebdomadaire (la première fois : on démarre le compteur sans rien envoyer)
        if (!isset($st['backup'])) $st['backup'] = $now;
        elseif ($now - (int)$st['backup'] >= 7 * 86400) { $e = null; if (sendBackupMail($cfg, $e)) $st['backup'] = $now; }
    }
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($st)); flock($fh, LOCK_UN); fclose($fh);
}

/* --- Codes individuels des enfants (parents uniquement) --- */
function saveConfig(array $c): bool {
    $j = json_encode($c); return $j !== false && putAtomic(DATA_DIR . '/config.json', $j, 0600);
}
if ($action === 'kids') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $list = function () use (&$cfg) { return ['kids' => array_values(array_map(fn($k) => $k['name'], $cfg['kids'] ?? [])), 'shared' => !empty($cfg['kid_hash'])]; };
    if ($method === 'GET') out(200, $list());
    $b = json_decode((string)file_get_contents('php://input'), true);
    $op = is_array($b) ? (string)($b['op'] ?? '') : '';
    $name = is_array($b) ? trim((string)($b['name'] ?? '')) : '';
    if (!preg_match('/^[\p{L}][\p{L} \'-]{0,19}$/u', $name) && $op !== 'unshare') out(400, ['error' => 'bad_name', 'message' => 'Prénom invalide.']);
    $kids = $cfg['kids'] ?? [];
    if ($op === 'set') {
        $code = (string)($b['code'] ?? '');
        if (mb_strlen($code) < 6) out(400, ['error' => 'short', 'message' => 'Le code doit faire au moins 6 caractères.']);
        if (password_verify($code, $cfg['parent_hash'])) out(400, ['error' => 'dup', 'message' => 'Ce code est déjà celui des parents.']);
        foreach ($kids as $k) if ($k['name'] !== $name && password_verify($code, (string)$k['hash'])) out(400, ['error' => 'dup', 'message' => 'Ce code est déjà utilisé par ' . $k['name'] . '.']);
        $kids = array_values(array_filter($kids, fn($k) => $k['name'] !== $name));
        $kids[] = ['name' => $name, 'hash' => password_hash($code, PASSWORD_DEFAULT)];
        $cfg['kids'] = $kids;
        unset($cfg['kid_hash']);            // dès qu'un code individuel existe, le code commun disparaît
    } elseif ($op === 'delete') {
        $cfg['kids'] = array_values(array_filter($kids, fn($k) => $k['name'] !== $name));
    } elseif ($op === 'unshare') {
        unset($cfg['kid_hash']);
    } else out(400, ['error' => 'op']);
    if (!saveConfig($cfg)) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    out(200, $list());
}

/* --- Lien d'abonnement calendrier (parents) --- */
if ($action === 'icalkey') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $b = $method === 'POST' ? json_decode((string)file_get_contents('php://input'), true) : [];
    if (empty($cfg['ical_key']) || (is_array($b) && ($b['op'] ?? '') === 'regen')) {
        $cfg['ical_key'] = bin2hex(random_bytes(16));
        if (!saveConfig($cfg)) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    }
    out(200, ['url' => siteUrl() . 'api.php?action=ical&key=' . $cfg['ical_key']]);
}
/* --- Résumé de la semaine, envoi immédiat (parents) --- */
if ($action === 'digest' && $method === 'POST') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $t = new DateTimeImmutable('today'); $err = null;
    $ok = sendDigest($cfg, $t->modify('monday this week') < $t && (int)date('N') >= 5 ? $t->modify('next monday') : $t->modify('monday this week'), $err);
    out($ok ? 200 : 500, $ok ? ['sent' => true] : ['error' => 'mail', 'message' => $err ?: "L'envoi a échoué."]);
}

/* --- Sauvegarde / restauration (parents uniquement) --- */
if ($action === 'backup') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    if ($method === 'GET') {
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Disposition: attachment; filename="qg-sauvegarde-' . date('Y-m-d') . '.json"');
        echo json_encode(backupBundle(), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit;
    }
    $err = null;
    $ok = sendBackupMail($cfg, $err);
    out($ok ? 200 : 500, $ok ? ['sent' => true] : ['error' => 'mail', 'message' => $err ?: "L'envoi a échoué."]);
}
if ($action === 'restore' && $method === 'POST') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $raw = (string)file_get_contents('php://input', false, null, 0, 8 * 1024 * 1024 + 1);
    if (strlen($raw) > 8 * 1024 * 1024) out(413, ['error' => 'too_large']);
    $b = json_decode($raw, true);
    if (!is_array($b) || ($b['app'] ?? '') !== 'qg-famille' || !is_array($b['docs'] ?? null)) out(400, ['error' => 'bad_file', 'message' => "Ce fichier n'est pas une sauvegarde du QG."]);
    $todo = [];
    foreach ($b['docs'] as $name => $d) {
        if (!in_array($name, DOCS, true) || !is_array($d) || !array_key_exists('data', $d) || $d['data'] === null) continue;
        if (!is_array($d['data']) || !validIds($d['data']) || strlen((string)json_encode($d['data'])) > MAX_BODY) out(400, ['error' => 'bad_file', 'message' => "Document « $name » invalide."]);
        $todo[$name] = $d['data'];
    }
    if (!$todo) out(400, ['error' => 'bad_file', 'message' => 'Aucun document à restaurer.']);
    foreach ($todo as $name => $data) {
        $lock = fopen(docPath($name) . '.lock', 'c'); flock($lock, LOCK_EX);
        $cur = readDoc($name);
        $v = writeDoc($name, $cur, $data, true);
        flock($lock, LOCK_UN); fclose($lock);
        if (!$v) out(500, ['error' => 'write', 'message' => "Écriture impossible pour « $name »."]);
    }
    out(200, ['restored' => array_keys($todo)]);
}
/* --- Versions précédentes (parents) --- */
if ($action === 'history') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $b = $method === 'POST' ? json_decode((string)file_get_contents('php://input'), true) : $_GET;
    $name = is_array($b) ? (string)($b['name'] ?? '') : '';
    if (!in_array($name, DOCS, true)) out(404, ['error' => 'unknown_doc']);
    if ($method === 'GET') {
        $now = docTitles(readDoc($name)['data'] ?? []); $list = [];
        foreach (array_slice(historyFiles($name), 0, 60) as $f) {
            $t = docTitles(json_decode((string)file_get_contents($f), true)['data'] ?? []);
            $list[] = ['id' => basename($f, '.json'), 'at' => (int)basename($f), 'count' => count($t), 'more' => array_values(array_slice(array_filter(array_diff_key($t, $now)), 0, 5))];
        }
        out(200, ['list' => $list, 'days' => HISTORY_DAYS]);
    }
    $id = (string)($b['id'] ?? '');
    $f = DATA_DIR . "/history/$name/$id.json";
    if (!preg_match('/^\d{1,12}-\d{1,9}$/', $id) || !is_file($f)) out(404, ['error' => 'unknown_version', 'message' => "Cette version n'existe plus."]);
    $old = json_decode((string)file_get_contents($f), true);
    if (!is_array($old['data'] ?? null)) out(500, ['error' => 'bad_file', 'message' => 'Version illisible.']);
    $lock = fopen(docPath($name) . '.lock', 'c'); flock($lock, LOCK_EX);
    $v = writeDoc($name, readDoc($name), $old['data'], true);
    flock($lock, LOCK_UN); fclose($lock);
    if (!$v) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    out(200, ['version' => $v]);
}

if (strncmp($action, 'ai_', 3) === 0) aiAction($action, $method, $cfg, (string)$role);

/* --- Notifications push (chaque appareil s'abonne lui-même) --- */
function outThen(array $payload, callable $after): void {   // répond tout de suite, envoie les push ensuite
    ignore_user_abort(true); @set_time_limit(40);
    $body = json_encode($payload, JSON_UNESCAPED_UNICODE);
    http_response_code(200);
    header('Content-Length: ' . strlen($body)); header('Connection: close');
    echo $body;
    while (ob_get_level()) @ob_end_flush();
    flush();
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    try { $after(); } catch (Throwable $e) {}
    exit;
}
if (strncmp($action, 'push_', 5) === 0) {
    if (!$role) out(401, ['error' => 'login']);
    $b = $method === 'POST' ? json_decode((string)file_get_contents('php://input'), true) : [];
    if (!is_array($b)) $b = [];
    $mine = fn(array $s) => ($s['role'] ?? '') === $role && ($role !== 'enfant' || ($s['kid'] ?? null) === $kid);
    if ($action === 'push_cfg' && $method === 'GET') {
        $id = preg_replace('/[^a-f0-9]/', '', (string)($_GET['id'] ?? ''));
        $res = pushState(function (&$st) use ($id, $mine) {
            $v = pushVapid($st); if (!$v) return null;
            $s = ($id !== '' && isset($st['subs'][$id]) && $mine($st['subs'][$id])) ? $st['subs'][$id] : null;
            return ['pub' => $v[1], 'sub' => $s ? ['name' => $s['name'] ?? '', 'prefs' => $s['prefs'] ?? []] : null];
        });
        if (!$res) out(500, ['error' => 'vapid', 'message' => "Le serveur n'a pas pu créer ses clés de notification (extension OpenSSL ?)."]);
        $res['defaults'] = pushDefaultPrefs($role);
        out(200, $res);
    }
    if ($action === 'push_sub' && $method === 'POST') {       // abonnement ou mise à jour des réglages
        $ep = (string)($b['endpoint'] ?? '');
        if (!pushEndpointOk($ep)) out(400, ['error' => 'bad_endpoint', 'message' => "Adresse de notification refusée."]);
        $name = $role === 'enfant' ? (string)$kid : trim(mb_substr(preg_replace('/[\x00-\x1f<>]/u', '', (string)($b['name'] ?? '')), 0, 40));
        $id = pushDevId($ep);
        $prefs = pushCleanPrefs($b['prefs'] ?? pushDefaultPrefs($role), $role);
        pushState(function (&$st) use ($id, $ep, $role, $kid, $name, $prefs) {
            $old = $st['subs'][$id] ?? [];
            $st['subs'][$id] = ['endpoint' => $ep, 'role' => $role, 'kid' => $role === 'enfant' ? $kid : null, 'name' => $name, 'prefs' => $prefs, 'created' => $old['created'] ?? time(), 'q' => $old['q'] ?? []];
        });
        out(200, ['id' => $id]);
    }
    if ($action === 'push_unsub' && $method === 'POST') {
        $id = preg_replace('/[^a-f0-9]/', '', (string)($b['id'] ?? ''));
        pushState(function (&$st) use ($id, $mine) { if (isset($st['subs'][$id]) && $mine($st['subs'][$id])) unset($st['subs'][$id]); });
        out(200, ['ok' => true]);
    }
    if ($action === 'push_test' && $method === 'POST') {
        $id = preg_replace('/[^a-f0-9]/', '', (string)($b['id'] ?? ''));
        $ok = pushState(function (&$st) use ($id, $mine) { return isset($st['subs'][$id]) && $mine($st['subs'][$id]); });
        if (!$ok) out(404, ['error' => 'unknown_sub', 'message' => "Cet appareil n'est pas (ou plus) abonné."]);
        outThen(['ok' => true], fn() => pushDispatch([[$id, ['t' => '🔔 Notifications activées', 'b' => 'Ça marche ! Tu recevras les alertes du QG ici.', 'tag' => 'qg-test']]]));
    }
    if ($action === 'push_pull' && $method === 'POST') {       // appelé par le service worker : un message par réveil
        $id = preg_replace('/[^a-f0-9]/', '', (string)($b['id'] ?? ''));
        $msg = pushState(function (&$st) use ($id, $mine) {
            if (!isset($st['subs'][$id]) || !$mine($st['subs'][$id])) return null;
            $q = $st['subs'][$id]['q'] ?? []; $m = array_shift($q); $st['subs'][$id]['q'] = $q;
            return $m ? ['t' => $m['t'], 'b' => $m['b'], 'tag' => $m['tag'] ?? ''] : null;
        });
        out(200, ['msg' => $msg]);
    }
    out(404, ['error' => 'unknown_action']);
}

/* --- Alertes e-mail (parents uniquement) --- */
if ($action === 'notify') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    $view = function () use (&$cfg) {
        $s = $cfg['smtp'] ?? [];
        return ['cal' => !empty($cfg['notify_cal']), 'who' => (object)($cfg['notify_who'] ?? []), 'tags' => (object)array_combine(notifyList($cfg), array_map('mailTag', notifyList($cfg))), 'email' => implode(', ', notifyList($cfg)), 'smtp' => ['host' => $s['host'] ?? '', 'port' => (int)($s['port'] ?? 587), 'secure' => $s['secure'] ?? 'tls', 'user' => $s['user'] ?? '', 'from' => $s['from'] ?? '', 'has_pass' => !empty($s['pass'])]];
    };
    if ($method === 'GET') {
        $changed = false;
        if (empty($cfg['cron_key'])) { $cfg['cron_key'] = bin2hex(random_bytes(16)); $changed = true; }
        $site = siteUrl();
        if ($site !== '' && ($cfg['site_url'] ?? '') !== $site) { $cfg['site_url'] = $site; $changed = true; }
        if ($changed) saveConfig($cfg);
        $v = $view(); $v['cron_url'] = $site . 'api.php?action=cron&key=' . $cfg['cron_key'];
        out(200, $v);
    }
    $b = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($b)) out(400, ['error' => 'bad_body']);
    $mails = array_values(array_unique(array_filter(preg_split('/[\s,;]+/', (string)($b['email'] ?? '')))));
    if (count($mails) > 5) out(400, ['error' => 'too_many', 'message' => '5 adresses maximum.']);
    foreach ($mails as $m) if (!filter_var($m, FILTER_VALIDATE_EMAIL) || strlen($m) > 120) out(400, ['error' => 'bad_email', 'message' => 'Adresse invalide : ' . mb_substr($m, 0, 60)]);
    unset($cfg['notify_email']);
    if (!$mails) unset($cfg['notify_emails']); else $cfg['notify_emails'] = $mails;
    if (is_array($b['who'] ?? null)) {
        $w = []; foreach ($mails as $m) if (is_string($b['who'][$m] ?? null) && trim($b['who'][$m]) !== '') $w[$m] = mb_substr(trim($b['who'][$m]), 0, 40);
        if ($w) $cfg['notify_who'] = $w; else unset($cfg['notify_who']);
    }
    if (isset($b['cal'])) { if ($b['cal'] === true) $cfg['notify_cal'] = true; else unset($cfg['notify_cal']); }
    $in = is_array($b['smtp'] ?? null) ? $b['smtp'] : [];
    $host = trim((string)($in['host'] ?? ''));
    if ($host === '') unset($cfg['smtp']);
    else {
        if (!preg_match('/^[a-z0-9.-]{3,100}$/i', $host)) out(400, ['error' => 'bad_host', 'message' => 'Serveur SMTP invalide.']);
        $from = trim((string)($in['from'] ?? ''));
        if ($from !== '' && !filter_var($from, FILTER_VALIDATE_EMAIL)) out(400, ['error' => 'bad_from', 'message' => 'Adresse d\'expédition invalide.']);
        $user = trim((string)($in['user'] ?? ''));
        if (preg_match('/[\r\n]/', $user)) out(400, ['error' => 'bad_user']);
        $pass = (string)($in['pass'] ?? '');
        if ($pass === '') $pass = (string)($cfg['smtp']['pass'] ?? '');   // vide = on garde l'ancien
        $sec = in_array($in['secure'] ?? '', ['ssl', 'tls', 'none'], true) ? $in['secure'] : 'tls';
        $port = (int)($in['port'] ?? 0); if ($port < 1 || $port > 65535) $port = $sec === 'ssl' ? 465 : 587;
        if ($from === '' && filter_var($user, FILTER_VALIDATE_EMAIL)) $from = $user;
        if ($from === '') out(400, ['error' => 'bad_from', 'message' => 'Indique une adresse d\'expédition.']);
        $cfg['smtp'] = ['host' => $host, 'port' => $port, 'secure' => $sec, 'user' => $user, 'pass' => $pass, 'from' => $from];
    }
    if (!saveConfig($cfg)) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    $res = $view(); $res['tested'] = false;
    if ($mails) {
        $res['tested'] = true; $res['sent'] = true; $errs = [];
        foreach ($mails as $m) {
            $err = null;
            if (!notifyMail($m, 'QG : alertes activées ✅', 'Parfait, tu recevras un e-mail à chaque ajout dans le QG (sauf courses et menus).', $err, '<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:20px;background:#f4f8fa;border-radius:12px"><h2 style="color:#2a7f96;margin:0 0 8px">🏠 Le QG de la famille</h2><p style="font-size:15px;color:#1d2a33">Alertes activées ✅<br>Tu recevras un e-mail à chaque ajout (sauf courses et menus).</p></div>')) { $res['sent'] = false; $errs[] = "$m : $err"; }
        }
        if (!$res['sent']) $res['error'] = implode(' | ', $errs);
    }
    out(200, $res);
}

/* --- Mises à jour depuis GitHub (parents uniquement) --- */
const REPO       = 'brunoklapita/qg-famille';
const BRANCH     = 'main';
const KEEP_LOCAL  = ['data', 'setup.php'];   // jamais remplacés par une mise à jour

function httpGet(string $url): ?string {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 60,
            CURLOPT_USERAGENT => 'QG-famille-updater', CURLOPT_SSL_VERIFYPEER => true]);
        $r = curl_exec($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
        return ($r !== false && $code === 200) ? (string)$r : null;
    }
    $ctx = stream_context_create(['http' => ['timeout' => 60, 'header' => "User-Agent: QG-famille-updater\r\n"]]);
    $r = @file_get_contents($url, false, $ctx);
    return $r === false ? null : $r;
}
function localVersion(): string {
    $v = json_decode((string)@file_get_contents(__DIR__ . '/version.json'), true);
    return is_array($v) ? (string)($v['version'] ?? '0') : '0';
}
function rmTree(string $dir): void {
    if (!is_dir($dir)) return;
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f)
        $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname());
    @rmdir($dir);
}
if ($action === 'version') {
    $out = ['local' => localVersion(), 'git' => is_dir(__DIR__ . '/.git')];
    if ($role === 'parent') {
        $remote = httpGet('https://raw.githubusercontent.com/' . REPO . '/' . BRANCH . '/version.json?t=' . time());
        $rv = $remote ? json_decode($remote, true) : null;
        $out['remote'] = is_array($rv) ? (string)($rv['version'] ?? '') : null;
        $out['notes']  = is_array($rv) ? (string)($rv['notes'] ?? '') : '';
    }
    out(200, $out);
}
if ($action === 'update' && $method === 'POST') {
    if ($role !== 'parent') out(403, ['error' => 'forbidden']);
    if (is_dir(__DIR__ . '/.git')) out(409, ['error' => 'git', 'message' => 'Le QG est déployé par Git chez OVH : les mises à jour arrivent toutes seules.']);
    if (!class_exists('ZipArchive')) out(500, ['error' => 'nozip', 'message' => "L'extension PHP zip n'est pas active sur l'hébergement."]);
    $zipData = httpGet('https://codeload.github.com/' . REPO . '/zip/refs/heads/' . BRANCH);
    if ($zipData === null) out(502, ['error' => 'download', 'message' => 'Téléchargement depuis GitHub impossible.']);
    $tmpZip = DATA_DIR . '/update.zip'; $tmpDir = DATA_DIR . '/update_tmp';
    rmTree($tmpDir); file_put_contents($tmpZip, $zipData);
    $zip = new ZipArchive();
    if ($zip->open($tmpZip) !== true) { @unlink($tmpZip); out(500, ['error' => 'badzip', 'message' => 'Archive illisible.']); }
    $zip->extractTo($tmpDir); $zip->close(); @unlink($tmpZip);
    $roots = glob($tmpDir . '/*', GLOB_ONLYDIR);
    $src = $roots[0] ?? null;
    if (!$src || !is_file($src . '/index.html') || !is_file($src . '/api.php')) { rmTree($tmpDir); out(500, ['error' => 'content', 'message' => 'Version téléchargée incomplète, rien n\'a été modifié.']); }
    $count = 0;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($src, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST);
    foreach ($it as $f) {
        $rel = ltrim(str_replace('\\', '/', substr($f->getPathname(), strlen($src))), '/');
        $top = explode('/', $rel)[0];
        if (in_array($top, KEEP_LOCAL, true) || $top === '.git' || $top === '.github' || $top === 'tests') continue;
        $dest = __DIR__ . '/' . $rel;
        if ($f->isDir()) { if (!is_dir($dest)) @mkdir($dest, 0755, true); continue; }
        $tmp = $dest . '.new';
        if (@copy($f->getPathname(), $tmp) && @rename($tmp, $dest)) $count++;
    }
    rmTree($tmpDir);
    out(200, ['ok' => true, 'version' => localVersion(), 'files' => $count]);
}


/* --- Documents --- */
$doc = (string)($_GET['doc'] ?? '');
if (!in_array($doc, DOCS, true)) out(404, ['error' => 'unknown_doc']);
$canRead  = $role === 'parent' || in_array($doc, KID_READ, true);
$canWrite = $role === 'parent' || in_array($doc, KID_WRITE, true);

$ownOnly = ($doc === 'voeux' && $role === 'enfant' && $kid !== null);
$seen = function (array $d) use ($ownOnly, $kid) {   // ce que la personne connectée a le droit de voir du document
    if ($ownOnly && is_array($d['data'])) $d['data']['items'] = array_values(array_filter($d['data']['items'] ?? [], fn($x) => is_array($x) && ($x['pour'] ?? '') === $kid));
    return $d;
};
if ($method === 'GET') {
    if (!$canRead) out(403, ['error' => 'forbidden']);
    out(200, $seen(readDoc($doc)));
}
if ($method === 'POST') {
    if (!$canWrite) out(403, ['error' => 'forbidden']);
    $raw = (string)file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if (strlen($raw) > MAX_BODY) out(413, ['error' => 'too_large']);
    $body = json_decode($raw, true);
    if (!is_array($body) || !isset($body['data']) || !is_array($body['data'])) out(400, ['error' => 'bad_body']);
    if (!validIds($body['data'])) out(400, ['error' => 'bad_id']);
    $base = (int)($body['version'] ?? 0);

    $lock = fopen(docPath($doc) . '.lock', 'c');
    flock($lock, LOCK_EX);
    $cur = readDoc($doc);
    if ($base !== (int)$cur['version']) {           // quelqu'un a écrit entre-temps
        flock($lock, LOCK_UN); fclose($lock);
        out(409, ['error' => 'conflict', 'version' => $cur['version'], 'data' => $seen($cur)['data']]);
    }
    $data = $body['data'];
    if ($ownOnly) {   // on garde les envies des autres, on remplace seulement celles de l'enfant connecté
        $others = array_filter(($cur['data']['items'] ?? []), fn($x) => is_array($x) && ($x['pour'] ?? '') !== $kid);
        $mine = array_map(function ($x) use ($kid) { $x['pour'] = $kid; return $x; }, array_filter($data['items'] ?? [], 'is_array'));
        $data = ['items' => array_values(array_merge($others, $mine))];
    }
    if ($role === 'enfant' && $doc === 'agenda') {   // les enfants ne peuvent pas supprimer de rendez-vous
        $ids = function ($d) { return array_values(array_filter(array_map(fn($e) => is_array($e) ? ($e['id'] ?? null) : null, $d['events'] ?? []))); };
        if (array_diff($ids($cur['data'] ?? []), $ids($data))) {
            flock($lock, LOCK_UN); fclose($lock);
            out(403, ['error' => 'no_delete', 'message' => 'Seuls les parents peuvent supprimer un rendez-vous.']);
        }
    }
    $v = writeDoc($doc, $cur, $data);
    flock($lock, LOCK_UN); fclose($lock);
    if (!$v) out(500, ['error' => 'write', 'message' => 'Écriture impossible dans data/.']);
    $dests = notifyList($cfg);
    $invite = $dests && $doc === 'agenda' && !empty($cfg['notify_cal']);
    $dev = preg_replace('/[^a-f0-9]/', '', (string)($_SERVER['HTTP_X_QG_DEV'] ?? ''));
    $old = is_array($cur['data']) ? $cur['data'] : [];
    $who = $role === 'parent' ? 'Un parent' : ($kid ?: 'Un enfant');
    outThen(['version' => $v], function () use ($doc, $old, $data, $role, $kid, $dev, $invite, $dests, $v, $cfg, $who) {
        try { pushAfterSave($doc, $old, $data, (string)$role, $kid, $dev); } catch (Throwable $e) {}   // un push raté ne doit pas empêcher les e-mails
        if ($dests && !in_array($doc, NO_ALERT_DOCS, true)) foreach ($dests as $d) {
            $forAlert = $data;   // ce qui part en invitation à cette personne n'est pas répété ici
            if ($invite) $forAlert['events'] = array_values(array_filter($data['events'] ?? [], fn($e) => !eventLive($e) || !inviteFor($e, (string)($cfg['notify_who'][$d] ?? ''))));
            $added = addedItems($old, $forAlert);
            if (!$added) continue;
            [$txt, $html] = buildAlert($who, DOC_LABEL[$doc] ?? $doc, $added, siteUrl()); $err = null;
            notifyMail($d, $who . ' a ajouté du nouveau dans le QG', $txt, $err, $html);
        }
        if ($invite) sendInvites($dests, (array)($cfg['notify_who'] ?? []), $old, $data, $v, $who);
        elseif ($doc === 'agenda') forgetInvites($old, $data);
    });
}
out(405, ['error' => 'method']);
