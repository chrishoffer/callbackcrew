<?php
/*
 * Website check for the report card (PHP 8, no packages).
 *
 * A visitor types their web address; this reads that public site the same gentle way
 * tools/check_site.py does (the home page plus at most ONE same-site contact/book/
 * estimate/request page) and answers the report card's website and booking questions.
 * Nothing is sent to the business, no forms are submitted, no keys are needed.
 *
 * POST url, elapsed, website (honeypot), name, town.  Responses (JSON, always 200 except 405/429):
 *   {"ok":true,"readable":true,"site","checked","pages","answers","found","google"}
 *   {"ok":true,"readable":false,"site","reason","google"}
 *   {"ok":false,"error"}
 *
 * Optional Google lookup ("google" above), OFF unless .env has GOOGLE_PLACES_API_KEY:
 *   {"status":"off"}                                   no key (or no business name)
 *   {"status":"off","reason":"monthly limit reached"}  GOOGLE_PLACES_MONTHLY_CAP calls made this month
 *   {"status":"ok","name","rating","reviews","answers":{"rating","count","gmatch"},"found":{...}}
 *   {"status":"nomatch"}  /  {"status":"error","reason"}
 * One Google Places API (New) Text Search call per check, after the website check, never for
 * spam or addresses refused as unsafe. Results cached 24 h per name+town+site; every call is
 * counted first in check-cache/places-YYYY-MM.count (locked), and at the cap nothing is sent.
 * The key goes to Google only in the X-Goog-Api-Key header; it is never shown, logged or cached.
 * gmatch is answered only when the website was readable (it compares Google's phone with the
 * site's tel: links, plus Google having opening hours); without it the visitor answers.
 *
 * Because it fetches addresses typed by strangers, it is careful:
 *  - only http/https on ports 80/443, no user:password@, no numeric-trick hosts
 *  - resolves the name itself and refuses private, loopback, link-local, CGNAT, multicast,
 *    reserved and IPv4-mapped addresses, then connects ONLY to the vetted address
 *    (curl CURLOPT_RESOLVE pin, or the stream fallback connects to the IP literal)
 *  - follows at most 3 redirects itself, re-checking every hop; never its own host
 *  - 5 s connect / 10 s per request / 25 s overall, 1.5 MB read cap, 2 pages per check
 *  - honeypot, 2-second minimum, 6 checks per visitor per 10 minutes
 *  - results cached 24 h per site in check-cache/ (blocked from the web), with a short
 *    log (time, site, readable) and no visitor details
 *
 * Test-only: CC_CHECK_ALLOW_LOCAL=1 (environment, never the request) lets the local
 * test suite read fixture sites on 127.0.0.1, and CC_CHECK_NO_CURL=1 forces the stream
 * fallback, and CC_PLACES_ENDPOINT=http://127.0.0.1:<port>/... sends the Google lookup to a
 * local stub. All are ignored unless PHP runs as the built-in dev server (cli-server).
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
@set_time_limit(45);

const CK_UA = 'Mozilla/5.0 (compatible; report-card-check/1.0; one-time website check)';
const CK_MAX_BYTES = 1500000;
const CK_CONNECT_TIMEOUT = 5;
const CK_REQUEST_TIMEOUT = 10;
const CK_TOTAL_SECONDS = 25;
const CK_MAX_REDIRECTS = 3;
const CK_MAX_PAGES = 2;
const CK_RATE_MAX = 6;
const CK_RATE_WINDOW = 600;
const CK_CACHE_OK = 86400;      // a readable result is reused for 24 hours
const CK_CACHE_FAIL = 3600;     // "couldn't reach it" is reused for 1 hour, so a blip doesn't stick all day
const CK_SCHEDULERS = [
    'housecallpro.com', 'book.housecallpro', 'getjobber.com', 'clienthub.getjobber', 'calendly.com', 'acuityscheduling.com',
    'setmore.com', 'squareup.com/appointments', 'square.site/book', 'app.squareup.com/appointments', 'leadconnectorhq.com',
    'msgsndr.com', 'link.msgsndr', 'widgets.leadconnectorhq', 'servicetitan.com', 'scheduler.servicetitan', 'booksy.com',
    'vagaro.com', 'simplybook.me', 'zcal.co', 'youcanbook.me', 'tidycal.com', 'hubspot.com/meetings', 'meetings.hubspot',
    'cal.com/', 'workiz.com', 'fieldedge', 'kickserv.com', 'markate.com', 'joist.com',
];
const CK_DAYS = '(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?';
const CK_TIME = '\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)';

$DEV = PHP_SAPI === 'cli-server';
define('CK_ALLOW_LOCAL', $DEV && getenv('CC_CHECK_ALLOW_LOCAL') === '1');
define('CK_NO_CURL', $DEV && getenv('CC_CHECK_NO_CURL') === '1');
define('CK_DIR', __DIR__ . '/check-cache');
define('GP_DEV_ENDPOINT', $DEV ? (string)getenv('CC_PLACES_ENDPOINT') : '');
const GP_ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const GP_FIELDS = 'places.displayName,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.businessStatus,places.formattedAddress';
const GP_TIMEOUT = 6;
const GP_CAP_DEFAULT = 900;     // Text Search Enterprise: 1,000 free a month (Dec 4, 2026); 900 keeps a margin
const GP_CACHE = 86400;

// Settings from .env through config.php (only the Google key and cap are used here; never printed)
$CFG = (function () {
    if (!is_file(__DIR__ . '/config.php')) return [];
    if (!defined('CC_FORMS')) define('CC_FORMS', 1);
    $c = require __DIR__ . '/config.php';
    return is_array($c) ? $c : [];
})();
$CK_DEADLINE = microtime(true) + CK_TOTAL_SECONDS;

const MSG_NOT_SITE = "That doesn't look like a web address. Try something like yourbusiness.com.";
const MSG_NOT_PUBLIC = "That address isn't a public website, so we can't check it.";
const MSG_UNREACHABLE = "We couldn't reach that site. It may be down or slow right now.";

function out(int $code, array $data): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

// ---------------------------------------------------------------- text helpers

function ck_utf8(string $s): string {
    if (function_exists('mb_scrub')) return mb_scrub($s, 'UTF-8');
    if (function_exists('iconv')) { $r = @iconv('UTF-8', 'UTF-8//IGNORE', $s); if ($r !== false) return $r; }
    return preg_replace('/[\x80-\xFF]/', '?', $s);
}
function ck_len(string $s): int { return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : preg_match_all('/./us', $s); }
function ck_sub(string $s, int $n): string {
    if (function_exists('mb_substr')) return mb_substr($s, 0, $n, 'UTF-8');
    preg_match('/^.{0,' . $n . '}/us', $s, $m); return $m[0] ?? '';
}
/** Short, plain evidence: valid UTF-8, no control/format characters, at most $max characters. */
function ck_clean($s, int $max = 80): string {
    $s = ck_utf8((string)$s);
    $s = preg_replace('/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/u', ' ', $s) ?? '';
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    return ck_len($s) > $max ? rtrim(ck_sub($s, $max - 3)) . '...' : $s;
}

