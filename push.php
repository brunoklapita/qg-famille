<?php
/**
 * QG de la famille — notifications push (Web Push sans bibliothèque).
 *
 * Principe : le serveur envoie un push VIDE (signé VAPID) au service de notification du navigateur.
 * Le service worker se réveille, redemande à api.php le message qui l'attend (session de l'appareil),
 * puis l'affiche. Rien de lisible ne transite donc par Google / Mozilla / Apple.
 */
if (!defined('DATA_DIR')) { http_response_code(403); exit; }

const PUSH_FILE  = DATA_DIR . '/push.json';
const PUSH_PREFS = ['agenda', 'rappel', 'veille', 'anniv', 'courses', 'noel', 'maison', 'discret'];
const PUSH_QMAX  = 20;                    // messages en attente par appareil
const PUSH_QAGE  = 3 * 86400;             // et pas plus vieux que 3 jours

function pushB64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

/** Accès verrouillé à data/push.json : $fn(array &$st) peut le modifier, il est réécrit ensuite. */
function pushState(callable $fn) {
    $fh = @fopen(PUSH_FILE, 'c+'); if (!$fh) return null;
    flock($fh, LOCK_EX);
    $st = json_decode((string)stream_get_contents($fh), true); if (!is_array($st)) $st = [];
    $before = json_encode($st);
    $res = $fn($st);
    $after = json_encode($st);
    if ($after !== $before) { ftruncate($fh, 0); rewind($fh); fwrite($fh, $after); }
    flock($fh, LOCK_UN); fclose($fh);
    return $res;
}

/** Clés VAPID (créées au premier usage). Renvoie [PEM privé, clé publique base64url] ou null. */
function pushVapid(array &$st): ?array {
    if (!empty($st['vapid']['pem']) && !empty($st['vapid']['pub'])) return [$st['vapid']['pem'], $st['vapid']['pub']];
    $k = @openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
    if (!$k || !@openssl_pkey_export($k, $pem)) return null;
    $d = openssl_pkey_get_details($k);
    if (empty($d['ec']['x']) || empty($d['ec']['y'])) return null;
    $pub = pushB64u("\x04" . str_pad($d['ec']['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['ec']['y'], 32, "\0", STR_PAD_LEFT));
    $st['vapid'] = ['pem' => $pem, 'pub' => $pub];
    return [$pem, $pub];
}

/** Signature ECDSA DER -> format brut R||S (64 octets) attendu par JWT ES256 */
function pushDerToRaw(string $der): string {
    $o = 2; if (ord($der[1]) & 0x80) $o += ord($der[1]) & 0x7f;
    $rl = ord($der[$o + 1]); $r = substr($der, $o + 2, $rl); $o += 2 + $rl;
    $sl = ord($der[$o + 1]); $s = substr($der, $o + 2, $sl);
    $fix = fn(string $x) => str_pad(ltrim($x, "\0"), 32, "\0", STR_PAD_LEFT);
    return $fix($r) . $fix($s);
}
function pushJwt(string $aud, string $pem, string $sub): ?string {
    $h = pushB64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $c = pushB64u(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => $sub]));
    if (!@openssl_sign("$h.$c", $der, $pem, OPENSSL_ALGO_SHA256)) return null;
    return "$h.$c." . pushB64u(pushDerToRaw($der));
}

/** Seuls les vrais services de notification des navigateurs sont acceptés (pas d'adresse arbitraire). */
function pushEndpointOk(string $ep): bool {
    $p = parse_url($ep);
    if (!$p || ($p['scheme'] ?? '') !== 'https' || empty($p['host']) || isset($p['port']) || strlen($ep) > 600) return false;
    return (bool)preg_match('/(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|notify\.windows\.com|push\.apple\.com)$/i', $p['host']);
}
function pushDevId(string $endpoint): string { return hash('sha256', $endpoint); }

function pushSubject(): string {
    $u = function_exists('siteUrl') ? siteUrl() : '';
    return $u !== '' ? rtrim($u, '/') : 'mailto:noreply@example.com';
}

/** Envoie un push vide à chaque endpoint (en parallèle). Renvoie [id => code HTTP, 0 si réseau KO]. */
function pushFire(array $eps, string $pem, string $pub): array {
    if (!$eps || !function_exists('curl_init')) return [];
    $mh = curl_multi_init(); $hs = []; $jwt = []; $sub = pushSubject();
    foreach ($eps as $id => $ep) {
        $p = parse_url($ep); $aud = $p['scheme'] . '://' . $p['host'];
        if (!isset($jwt[$aud])) $jwt[$aud] = pushJwt($aud, $pem, $sub);
        if (!$jwt[$aud]) continue;
        $c = curl_init($ep);
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => '', CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_HTTPHEADER => ['Authorization: vapid t=' . $jwt[$aud] . ', k=' . $pub, 'TTL: 3600', 'Urgency: normal', 'Content-Length: 0']]);
        curl_multi_add_handle($mh, $c); $hs[$id] = $c;
    }
    do { $st = curl_multi_exec($mh, $running); if ($running) curl_multi_select($mh, 1.0); } while ($running && $st === CURLM_OK);
    $codes = [];
    foreach ($hs as $id => $c) { $codes[$id] = (int)curl_getinfo($c, CURLINFO_HTTP_CODE); curl_multi_remove_handle($mh, $c); if (PHP_VERSION_ID < 80000) curl_close($c); }
    curl_multi_close($mh);
    return $codes;
}