// ---------------------------------------------------------------- address checks

function ck_cidr(string $bin, string $net, int $bits): bool {
    $n = inet_pton($net);
    if ($n === false || strlen($n) !== strlen($bin)) return false;
    $full = intdiv($bits, 8); $rest = $bits % 8;
    if (strncmp($bin, $n, $full) !== 0) return false;
    if ($rest === 0) return true;
    $mask = (0xFF << (8 - $rest)) & 0xFF;
    return (ord($bin[$full]) & $mask) === (ord($n[$full]) & $mask);
}

/** True only for ordinary public unicast addresses. */
function ck_ip_public(string $ip): bool {
    $bin = @inet_pton($ip);
    if ($bin === false) return false;
    if (strlen($bin) === 4) {
        if (CK_ALLOW_LOCAL && ck_cidr($bin, '127.0.0.0', 8)) return true;   // local tests only
        foreach ([['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
                  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
                  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as [$net, $bits]) {
            if (ck_cidr($bin, $net, $bits)) return false;
        }
        return true;
    }
    // IPv6: only global unicast (2000::/3). That alone rules out ::, ::1, IPv4-mapped ::ffff:0:0/96,
    // IPv4-compatible ::/96, 64:ff9b::/96 (NAT64), fc00::/7, fe80::/10, fec0::/10 and ff00::/8.
    if ((ord($bin[0]) & 0xE0) !== 0x20) return false;
    foreach ([['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as [$net, $bits]) {   // Teredo/IETF, docs, 6to4 (can wrap private IPv4)
        if (ck_cidr($bin, $net, $bits)) return false;
    }
    return true;
}

function ck_blocked_name(string $host): bool {
    return (bool)preg_match('/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home\.arpa|corp|private)$/', $host);
}

/** The server's own name(s): never fetched. In local tests the port is part of the name. */
function ck_is_self(string $host, int $port): bool {
    $hh = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    $names = [];
    foreach ([$hh, strtolower((string)($_SERVER['SERVER_NAME'] ?? ''))] as $n) {
        if ($n === '') continue;
        if (CK_ALLOW_LOCAL) { $names[] = preg_match('/:\d+$/', $n) ? $n : $n . ':80'; continue; }
        $names[] = preg_replace('/:\d+$/', '', $n);
    }
    $h = preg_replace('/^www\./', '', $host);
    foreach ($names as $n) {
        $nh = preg_replace('/^www\./', '', $n);
        if (CK_ALLOW_LOCAL ? ($nh === "$h:$port") : ($nh === $h)) return true;
    }
    return false;
}

function ck_encode_path(string $p): string {
    return preg_replace_callback('~[^A-Za-z0-9\-._\~!$&\'()*+,;=:@/%?]~', fn($m) => rawurlencode($m[0]), $p);
}

/**
 * Parse and check one absolute URL. Returns ['err' => code] or the parts:
 * scheme, host (lowercase, no brackets), port, pathq, ip (literal IP or ''), url (rebuilt, canonical).
 * err codes: notsite, scheme, creds, port, notpublic, self.
 */
function ck_parse(string $url, bool $keepQuery = true): array {
    if (!preg_match('~^(https?)://([^/?#]*)([^#]*)~i', $url, $m)) {
        return ['err' => preg_match('~^[a-z][a-z0-9+.\-]*:~i', $url) ? 'scheme' : 'notsite'];
    }
    $scheme = strtolower($m[1]); $auth = $m[2]; $rest = $m[3];
    if (strpos($auth, '@') !== false) return ['err' => 'creds'];
    if ($auth === '' || preg_match('~[^A-Za-z0-9.\-:\[\]_]~', $auth)) {
        // Non-ASCII names: convert to the xn-- form if PHP can; otherwise refuse.
        if ($auth !== '' && function_exists('idn_to_ascii') && preg_match('/[\x80-\xFF]/', $auth) && !preg_match('~[\s\\\\@/%]~', $auth)) {
            [$hp, $pp] = array_pad(explode(':', $auth, 2), 2, null);
            $a = @idn_to_ascii($hp, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
            if ($a === false || $a === '') return ['err' => 'notsite'];
            $auth = $a . ($pp !== null ? ':' . $pp : '');
        } else {
            return ['err' => 'notsite'];
        }
    }
    // host and optional port
    if ($auth[0] === '[') {
        if (!preg_match('~^\[([0-9a-fA-F:.]+)\](?::(\d{1,5}))?$~', $auth, $hm)) return ['err' => 'notsite'];
        $host = strtolower($hm[1]); $portS = $hm[2] ?? '';
        if (!filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) return ['err' => 'notsite'];
        $ip = $host;
    } else {
        if (!preg_match('~^([^:]+)(?::(\d{1,5}))?$~', $auth, $hm)) return ['err' => 'notsite'];
        $host = rtrim(strtolower($hm[1]), '.'); $portS = $hm[2] ?? '';
        $ip = '';
        if (preg_match('/^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/', $host)) {
            $ip = $host;   // a plain dotted IPv4 address
        } elseif (strlen($host) > 253
            || !preg_match('/^([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+(xn--[a-z0-9-]{1,59}|[a-z]{2,63})$/', $host)) {
            // also refuses single-label names and numeric tricks like 2130706433, 0x7f000001, 127.1, 0177.0.0.1
            return ['err' => 'notsite'];
        }
    }
    $default = $scheme === 'https' ? 443 : 80;
    $port = $portS === '' ? $default : (int)$portS;
    if ($port < 1 || $port > 65535) return ['err' => 'notsite'];
    if (!CK_ALLOW_LOCAL && $port !== 80 && $port !== 443) return ['err' => 'port'];
    if ($ip !== '' && !ck_ip_public($ip)) return ['err' => 'notpublic'];
    if ($ip === '' && ck_blocked_name($host)) return ['err' => 'notpublic'];
    if (ck_is_self($host, $port)) return ['err' => 'self'];

    // rebuild a canonical URL from the checked parts, so nothing downstream parses it differently
    $q = strpos($rest, '?');
    $path = $q === false ? $rest : substr($rest, 0, $q);
    $query = $q === false ? '' : substr($rest, $q);
    if ($path === '' || $path[0] !== '/') $path = '/' . $path;
    if (strpos($path, '\\') !== false || strpos($query, '\\') !== false) return ['err' => 'notsite'];
    $pathq = ck_encode_path($path) . ($keepQuery && strlen($query) > 1 ? ck_encode_path($query) : '');
    $hostPart = strpos($host, ':') !== false ? "[$host]" : $host;
    $url = "$scheme://$hostPart" . ($port === $default ? '' : ":$port") . $pathq;
    return ['scheme' => $scheme, 'host' => $host, 'port' => $port, 'default' => $port === $default, 'pathq' => $pathq, 'ip' => $ip, 'url' => $url];
}

/** Resolve a name ourselves and vet every address. Returns ['ip' => ..] or ['err' => notfound|notpublic]. */
function ck_resolve(array $p): array {
    if ($p['ip'] !== '') return ['ip' => $p['ip']];
    $v4 = @gethostbynamel($p['host'] . '.') ?: (@gethostbynamel($p['host']) ?: []);
    $v6 = [];
    if (function_exists('dns_get_record')) {
        foreach ((@dns_get_record($p['host'], DNS_AAAA) ?: []) as $r) if (!empty($r['ipv6'])) $v6[] = $r['ipv6'];
    }
    $all = array_merge($v4, $v6);
    if (!$all) return ['err' => 'notfound'];
    foreach ($all as $ip) if (!ck_ip_public($ip)) return ['err' => 'notpublic'];   // one bad address spoils the name
    return ['ip' => $v4[0] ?? $v6[0]];
}

/** Resolve a link against a base URL (RFC 3986, enough for hrefs and Location headers). */
function ck_join(string $base, string $ref): string {
    $ref = trim($ref);
    if ($ref === '') return $base;
    if (preg_match('~^[a-z][a-z0-9+.\-]*:~i', $ref)) return $ref;
    if (!preg_match('~^([a-z]+:)(//[^/?#]*)([^?#]*)~i', $base, $b)) return $ref;
    if (substr($ref, 0, 2) === '//') return $b[1] . $ref;
    $ref = preg_replace('/#.*$/s', '', $ref);
    if ($ref === '') return $base;
    if ($ref[0] === '?') return $b[1] . $b[2] . ($b[3] === '' ? '/' : $b[3]) . $ref;
    $q = strpos($ref, '?');
    $rp = $q === false ? $ref : substr($ref, 0, $q);
    $rq = $q === false ? '' : substr($ref, $q);
    $path = $rp !== '' && $rp[0] === '/' ? $rp : preg_replace('~[^/]*$~', '', $b[3] === '' ? '/' : $b[3]) . $rp;
    $outSeg = [];
    $segs = explode('/', $path);
    foreach ($segs as $i => $s) {
        if ($s === '.') { if ($i === count($segs) - 1) $outSeg[] = ''; continue; }
        if ($s === '..') { if (count($outSeg) > 1) array_pop($outSeg); if ($i === count($segs) - 1) $outSeg[] = ''; continue; }
        $outSeg[] = $s;
    }
    $path = implode('/', $outSeg);
    if ($path === '' || $path[0] !== '/') $path = '/' . $path;
    return $b[1] . $b[2] . $path . $rq;
}

// ---------------------------------------------------------------- fetching

function ck_remaining(): float { global $CK_DEADLINE; return $CK_DEADLINE - microtime(true); }

/** One request to the vetted IP, no redirects followed. Returns status, headers (lowercase name => value), body, or err. */
function ck_request(array $p, string $ip): array {
    $timeout = min(CK_REQUEST_TIMEOUT, ck_remaining());
    if ($timeout < 1) return ['err' => 'slow'];
    $v6 = strpos($ip, ':') !== false;
    if (function_exists('curl_init') && !CK_NO_CURL) {
        $ch = curl_init();
        $body = ''; $truncated = false; $headers = []; $status = 0;
        $opts = [
            CURLOPT_URL => $p['url'],
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_MAXREDIRS => 0,
            CURLOPT_PROXY => '',                          // never a proxy: the pinned address must be the one we connect to
            CURLOPT_CONNECTTIMEOUT => CK_CONNECT_TIMEOUT,
            CURLOPT_TIMEOUT => (int)ceil($timeout),
            CURLOPT_NOSIGNAL => true,
            CURLOPT_USERAGENT => CK_UA,
            CURLOPT_HTTPHEADER => ['Accept: text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'],
            CURLOPT_ENCODING => '',
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_IPRESOLVE => $v6 ? CURL_IPRESOLVE_V6 : CURL_IPRESOLVE_V4,
            CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$headers, &$status) {
                if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $m)) { $status = (int)$m[1]; $headers = []; }
                elseif (strpos($line, ':') !== false) { [$k, $v] = explode(':', $line, 2); $headers[strtolower(trim($k))] = trim($v); }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$body, &$truncated) {
                $room = CK_MAX_BYTES - strlen($body);
                if (strlen($chunk) >= $room) { $body .= substr($chunk, 0, max(0, $room)); $truncated = true; return 0; }   // stop reading
                $body .= $chunk;
                return strlen($chunk);
            },
        ];
        if ($p['ip'] === '') $opts[CURLOPT_RESOLVE] = [$p['host'] . ':' . $p['port'] . ':' . ($v6 ? "[$ip]" : $ip)];   // pin: no second DNS lookup
        if (defined('CURLOPT_PROTOCOLS_STR')) { $opts[CURLOPT_PROTOCOLS_STR] = 'http,https'; $opts[CURLOPT_REDIR_PROTOCOLS_STR] = 'http,https'; }
        elseif (defined('CURLOPT_PROTOCOLS')) { $opts[CURLOPT_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS; $opts[CURLOPT_REDIR_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS; }
        curl_setopt_array($ch, $opts);
        $ok = curl_exec($ch);
        $errno = curl_errno($ch);
        $used = (string)curl_getinfo($ch, CURLINFO_PRIMARY_IP);
        curl_close($ch);
        if ($used !== '' && @inet_pton($used) !== @inet_pton($ip)) return ['err' => 'notpublic'];   // belt and braces: it must be the vetted address
        if ($ok === false && !($truncated && $errno === CURLE_WRITE_ERROR)) {
            return ['err' => in_array($errno, [6, 7, 28], true) ? 'unreachable' : (in_array($errno, [35, 51, 53, 54, 58, 59, 60, 64, 66, 77, 80, 82, 83, 90, 91], true) ? 'tls' : 'unreachable')];
        }
        if ($status === 0) return ['err' => 'unreachable'];
        return ['status' => $status, 'headers' => $headers, 'body' => $body];
    }

    // No curl: PHP's http stream, connecting to the vetted IP literal with the real name in Host and TLS.
    if (!ini_get('allow_url_fopen') || ($p['scheme'] === 'https' && !extension_loaded('openssl'))) return ['err' => 'nopin'];
    $hostHdr = (strpos($p['host'], ':') !== false ? '[' . $p['host'] . ']' : $p['host']) . ($p['default'] ? '' : ':' . $p['port']);
    $target = $p['scheme'] . '://' . ($v6 ? "[$ip]" : $ip) . ':' . $p['port'] . $p['pathq'];
    $ctx = stream_context_create([
        'http' => ['method' => 'GET', 'follow_location' => 0, 'max_redirects' => 1, 'ignore_errors' => true, 'timeout' => $timeout,
                   'protocol_version' => 1.1, 'proxy' => '', 'request_fulluri' => false,
                   'header' => "Host: $hostHdr\r\nUser-Agent: " . CK_UA . "\r\nAccept: text/html,application/xhtml+xml;q=0.9,*/*;q=0.5\r\nConnection: close\r\n"],
        'ssl'  => ['peer_name' => $p['host'], 'verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true, 'allow_self_signed' => false],
    ]);
    $old = ini_set('default_socket_timeout', (string)CK_CONNECT_TIMEOUT);
    $fh = @fopen($target, 'rb', false, $ctx);
    if ($old !== false) ini_set('default_socket_timeout', $old);
    if (!$fh) return ['err' => 'unreachable'];
    $meta = stream_get_meta_data($fh);
    $status = 0; $headers = [];
    foreach (($meta['wrapper_data'] ?? []) as $line) {
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $m)) { $status = (int)$m[1]; $headers = []; }
        elseif (strpos($line, ':') !== false) { [$k, $v] = explode(':', $line, 2); $headers[strtolower(trim($k))] = trim($v); }
    }
    $body = '';
    while (!feof($fh) && strlen($body) < CK_MAX_BYTES) {
        $left = ck_remaining();
        if ($left < 0.2) break;
        stream_set_timeout($fh, max(1, (int)min(CK_REQUEST_TIMEOUT, $left)));
        $chunk = fread($fh, min(65536, CK_MAX_BYTES - strlen($body)));
        if ($chunk === false || ($chunk === '' && !empty(stream_get_meta_data($fh)['timed_out']))) break;
        $body .= $chunk;
    }
    fclose($fh);
    if ($status === 0) return ['err' => 'unreachable'];
    return ['status' => $status, 'headers' => $headers, 'body' => $body];
}

/**
 * Fetch one page, following up to 3 redirects ourselves. Every hop is parsed, resolved and
 * vetted again. Returns ['url' => final, 'status', 'ctype', 'body'] or ['err' => code].
 */
function ck_fetch(string $url): array {
    for ($hop = 0; $hop <= CK_MAX_REDIRECTS; $hop++) {
        $p = ck_parse($url);
        if (isset($p['err'])) return ['err' => $hop ? 'badredirect:' . $p['err'] : $p['err']];
        $r = ck_resolve($p);
        if (isset($r['err'])) return $r;
        $res = ck_request($p, $r['ip']);
        if (isset($res['err'])) return $res;
        if ($res['status'] >= 300 && $res['status'] < 400 && isset($res['headers']['location'])) {
            $url = ck_join($p['url'], $res['headers']['location']);
            continue;
        }
        return ['url' => $p['url'], 'status' => $res['status'], 'ctype' => strtolower($res['headers']['content-type'] ?? ''), 'body' => $res['body']];
    }
    return ['err' => 'loop'];
}

function ck_decode(string $body, string $ctype): string {
    $enc = '';
    if (preg_match('/charset=["\']?([\w.:-]+)/i', $ctype, $m)) $enc = $m[1];
    elseif (preg_match('/<meta[^>]+charset=["\']?([\w.:-]+)/i', substr($body, 0, 4096), $m)) $enc = $m[1];
    $enc = strtoupper($enc);
    if ($enc !== '' && $enc !== 'UTF-8' && $enc !== 'UTF8') {
        if (function_exists('mb_convert_encoding') && in_array($enc, array_map('strtoupper', mb_list_encodings()), true)) {
            $c = @mb_convert_encoding($body, 'UTF-8', $enc); if (is_string($c)) $body = $c;
        } elseif (function_exists('iconv')) {
            $c = @iconv($enc, 'UTF-8//IGNORE', $body); if ($c !== false) $body = $c;
        }
    }
    return ck_utf8($body);
}

// ---------------------------------------------------------------- detection (ported from tools/check_site.py)

function ck_visible_text(string $h): string {
    $h = preg_replace('~<(script|style|noscript|svg)[^>]*>.*?</\1>~is', ' ', $h) ?? $h;
    $h = preg_replace('~<[^>]+>~s', ' ', $h) ?? $h;
    $h = html_entity_decode($h, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return preg_replace('/\s+/u', ' ', $h) ?? $h;
}

function ck_check_html(string $h, string $final): array {
    $found = []; $ans = [];
    $low = strtolower($h);
    preg_match_all('~href\s*=\s*["\']\s*tel:([^"\']+)~i', $h, $tm);
    $tels = $tm[1] ?? [];
    $telDigits = [];
    foreach ($tels as $t) { $dg = gp_phone((string)$t); if ($dg !== '') $telDigits[$dg] = true; }
    $ans['tap'] = (bool)$tels;
    $found['tap'] = $tels ? 'tel: link to ' . trim($tels[0]) : 'no tap-to-call (tel:) link found';
    // call button near the top: a tel: link inside <header>, or within the first stretch of the page body
    $head = preg_match('~<header\b.*?</header>~is', $h, $hm) ? $hm[0] : null;
    $bodyStart = strpos($low, '<body');
    $top = $bodyStart !== false ? substr($h, $bodyStart, 12000) : substr($h, 0, 12000);
    $inHeader = $head !== null && preg_match('~tel:~i', $head);
    $nearTop = (bool)preg_match('~tel:~i', $top);
    $ans['cta'] = $inHeader || $nearTop;
    $found['cta'] = $inHeader ? 'tel: link in the page header' : ($nearTop ? 'tel: link near the top of the page' : 'no call link near the top');
    $sms = preg_match('~href\s*=\s*["\']\s*sms:~i', $h);
    $txt = ck_visible_text($h);
    $tw = preg_match('/\b(text us|text or call|call or text|send us a text|text \(?\d{3}|text message us)\b/iu', $txt, $twm);
    $ans['text'] = $sms || $tw;
    $found['text'] = $sms ? 'sms: link' : ($tw ? 'says "' . $twm[0] . '"' : 'no text option found');
    $hrs = preg_match('/' . CK_DAYS . '[^.]{0,40}?' . CK_TIME . '/iu', $txt, $hrm) || preg_match('/\b(24\/7|24 hours|open 24|24-hour)\b/iu', $txt, $hrm);
    $ans['hrs'] = (bool)$hrs;
    $found['hrs'] = $hrs ? '"' . trim(ck_sub($hrm[0], 60)) . '"' : 'no hours found';
    $ans['https'] = stripos($final, 'https://') === 0;
    $found['https'] = $ans['https'] ? 'site loads on https' : 'site loads on plain http';
    $sched = null;
    foreach (CK_SCHEDULERS as $d) if (strpos($low, $d) !== false) { $sched = $d; break; }
    $forms = [];
    if (preg_match_all('~<form\b.*?</form>~is', $h, $fm)) {
        foreach ($fm[0] as $f) {
            if (!preg_match('~role=["\']search|name=["\']s["\']|type=["\']search~i', $f) && preg_match('~type=["\'](email|tel)|<textarea~i', $f)) $forms[] = $f;
        }
    }
    $builder = preg_match('~(wpforms|gform_wrapper|ninja-forms|wpcf7|hsforms|jotform|typeform|forms\.gle|formstack|wufoo|cognitoforms)~', $low, $bm);
    if ($sched) { $ans['book'] = 'sched'; $found['book'] = "online scheduler ($sched)"; }
    elseif ($forms || $builder) { $ans['book'] = 'form'; $found['book'] = 'contact or estimate form' . ($builder && !$forms ? ' (' . $bm[1] . ')' : ''); }
    else { $ans['book'] = 'none'; $found['book'] = 'no booking or request form found'; }
    return [$ans, $found, array_keys($telDigits)];
}

/** Combine home page and one inner page: a 'yes' on either counts; booking takes the best. */
function ck_merge(array $a, array $b): array {
    $order = ['none' => 0, 'form' => 1, 'sched' => 2];
    $out = $a;
    foreach (['tap', 'text', 'hrs'] as $k) $out[$k] = !empty($a[$k]) || !empty($b[$k]);
    $out['book'] = $order[$b['book'] ?? 'none'] > $order[$a['book'] ?? 'none'] ? $b['book'] : ($a['book'] ?? 'none');
    return $out;
}

function ck_netloc(string $u): string {
    $h = strtolower((string)parse_url($u, PHP_URL_HOST));
    $port = parse_url($u, PHP_URL_PORT);
    $h = preg_replace('/^www\./', '', $h);
    return $port ? "$h:$port" : $h;
}

/** The best same-site book/schedule > estimate/quote/request > contact link, or null. */
function ck_inner_link(string $h, string $base): ?string {
    $host = ck_netloc($base);
    $best = null;
    if (!preg_match_all('~<a\b[^>]*href\s*=\s*["\']([^"\'#]+)["\'][^>]*>(.*?)</a>~is', $h, $m, PREG_SET_ORDER)) return null;
    foreach ($m as [$all, $href, $label]) {
        $text = strtolower(trim(preg_replace('~<[^>]+>~', ' ', $label)));
        $u = ck_join($base, $href);
        $scheme = strtolower((string)parse_url($u, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true) || ck_netloc($u) !== $host) continue;
        $hay = $text . ' ' . (string)parse_url($u, PHP_URL_PATH);
        $score = preg_match('/\b(book|schedule)\b/', $hay) ? 3 : (preg_match('/\b(estimate|quote|request)\b/', $hay) ? 2 : (preg_match('/\bcontact\b/', $hay) ? 1 : 0));
        if ($score && (!$best || $score > $best[0])) $best = [$score, $u];
    }
    return $best ? $best[1] : null;
}

// ---------------------------------------------------------------- one check

function ck_reason(string $err): string {
    if (strpos($err, 'badredirect') === 0) return "That site sends visitors on to an address we can't check.";
    return [
        'notfound'    => "We couldn't find that web address. Check the spelling and try again.",
        'notpublic'   => MSG_NOT_PUBLIC,
        'self'        => "That's this website, not yours. Type your own web address.",
        'unreachable' => MSG_UNREACHABLE,
        'slow'        => "That site took too long to answer, so we couldn't read it.",
        'tls'         => "That site's security certificate didn't check out, so we didn't read it.",
        'loop'        => "That site sends visitors around in circles (too many redirects).",
        'nopin'       => "We can't check sites automatically on this server yet. You can answer the questions yourself.",
        'http'        => "That site answered with an error page, so we couldn't read it.",
        'nothtml'     => "That address doesn't lead to a web page we can read.",
        'js'          => "It needs JavaScript to show anything, so we couldn't read it automatically.",
    ][$err] ?? MSG_UNREACHABLE;
}

function ck_run(array $p, bool $typedScheme): array {
    $pages = [];
    $r = ck_fetch($p['url']);
    if (isset($r['err']) && !$typedScheme && $p['scheme'] === 'https' && in_array($r['err'], ['unreachable', 'tls'], true)) {
        $r = ck_fetch('http://' . substr($p['url'], 8));   // like check_site.py: no https, try plain http
    }
    if (isset($r['err'])) return ['readable' => false, 'err' => $r['err']];
    if ($r['status'] >= 400) return ['readable' => false, 'err' => 'http'];
    if ($r['ctype'] !== '' && !preg_match('~text/html|application/xhtml~', $r['ctype'])) return ['readable' => false, 'err' => 'nothtml'];
    $h = ck_decode($r['body'], $r['ctype']);
    $final = $r['url'];
    $pages[] = $final;
    if (ck_len(ck_visible_text($h)) < 200) return ['readable' => false, 'err' => 'js'];
    [$ans, $found, $tels] = ck_check_html($h, $final);
    $inner = ck_inner_link($h, $final);
    if ($inner && count($pages) < CK_MAX_PAGES && rtrim($inner, '/') !== rtrim($final, '/')) {
        $r2 = ck_fetch($inner);
        if (!isset($r2['err']) && $r2['status'] < 400 && ($r2['ctype'] === '' || preg_match('~text/html|application/xhtml~', $r2['ctype']))) {
            $h2 = ck_decode($r2['body'], $r2['ctype']);
            $pages[] = $r2['url'];
            [$a2, $fd2, $t2] = ck_check_html($h2, $r2['url']);
            $tels = array_values(array_unique(array_merge($tels, $t2)));
            $merged = ck_merge($ans, $a2);
            $path = (string)parse_url($r2['url'], PHP_URL_PATH);
            foreach (['tap', 'text', 'hrs', 'book'] as $k) {
                if ($merged[$k] !== $ans[$k]) $found[$k] = ck_clean($fd2[$k], 60) . ' (on ' . ck_clean($path, 40) . ')';
            }
            $ans = $merged;
        }
    }
    foreach ($found as $k => $v) $found[$k] = ck_clean($v, 80);
    return [
        'readable' => true,
        'tels' => array_slice(array_map('strval', $tels), 0, 10),   // internal: for the Google phone match, never in the response
        'pages' => array_map(fn($u) => ck_clean($u, 300), $pages),
        'answers' => ['hasSite' => true, 'tap' => (bool)$ans['tap'], 'cta' => (bool)$ans['cta'], 'text' => (bool)$ans['text'],
                      'hrs' => (bool)$ans['hrs'], 'https' => (bool)$ans['https'], 'book' => $ans['book']],
        'found' => ['tap' => $found['tap'], 'cta' => $found['cta'], 'text' => $found['text'], 'hrs' => $found['hrs'], 'https' => $found['https'], 'book' => $found['book']],
    ];
}

// ---------------------------------------------------------------- storage (protected folder)

function ck_dir(): ?string {
    if (!is_dir(CK_DIR) && !@mkdir(CK_DIR, 0750)) return null;
    if (!is_file(CK_DIR . '/.htaccess')) @file_put_contents(CK_DIR . '/.htaccess', "Require all denied\n");
    return CK_DIR;
}

function ck_log(string $site, string $what): void {
    $d = ck_dir(); if (!$d) return;
    $f = "$d/check.log";
    if (is_file($f) && filesize($f) > 2000000) @rename($f, "$d/check.log.1");
    // time, site, outcome. No visitor IP, no typed text, nothing personal.
    @file_put_contents($f, date('c') . "\t" . ($site === '' ? '-' : ck_clean($site, 120)) . "\t" . $what . "\n", FILE_APPEND | LOCK_EX);
}

function ck_cache_file(string $key): ?string { $d = ck_dir(); return $d ? "$d/" . hash('sha256', $key) . '.json' : null; }

function ck_cache_get(string $key): ?array {
    $f = ck_cache_file($key);
    if (!$f || !is_file($f)) return null;
    $j = json_decode((string)@file_get_contents($f), true);
    if (!is_array($j) || !isset($j['until'], $j['data']) || $j['until'] < time()) return null;
    return $j['data'];
}

function ck_cache_put(string $key, array $data, int $ttl): void {
    $f = ck_cache_file($key); if (!$f) return;
    $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, json_encode(['until' => time() + $ttl, 'data' => $data], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)) !== false) @rename($tmp, $f);
    else @unlink($tmp);
}

/** At most 6 checks per visitor address in 10 minutes. Timestamps in the temp folder, like send.php. */
function ck_rate_ok(): bool {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'x');
    $file = sys_get_temp_dir() . '/ccchk_' . md5($ip . __DIR__);
    $fh = @fopen($file, 'c+');
    if (!$fh) return true;
    flock($fh, LOCK_EX);
    $stamps = json_decode(stream_get_contents($fh) ?: '[]', true);
    $now = time();
    $stamps = array_values(array_filter(is_array($stamps) ? $stamps : [], fn($t) => is_int($t) && $t > $now - CK_RATE_WINDOW));
    $ok = count($stamps) < CK_RATE_MAX;
    if ($ok) $stamps[] = $now;
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($stamps)); fflush($fh);
    flock($fh, LOCK_UN); fclose($fh);
    return $ok;
}