/**
 * Met un message dans la file de chaque appareil visé, puis réveille ces appareils.
 * $targets : [[idAppareil, message], ...]  — message : ['t' => titre, 'b' => texte, 'tag' => regroupement]
 */
function pushDispatch(array $targets): void {
    if (!$targets) return;
    $now = time();
    $plan = pushState(function (&$st) use ($targets, $now) {
        $vap = pushVapid($st); if (!$vap) return null;
        $eps = [];
        foreach ($targets as [$id, $msg]) {
            if (!isset($st['subs'][$id])) continue;
            $q = array_values(array_filter($st['subs'][$id]['q'] ?? [], fn($m) => $now - (int)($m['at'] ?? 0) < PUSH_QAGE));
            $q[] = ['at' => $now, 't' => mb_substr((string)$msg['t'], 0, 80), 'b' => mb_substr((string)$msg['b'], 0, 200), 'tag' => (string)($msg['tag'] ?? '')];
            $st['subs'][$id]['q'] = array_slice($q, -PUSH_QMAX);
            $eps[$id] = $st['subs'][$id]['endpoint'];
        }
        return $eps ? ['eps' => $eps, 'pem' => $vap[0], 'pub' => $vap[1]] : null;
    });
    if (!$plan) return;
    // un réveil par message envoyé (le service worker en dépile un à chaque réveil)
    $count = array_count_values(array_map(fn($t) => $t[0], $targets));
    $dead = [];
    for ($round = 1; $round <= max($count); $round++) {
        $eps = array_filter($plan['eps'], fn($ep, $id) => ($count[$id] ?? 0) >= $round, ARRAY_FILTER_USE_BOTH);
        foreach (pushFire($eps, $plan['pem'], $plan['pub']) as $id => $code) if ($code === 404 || $code === 410) $dead[$id] = true;
    }
    if ($dead) pushState(function (&$st) use ($dead) { foreach ($dead as $id => $_) unset($st['subs'][$id]); });
}

/** Préférences : uniquement des booléens connus, et le coin Noël est réservé aux parents. */
function pushCleanPrefs($in, string $role): array {
    $in = is_array($in) ? $in : [];
    $out = [];
    foreach (PUSH_PREFS as $k) $out[$k] = !empty($in[$k]);
    if ($role !== 'parent') { $out['noel'] = false; $out['discret'] = true; }
    return $out;
}
function pushDefaultPrefs(string $role): array {
    $p = array_fill_keys(PUSH_PREFS, true);
    if ($role !== 'parent') { $p['noel'] = false; $p['maison'] = false; }
    return $p;
}

/** Appareils à notifier : $pref activée, $filter(sub) vrai, sauf l'appareil émetteur. */
function pushAudience(string $pref, ?callable $filter = null, string $exceptDev = ''): array {
    $st = pushState(function (&$st) { return $st; });
    $ids = [];
    foreach (($st['subs'] ?? []) as $id => $s) {
        if ($id === $exceptDev || empty($s['prefs'][$pref])) continue;
        if ($pref === 'noel' && ($s['role'] ?? '') !== 'parent') continue;
        if ($filter && !$filter($s)) continue;
        $ids[] = $id;
    }
    return [$ids, $st['subs'] ?? []];
}
function pushLc(string $s): string { return mb_strtolower(trim($s)); }
/** L'appareil appartient-il à quelqu'un de concerné par ce RDV ? (RDV pour toute la famille : tout le monde) */
function pushConcerned(array $e, array $sub): bool {
    $whos = array_values(array_filter(array_map('strval', (array)($e['whos'] ?? []))));
    if (!$whos) return true;
    $n = pushLc((string)($sub['name'] ?? ''));
    foreach ($whos as $w) if (pushLc($w) === $n) return true;
    return false;
}
function pushFrDate(string $ymd): string {
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $ymd); if (!$d) return $ymd;
    $j = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
    return $j[(int)$d->format('w')] . ' ' . $d->format('d/m');
}
function pushEvLine(array $e): string {
    $t = !empty($e['time']) ? ' · ' . $e['time'] : '';
    $w = !empty($e['who']) ? ' · ' . $e['who'] : '';
    return pushFrDate((string)($e['date'] ?? '')) . $t . $w;
}

/** Appelé juste après l'enregistrement d'un document : notifications « immédiates ». */
function pushAfterSave(string $doc, array $old, array $new, string $role, ?string $kid, string $dev): void {
    $targets = [];
    $st = pushState(function (&$st) { return $st; });
    $subs = $st['subs'] ?? [];
    $senderName = ($dev !== '' && !empty($subs[$dev]['name'])) ? (string)$subs[$dev]['name'] : ($role === 'parent' ? 'Un parent' : ($kid ?: 'Un enfant'));

    if ($doc === 'agenda') {
        $had = [];
        foreach (($old['events'] ?? []) as $e) if (is_array($e) && isset($e['id'])) $had[$e['id']] = $e;
        $evs = [];
        foreach (($new['events'] ?? []) as $e) {
            if (!is_array($e) || !isset($e['id'])) continue;
            if (max((string)($e['date'] ?? ''), (string)($e['endDate'] ?? '')) < date('Y-m-d')) continue;   // déjà passé (anciennes courses…) : inutile de faire sonner les téléphones
            if (!isset($had[$e['id']])) { $evs[] = ['n', $e]; continue; }
            foreach (['title', 'date', 'time', 'endDate', 'endTime', 'who', 'place'] as $k) if (($had[$e['id']][$k] ?? '') !== ($e[$k] ?? '')) { $evs[] = ['m', $e]; break; }
        }
        foreach (array_slice($evs, 0, 5) as [$kind, $e]) {
            [$ids] = pushAudience('agenda', fn($s) => pushConcerned($e, $s), $dev);
            $msg = ['t' => ($kind === 'n' ? (($e['kind'] ?? '') === 'run' ? '🏃 Nouvelle course à pied : ' : '📅 Nouveau RDV : ') : '✏️ RDV modifié : ') . mb_substr((string)($e['title'] ?? ''), 0, 50), 'b' => pushEvLine($e) . ' (' . $senderName . ')', 'tag' => 'ev-' . $e['id']];
            foreach ($ids as $id) $targets[] = [$id, $msg];
        }
    } elseif ($doc === 'courses') {
        $had = [];
        foreach (($old['extras'] ?? []) as $x) if (is_array($x) && isset($x['id'])) $had[$x['id']] = true;
        $names = [];
        foreach (($new['extras'] ?? []) as $x) if (is_array($x) && isset($x['id']) && !isset($had[$x['id']])) $names[] = mb_substr((string)($x['name'] ?? ''), 0, 40);
        if ($names) {
            [$ids] = pushAudience('courses', null, $dev);
            $msg = ['t' => '🛒 ' . $senderName . ' a ajouté aux courses', 'b' => implode(', ', array_slice($names, 0, 6)) . (count($names) > 6 ? '…' : ''), 'tag' => 'courses'];
            foreach ($ids as $id) $targets[] = [$id, $msg];
        }
    } elseif ($doc === 'voeux' && $role === 'enfant' && $kid) {
        $mine = fn($d) => array_values(array_filter(($d['items'] ?? []), fn($x) => is_array($x) && ($x['pour'] ?? '') === $kid));
        if (json_encode($mine($old)) !== json_encode($mine($new))) {
            $diff = count($mine($new)) - count($mine($old));
            [$ids, $all] = pushAudience('noel', fn($s) => ($s['role'] ?? '') === 'parent', $dev);
            foreach ($ids as $id) {
                $quiet = !empty($all[$id]['prefs']['discret']);
                $msg = $quiet ? ['t' => '🏠 Le QG de la famille', 'b' => 'Nouvelle activité dans le QG', 'tag' => 'qg-noel']
                              : ['t' => '🎅 ' . $kid . ' a modifié sa liste', 'b' => $diff > 0 ? ('+' . $diff . ' idée' . ($diff > 1 ? 's' : '')) : 'Liste mise à jour', 'tag' => 'noel-' . $kid];
                $targets[] = [$id, $msg];
            }
        }
    }
    pushDispatch($targets);
}