// ---------------------------------------------------------------- Google lookup (optional, off without a key)

/** US phone digits, last 10 (drops a leading country code 1). '' if it doesn't look like a phone. */
function gp_phone(string $s): string {
    $d = preg_replace('/\D/', '', $s) ?? '';
    if (strlen($d) === 11 && $d[0] === '1') $d = substr($d, 1);
    return strlen($d) >= 10 && strlen($d) <= 15 ? substr($d, -10) : '';
}

/** host (no www.) plus :port when it isn't 80/443, same shape as $site */
function gp_site_of(string $u): string {
    $h = strtolower((string)parse_url($u, PHP_URL_HOST));
    if ($h === '') return '';
    $h = preg_replace('/^www\./', '', rtrim($h, '.'));
    $port = parse_url($u, PHP_URL_PORT);
    return ($port && $port !== 80 && $port !== 443) ? "$h:$port" : $h;
}

function gp_words(string $s): array {
    $s = strtolower(str_replace(["'", "\u{2019}", '&'], ['', '', ' and '], ck_utf8($s)));
    $s = preg_replace('/[^a-z0-9]+/', ' ', $s) ?? '';
    $w = array_filter(explode(' ', $s), fn($x) => $x !== '' && !in_array($x, ['the', 'and', 'of', 'llc', 'inc', 'co', 'company', 'corp', 'ltd'], true));
    return array_values(array_unique($w));
}

/** Close enough to be the same business: same words, or one name's words all in the other with a distinctive word among them. */
function gp_name_close(string $typed, string $google): bool {
    $a = gp_words($typed); $b = gp_words($google);
    if (!$a || !$b) return false;
    sort($a); sort($b);
    if ($a === $b) return true;
    $generic = ['handyman', 'handymen', 'service', 'services', 'home', 'homes', 'repair', 'repairs', 'improvement', 'improvements',
                'maintenance', 'construction', 'contracting', 'contractor', 'contractors', 'remodeling', 'renovation', 'renovations',
                'plumbing', 'electric', 'electrical', 'hvac', 'roofing', 'painting', 'solutions', 'pro', 'pros', 'property',
                'cincinnati', 'cincy', 'oh', 'ohio', 'ky', 'local', 'best', 'quality', 'general', 'and'];
    foreach ([[$a, $b], [$b, $a]] as [$small, $big]) {
        if (!array_diff($small, $big) && array_diff($small, $generic)) return true;
    }
    similar_text(implode(' ', $a), implode(' ', $b), $pct);
    return $pct >= 90;
}

/** Count this call against the month's cap first (locked). true = go ahead; false = at the cap; null = can't count. */
function gp_reserve(int $cap): ?bool {
    $d = ck_dir(); if (!$d) return null;
    $fh = @fopen("$d/places-" . date('Y-m') . '.count', 'c+');
    if (!$fh) return null;
    if (!flock($fh, LOCK_EX)) { fclose($fh); return null; }
    $n = (int)trim((string)stream_get_contents($fh));
    $ok = $n < $cap;
    if ($ok) { ftruncate($fh, 0); rewind($fh); fwrite($fh, (string)($n + 1)); fflush($fh); }
    flock($fh, LOCK_UN); fclose($fh);
    return $ok;
}