/** Ajoute des mois en gardant le dernier jour valide (31 janvier + 1 mois = 28 février), comme l'appli. */
function pushAddMonths(DateTimeImmutable $d, int $n): DateTimeImmutable {
    $y = (int)$d->format('Y'); $m = (int)$d->format('n') - 1 + $n; $day = (int)$d->format('j');
    $y += intdiv($m, 12); $m = $m % 12; if ($m < 0) { $m += 12; $y--; }
    $dim = (int)(new DateTimeImmutable(sprintf('%04d-%02d-01', $y, $m + 1)))->format('t');
    return new DateTimeImmutable(sprintf('%04d-%02d-%02d', $y, $m + 1, min($day, $dim)));
}

/** Appelé par le cron : rappels de RDV, anniversaires, tâches de la maison. Chaque rappel part une seule fois. */
function pushScheduled(?DateTimeImmutable $now = null): void {
    $st0 = pushState(function (&$st) { return $st; });
    if (empty($st0['subs'])) return;
    $now = $now ?: new DateTimeImmutable('now');
    $today = $now->setTime(0, 0); $hour = (int)$now->format('G');
    $sent = $st0['sent'] ?? [];
    $new = [];                    // clés envoyées pendant ce passage
    $targets = [];
    $once = function (string $key) use (&$sent, &$new, $now) { if (isset($sent[$key]) || isset($new[$key])) return false; $new[$key] = $now->getTimestamp(); return true; };

    // — rendez-vous —
    $events = readDoc('agenda')['data']['events'] ?? [];
    $tomorrow = $today->modify('+1 day')->format('Y-m-d');
    foreach (is_array($events) ? $events : [] as $e) {
        if (!is_array($e) || empty($e['id']) || empty($e['date']) || ($e['remind'] ?? '') === 'none') continue;
        $title = mb_substr((string)($e['title'] ?? ''), 0, 50);
        if (!empty($e['time']) && $e['date'] === $today->format('Y-m-d') && preg_match('/^(\d{1,2}):(\d{2})$/', (string)$e['time'], $m)) {
            $start = $today->setTime((int)$m[1], (int)$m[2]);
            $min = (int)round(($start->getTimestamp() - $now->getTimestamp()) / 60);
            if ($min > 0 && $min <= 75 && $once('r:' . $e['id'] . ':' . $e['date'] . ':' . $e['time'])) {
                [$ids] = pushAudience('rappel', fn($s) => pushConcerned($e, $s));
                $msg = ['t' => '⏰ Dans ' . $min . ' min : ' . $title, 'b' => pushEvLine($e), 'tag' => 'rap-' . $e['id']];
                foreach ($ids as $id) $targets[] = [$id, $msg];
            }
        }
        if (empty($e['time']) && $e['date'] === $tomorrow && $hour >= 18 && $once('v:' . $e['id'] . ':' . $e['date'])) {
            [$ids] = pushAudience('veille', fn($s) => pushConcerned($e, $s));
            $msg = ['t' => '📅 Demain : ' . $title, 'b' => pushEvLine($e), 'tag' => 'vei-' . $e['id']];
            foreach ($ids as $id) $targets[] = [$id, $msg];
        }
    }
    // — anniversaires (à partir de 8 h) —
    if ($hour >= 8) {
        $items = readDoc('anniv')['data']['items'] ?? [];
        foreach (is_array($items) ? $items : [] as $x) {
            if (!is_array($x) || empty($x['id'])) continue;
            $nb = function_exists('nextBirthday') ? nextBirthday($x, $today) : null;
            if (!$nb || $nb['days'] > 7) continue;
            $d = $nb['date']->format('Y-m-d');
            $send = ($nb['days'] === 0 && $once('a0:' . $x['id'] . ':' . $d)) | ($nb['days'] > 0 && $once('a7:' . $x['id'] . ':' . $d));
            if (!$send) continue;
            $name = mb_substr((string)($x['name'] ?? ''), 0, 40);
            $age = $nb['age'] !== null ? ' (' . $nb['age'] . ' ans)' : '';
            $when = $nb['days'] === 0 ? "aujourd'hui !" : ($nb['days'] === 1 ? 'demain' : 'dans ' . $nb['days'] . ' jours');
            [$ids] = pushAudience('anniv', fn($s) => pushLc((string)($s['name'] ?? '')) !== pushLc($name));
            $msg = ['t' => '🎂 ' . $name . $age, 'b' => 'Anniversaire ' . $when, 'tag' => 'ann-' . $x['id']];
            foreach ($ids as $id) $targets[] = [$id, $msg];
        }
        // — entretien de la maison —
        $tasks = readDoc('maison')['data']['tasks'] ?? [];
        foreach (is_array($tasks) ? $tasks : [] as $t) {
            if (!is_array($t) || empty($t['id']) || empty($t['last']) || (int)($t['every'] ?? 0) < 1) continue;
            $last = DateTimeImmutable::createFromFormat('!Y-m-d', (string)$t['last']); if (!$last) continue;
            $due = pushAddMonths($last, (int)$t['every']);
            $late = (int)$today->diff($due)->format('%r%a');
            if ($late > 0 || !$once('m:' . $t['id'] . ':' . $due->format('Y-m-d'))) continue;
            [$ids] = pushAudience('maison');
            $msg = ['t' => '🏠 À faire : ' . mb_substr((string)($t['name'] ?? ''), 0, 60), 'b' => $late === 0 ? "Prévu aujourd'hui" : 'En retard de ' . (-$late) . ' j', 'tag' => 'mai-' . $t['id']];
            foreach ($ids as $id) $targets[] = [$id, $msg];
        }
    }
    pushDispatch($targets);
    pushState(function (&$st) use ($new, $now) {
        $s = $st['sent'] ?? [];
        foreach ($new as $k => $t) $s[$k] = $t;
        foreach ($s as $k => $t) if ($now->getTimestamp() - (int)$t > 10 * 86400) unset($s[$k]);
        $st['sent'] = $s;
    });
}