/** One POST to Text Search. Returns ['body' => decoded array] or ['err' => short reason]. The key goes only in a header. */
function gp_post(string $apiKey, array $req): array {
    $dev = preg_match('~^http://127\.0\.0\.1:\d{1,5}/~', GP_DEV_ENDPOINT) ? GP_DEV_ENDPOINT : '';
    $url = $dev !== '' ? $dev : GP_ENDPOINT;
    $json = json_encode($req, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    $hdr = ['Content-Type: application/json', 'X-Goog-Api-Key: ' . $apiKey, 'X-Goog-FieldMask: ' . GP_FIELDS];
    $status = 0; $body = '';
    if (function_exists('curl_init') && !CK_NO_CURL) {
        $ch = curl_init($url);
        $opts = [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json, CURLOPT_HTTPHEADER => $hdr, CURLOPT_RETURNTRANSFER => true,
                 CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => GP_TIMEOUT, CURLOPT_NOSIGNAL => true,
                 CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_USERAGENT => 'report-card-check/1.0'];
        if ($dev !== '') $opts[CURLOPT_PROXY] = '';   // local stub: never through a proxy
        curl_setopt_array($ch, $opts);
        $resp = curl_exec($ch);
        $errno = curl_errno($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($resp === false) return ['err' => $errno === 28 ? 'timeout' : 'no connection'];
        $body = (string)$resp;
    } else {
        if (!ini_get('allow_url_fopen')) return ['err' => 'no connection'];
        $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $hdr) . "\r\n", 'content' => $json,
                                                 'timeout' => GP_TIMEOUT, 'ignore_errors' => true, 'follow_location' => 0, 'proxy' => ''],
                                      'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $t0 = microtime(true);
        $resp = @file_get_contents($url, false, $ctx, 0, 1000000);
        if ($resp === false) return ['err' => microtime(true) - $t0 >= GP_TIMEOUT - 0.5 ? 'timeout' : 'no connection'];
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', (string)($http_response_header[0] ?? ''), $m)) $status = (int)$m[1];
        $body = $resp;
    }
    if ($status < 200 || $status >= 300) return ['err' => 'Google answered HTTP ' . $status];   // body not echoed or logged
    $j = json_decode($body, true);
    if (!is_array($j)) return ['err' => 'unreadable answer'];
    return ['body' => $j];
}

/** Pick the place: website host matches the checked site, else the first close name match, else null. */
function gp_pick(array $places, string $site, string $name): ?array {
    foreach ($places as $pl) if (is_array($pl) && !empty($pl['websiteUri']) && is_string($pl['websiteUri']) && gp_site_of($pl['websiteUri']) === $site) return $pl;
    foreach ($places as $pl) if (is_array($pl) && is_string($pl['displayName']['text'] ?? null) && gp_name_close($name, $pl['displayName']['text'])) return $pl;
    return null;
}

/** The parts we keep (and cache) from a place: public business facts only. */
function gp_slim(array $pl): array {
    $hours = $pl['regularOpeningHours'] ?? null;
    return [
        'name'    => ck_clean($pl['displayName']['text'] ?? '', 80),
        'rating'  => isset($pl['rating']) && is_numeric($pl['rating']) ? round((float)$pl['rating'], 1) : null,
        'reviews' => isset($pl['userRatingCount']) && is_numeric($pl['userRatingCount']) ? max(0, (int)$pl['userRatingCount']) : 0,
        'phone'   => gp_phone((string)($pl['nationalPhoneNumber'] ?? '')) ?: gp_phone((string)($pl['internationalPhoneNumber'] ?? '')),
        'hours'   => is_array($hours) && (!empty($hours['periods']) || !empty($hours['weekdayDescriptions'])),
    ];
}

/** Map a place onto report card answers. $tels = the site's tel: numbers (null when the site couldn't be read). */
function gp_answer(array $g, ?array $tels): array {
    $r = $g['rating']; $n = $g['reviews'];
    $answers = [
        'rating' => $r === null ? 'd' : ($r >= 4.7 ? 'a' : ($r >= 4.3 ? 'b' : ($r >= 4.0 ? 'c' : 'd'))),
        'count'  => $n >= 100 ? 'a' : ($n >= 40 ? 'b' : ($n >= 10 ? 'c' : 'd')),
    ];
    $found = [
        'rating' => $r === null ? 'No Google rating yet' : 'Google shows ' . number_format($r, 1) . ' stars',
        'count'  => $n === 0 ? 'No Google reviews yet' : ($n === 1 ? '1 Google review' : $n . ' Google reviews'),
    ];
    if ($tels !== null) {   // only when the website was read: otherwise there's nothing to compare
        $site = array_map('strval', $tels);
        $phoneOk = $g['phone'] !== '' && in_array($g['phone'], $site, true);
        $answers['gmatch'] = $phoneOk && $g['hours'];
        $found['gmatch'] = $answers['gmatch'] ? "Google's phone matches your website"
            : ($g['phone'] === '' ? 'Google shows no phone number'
            : (!$site ? 'No tap-to-call number on your website to compare'
            : (!$phoneOk ? "Google's phone doesn't match your website" : 'Google shows no opening hours')));
    }
    return ['status' => 'ok', 'name' => $g['name'], 'rating' => $r, 'reviews' => $n, 'answers' => $answers, 'found' => $found];
}

/** The whole lookup. Never throws; any problem is {"status":"error"} so the report card keeps working. */
function gp_lookup(array $cfg, string $name, string $town, string $site, ?array $tels): array {
    $apiKey = trim((string)($cfg['places_key'] ?? ''));
    if ($apiKey === '' || $apiKey[0] === '[') return ['status' => 'off'];
    if (!preg_match('/^[A-Za-z0-9_\-]{20,200}$/', $apiKey)) return ['status' => 'error', 'reason' => 'the Google key in .env looks wrong'];
    if ($name === '') return ['status' => 'off', 'reason' => 'no business name'];
    $ckey = "places\n" . strtolower($name) . "\n" . strtolower($town) . "\n" . $site;
    $c = ck_cache_get($ckey);
    if (is_array($c) && array_key_exists('place', $c)) return is_array($c['place']) ? gp_answer($c['place'], $tels) : ['status' => 'nomatch'];
    $cap = isset($cfg['places_cap']) && is_int($cfg['places_cap']) ? max(0, $cfg['places_cap']) : GP_CAP_DEFAULT;
    $go = gp_reserve($cap);
    if ($go === false) return ['status' => 'off', 'reason' => 'monthly limit reached'];
    if ($go === null) return ['status' => 'error', 'reason' => 'usage counter unavailable'];   // can't count, so don't call
    try {
        $res = gp_post($apiKey, [
            'textQuery' => trim("$name $town") . ' OH',
            'maxResultCount' => 3,
            'regionCode' => 'US',
            'locationBias' => ['circle' => ['center' => ['latitude' => 39.1031, 'longitude' => -84.5120], 'radius' => 50000.0]],
        ]);
    } catch (Throwable $e) {
        $res = ['err' => 'lookup failed'];
    }
    if (isset($res['err'])) return ['status' => 'error', 'reason' => $res['err']];
    $places = is_array($res['body']['places'] ?? null) ? array_slice($res['body']['places'], 0, 3) : [];
    $pl = gp_pick($places, $site, $name);
    $slim = $pl ? gp_slim($pl) : null;
    ck_cache_put($ckey, ['place' => $slim], GP_CACHE);
    return $slim ? gp_answer($slim, $tels) : ['status' => 'nomatch'];
}

// ---------------------------------------------------------------- request

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') out(405, ['ok' => false, 'error' => 'Use the report card on the home page to check a website.']);

// Spam checks: hidden field stays empty; people take at least 2 seconds
if (trim((string)($_POST['website'] ?? '')) !== '' || (float)($_POST['elapsed'] ?? 0) < 2) {
    out(200, ['ok' => false, 'error' => "We couldn't check that just now. Please try again."]);
}

$raw = is_string($_POST['url'] ?? null) ? $_POST['url'] : '';
$raw = trim(preg_replace('/[\x00-\x1F\x7F]+/', '', $raw));
if ($raw === '') out(200, ['ok' => false, 'error' => 'Type your website address, like yourbusiness.com.']);
if (strlen($raw) > 500 || preg_match('/\s/', $raw)) out(200, ['ok' => false, 'error' => MSG_NOT_SITE]);
$typedScheme = (bool)preg_match('~^[a-z][a-z0-9+.\-]*://~i', $raw);
if (!$typedScheme) {
    if (substr($raw, 0, 2) === '//') $raw = 'https:' . $raw;
    elseif (preg_match('~^[a-z][a-z0-9+.\-]*:(?!\d+(/|$))~i', $raw)) out(200, ['ok' => false, 'error' => MSG_NOT_SITE]);   // javascript:, mailto:, data: ...
    else $raw = 'https://' . $raw;
}
$gName = ck_clean(is_string($_POST['name'] ?? null) ? $_POST['name'] : '', 120);   // for the Google lookup only; never logged
$gTown = ck_clean(is_string($_POST['town'] ?? null) ? $_POST['town'] : '', 60);
$GOFF_REFUSED = ['status' => 'off', 'reason' => 'address refused'];
$p = ck_parse($raw, false);   // the visitor's own query string and #part are dropped
if (isset($p['err'])) {
    $errs = [
        'scheme'   => "We can only check regular websites (addresses starting with http or https).",
        'creds'    => "Leave out any username or password. Just type the web address, like yourbusiness.com.",
        'port'     => "We can only check regular websites, without a port number. Try just yourbusiness.com.",
        'notsite'  => MSG_NOT_SITE,
    ];
    if (isset($errs[$p['err']])) { ck_log('', 'invalid'); out(200, ['ok' => false, 'error' => $errs[$p['err']]]); }
    $site = '';
    if (preg_match('~^https?://(?:\[([^\]]+)\]|([^/:?#]+))~i', $raw, $sm)) $site = strtolower($sm[1] !== '' ? $sm[1] : ($sm[2] ?? ''));
    $site = ck_clean(preg_replace('/^www\./', '', $site), 120);
    ck_log($site, 'refused');
    out(200, ['ok' => true, 'readable' => false, 'site' => $site, 'reason' => ck_reason($p['err']), 'google' => $GOFF_REFUSED]);   // never looked up
}
$site = preg_replace('/^www\./', '', $p['host']) . ($p['default'] ? '' : ':' . $p['port']);
$key = $site . ($p['pathq'] === '/' ? '' : $p['pathq']);

if (!ck_rate_ok()) out(429, ['ok' => false, 'error' => "That's a lot of checks in a short time. Give it a few minutes and try again."]);

// 1. the website check (24-hour cache; the site's tel: numbers ride along in the cache as _tels, never in the response)
$unsafe = false;
$cached = ck_cache_get($key);
if ($cached !== null && (empty($cached['readable']) || isset($cached['_tels']))) {
    $data = $cached;
    $how = 'readable=' . (!empty($cached['readable']) ? 'yes' : 'no') . "\tcache";
} else {
    $res = ck_run($p, $typedScheme);
    if ($res['readable']) {
        $data = ['ok' => true, 'readable' => true, 'site' => $site, 'checked' => date('c'), 'pages' => $res['pages'], 'answers' => $res['answers'], 'found' => $res['found']];
        ck_cache_put($key, $data + ['_tels' => $res['tels']], CK_CACHE_OK);
        $data['_tels'] = $res['tels'];
    } else {
        $data = ['ok' => true, 'readable' => false, 'site' => $site, 'reason' => ck_reason($res['err'])];
        // refusals and server limits aren't cached; "couldn't read it" is, briefly
        $unsafe = in_array($res['err'], ['notpublic', 'self'], true) || strpos($res['err'], 'badredirect') === 0;
        if (!$unsafe && $res['err'] !== 'nopin') ck_cache_put($key, $data, $res['err'] === 'js' || $res['err'] === 'nothtml' ? CK_CACHE_OK : CK_CACHE_FAIL);
    }
    $how = 'readable=' . ($res['readable'] ? 'yes' : 'no') . "\tfetched" . ($res['readable'] ? '' : ' ' . preg_replace('/[^a-z:]/', '', $res['err']));
}
$tels = !empty($data['readable']) ? array_map('strval', (array)($data['_tels'] ?? [])) : null;
unset($data['_tels']);

// 2. the optional Google lookup (off without a key; never for an address refused as unsafe)
try {
    $data['google'] = $unsafe ? $GOFF_REFUSED : gp_lookup($CFG, $gName, $gTown, $site, $tels);
} catch (Throwable $e) {
    $data['google'] = ['status' => 'error', 'reason' => 'lookup failed'];
}
if (trim((string)($CFG['places_key'] ?? '')) !== '') $how .= ' google=' . $data['google']['status'];
ck_log($site, $how);
out(200, $data);
