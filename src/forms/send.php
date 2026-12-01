<?php
/*
 * Callback Crew form handler (PHP 8). One file for every form on a site.
 * Pattern from reference/check-page/siteground/send.php:
 *   honeypot field, 3-second minimum, 30-second rate limit (after validation),
 *   email to the lead inbox, CSV backup in the protected leads/ folder.
 * Added: several forms (POST form=grader|contact), and dry-run mode, which is ON
 * by default: instead of emailing, it writes the would-be email to leads/dry-run.log.
 *
 * Responses are JSON: {"ok":true} or {"ok":false,"error":"message for the visitor"}.
 */
define('CC_FORMS', 1);
$cfg = require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $data): void { http_response_code($code); echo json_encode($data); exit; }
function is_placeholder($v): bool { $v = (string)$v; return $v === '' || $v[0] === '['; }
function clean($v, int $max, bool $multiline = false): string {
    $v = is_string($v) ? $v : '';
    if ($multiline) {
        $v = str_replace(["\r\n", "\r"], "\n", $v);
        $v = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', $v);   // keep line breaks only
        $v = trim(preg_replace("/\n{3,}/", "\n\n", $v));
    } else {
        $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v);              // no line breaks or control characters
        $v = trim(preg_replace('/\s+/u', ' ', $v));
    }
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

/*
 * Form definitions. Field types: text, multiline, int, enum, bool.
 * 'contact' => true adds the shared rules: phone or email, best-way-to-reach, text consent.
 */
$FORMS = [
    'grader' => [
        'title'   => 'Report card: full report request',
        'subject' => fn($d) => 'New report card lead: ' . $d['shop'] . ($d['grade'] !== '' ? ' (grade ' . $d['grade'] . ')' : ''),
        'contact' => true,
        'fields'  => [
            'shop'     => ['label' => 'Business', 'type' => 'text', 'max' => 120, 'required' => 'Start your own report card first, so we know which business it\'s for.'],
            'trade'    => ['label' => 'Trade', 'type' => 'text', 'max' => 40],
            'town'     => ['label' => 'Town', 'type' => 'text', 'max' => 60],
            'score'    => ['label' => 'Score (out of 100)', 'type' => 'int', 'min' => 0, 'max' => 100],
            'grade'    => ['label' => 'Grade', 'type' => 'enum', 'opts' => ['A', 'B', 'C', 'D', 'F', '']],
            'sections' => ['label' => 'Sections answered (of 5)', 'type' => 'int', 'min' => 0, 'max' => 5],
            'answers'  => ['label' => 'Answers', 'type' => 'text', 'max' => 600],
            'name'     => ['label' => 'Name', 'type' => 'text', 'max' => 80, 'required' => 'Add your name so we know who to ask for.'],
            'phone'    => ['label' => 'Phone', 'type' => 'text', 'max' => 30],
            'email'    => ['label' => 'Email', 'type' => 'text', 'max' => 120],
            'prefer'   => ['label' => 'Reach by', 'type' => 'enum', 'opts' => ['text', 'email', 'call'], 'default' => 'email'],
            'textOk'   => ['label' => 'Texts OK', 'type' => 'bool'],
        ],
    ],
    'contact' => [
        'title'   => 'Contact page message',
        'subject' => fn($d) => 'New contact: ' . $d['name'] . ($d['shop'] !== '' ? ' (' . $d['shop'] . ')' : ''),
        'contact' => true,
        'fields'  => [
            'name'    => ['label' => 'Name', 'type' => 'text', 'max' => 80, 'required' => 'Add your name so I know who to ask for.'],
            'shop'    => ['label' => 'Business', 'type' => 'text', 'max' => 120],
            'phone'   => ['label' => 'Phone', 'type' => 'text', 'max' => 30],
            'email'   => ['label' => 'Email', 'type' => 'text', 'max' => 120],
            'message' => ['label' => 'Message', 'type' => 'multiline', 'max' => 1500],
            'prefer'  => ['label' => 'Reach by', 'type' => 'enum', 'opts' => ['call', 'text', 'email'], 'default' => 'call'],
            'textOk'  => ['label' => 'Texts OK', 'type' => 'bool'],
        ],
    ],
];

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST') out(405, ['ok' => false]);

$reach = is_placeholder($cfg['phone']) ? '' : ' or call ' . $cfg['phone'];
$fail = function (string $msg) { out(422, ['ok' => false, 'error' => $msg]); };

$formName = is_string($_POST['form'] ?? null) ? $_POST['form'] : '';
if (!isset($FORMS[$formName])) out(400, ['ok' => false, 'error' => 'Unknown form.']);
$F = $FORMS[$formName];

// Not switched on until .env has a real lead inbox and from address
if (!filter_var($cfg['lead_to'], FILTER_VALIDATE_EMAIL) || !filter_var($cfg['from_email'], FILTER_VALIDATE_EMAIL)) {
    out(503, ['ok' => false, 'error' => "The form isn't switched on yet. Please try again soon$reach."]);
}

// Spam checks: hidden field must stay empty; people take more than 3 seconds
if (trim((string)($_POST['website'] ?? '')) !== '' || (int)($_POST['elapsed'] ?? 0) < 3) {
    out(200, ['ok' => true]);   // quietly drop bots
}

// Read and clean each field
$d = [];
foreach ($F['fields'] as $key => $f) {
    $raw = $_POST[$key] ?? '';
    switch ($f['type']) {
        case 'int':
            $s = trim((string)$raw);
            $d[$key] = $s === '' ? '' : (string)max($f['min'], min($f['max'], (int)$s));
            break;
        case 'enum':
            $d[$key] = in_array($raw, $f['opts'], true) ? $raw : ($f['default'] ?? '');
            break;
        case 'bool':
            $d[$key] = ($raw === '1' || $raw === 'true' || $raw === 'on') ? 'yes' : 'no';
            break;
        case 'multiline':
            $d[$key] = clean($raw, $f['max'], true);
            break;
        default:
            $d[$key] = clean($raw, $f['max']);
    }
    if (!empty($f['required']) && $d[$key] === '') $fail($f['required']);
}

// Shared rules for forms that ask how to reach someone
if (!empty($F['contact'])) {
    $phone = $d['phone'] ?? ''; $email = $d['email'] ?? ''; $prefer = $d['prefer'] ?? 'email';
    $digits = preg_replace('/\D/', '', $phone);
    if ($phone !== '' && (strlen($digits) < 10 || strlen($digits) > 15)) $fail('That phone number looks off. Include the area code.');
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) $fail("That email doesn't look complete.");
    if ($phone === '' && $email === '') $fail('Add a cell phone or an email so we can reach you.');
    if (($prefer === 'text' || $prefer === 'call') && $phone === '') $fail('Add a cell phone, or pick email.');
    if ($prefer === 'email' && $email === '') $fail('Add an email, or pick text or a call.');
    if ($prefer === 'text' && ($d['textOk'] ?? 'no') !== 'yes') $fail('Tick the box to say texts are OK, or pick email or a call.');
}

// Simple rate limit: one sent form per visitor every 30 seconds (checked after the form is valid)
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
$stamp = sys_get_temp_dir() . '/cc_' . md5($ip . __DIR__);
if (is_file($stamp) && time() - filemtime($stamp) < 30) $fail('Give it a few seconds and try again.');
@touch($stamp);

// Build the email
$when = date('D M j, Y g:i a T');
$lines = ['New ' . strtolower($F['title']) . ' from ' . ($cfg['site_name'] ?: 'the website') . '.', ''];
$w = 0;
foreach ($F['fields'] as $f) $w = max($w, strlen($f['label']));
foreach ($F['fields'] as $key => $f) {
    $v = $d[$key] === '' ? '-' : $d[$key];
    if ($f['type'] === 'multiline' && strpos($v, "\n") !== false) $v = "\n  " . str_replace("\n", "\n  ", $v);
    $lines[] = str_pad($f['label'] . ':', $w + 2) . $v;
}
$lines[] = '';
$lines[] = "Sent $when from " . ($_SERVER['HTTP_HOST'] ?? 'the website') . '.';
$body = implode("\r\n", $lines);
$subject = ($F['subject'])($d);
$fromName = clean($cfg['from_name'] ?: 'Callback Crew', 60);
$headers = [
    'From: ' . $fromName . ' <' . $cfg['from_email'] . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'X-Mailer: CallbackCrewForms',
];
if (($d['email'] ?? '') !== '') $headers[] = 'Reply-To: ' . $d['email'];

$dir = __DIR__ . '/leads';
if (!is_dir($dir)) @mkdir($dir, 0750);

// Backup copy first, so a lead isn't lost if mail fails
if (!empty($cfg['keep_csv'])) {
    $csv = $dir . '/' . $formName . '.csv';
    $fh = @fopen($csv, 'a');
    if ($fh) {
        if (flock($fh, LOCK_EX)) {
            if (filesize($csv) === 0) fputcsv($fh, array_merge(['when'], array_keys($F['fields'])), ',', '"', '\\');
            $safe = function ($v) { return preg_match('/^[=+\-@\t]/', $v) ? "'" . $v : $v; };   // no spreadsheet formulas
            $row = array_merge([date('c')], array_map(fn($k) => str_replace("\n", ' / ', $d[$k]), array_keys($F['fields'])));
            fputcsv($fh, array_map($safe, $row), ',', '"', '\\');
            fflush($fh);
            flock($fh, LOCK_UN);
        }
        fclose($fh);
    }
}

// Optional HighLevel webhook (off unless HIGHLEVEL_WEBHOOK_ENABLED=1 in .env).
// Flat JSON so a HighLevel "Inbound Webhook" trigger can map each field to the contact.
// A webhook problem never blocks the visitor: the lead is already in the CSV and the email.
if (!empty($cfg['webhook_enabled'])) {
    $name = $d['name'] ?? '';
    $parts = preg_split('/\s+/', trim($name), 2);
    $payload = array_merge([
        'form'        => $formName,
        'first_name'  => $parts[0] ?? '',
        'last_name'   => $parts[1] ?? '',
        'phone'       => $d['phone'] ?? '',
        'email'       => $d['email'] ?? '',
        'company'     => $d['shop'] ?? '',
        'text_ok'     => $d['textOk'] ?? 'no',   // only text people who said yes
        'source'      => $_SERVER['HTTP_HOST'] ?? 'website',
        'submitted'   => date('c'),
    ], array_diff_key($d, array_flip(['name', 'phone', 'email', 'shop', 'textOk'])));
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $url = (string)$cfg['webhook_url'];
    $validUrl = filter_var($url, FILTER_VALIDATE_URL) && stripos($url, 'https://') === 0;
    $where = $validUrl ? parse_url($url, PHP_URL_HOST) . '/…' : '(no valid https URL set)';   // never log the full URL: it works like a password
    if ($cfg['dry_run']) {
        @file_put_contents($dir . '/dry-run.log', "==== " . date('c') . " DRY RUN: webhook NOT sent, would POST to $where ====\r\n$json\r\n\r\n", FILE_APPEND | LOCK_EX);
    } elseif ($validUrl) {
        $okHook = false; $err = '';
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4]);
            curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch);
            curl_close($ch);
            $okHook = $code >= 200 && $code < 300;
            if (!$okHook && $err === '') $err = "HTTP $code";
        } else {
            $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $json, 'timeout' => 6, 'ignore_errors' => true]]);
            $res = @file_get_contents($url, false, $ctx);
            $okHook = $res !== false && isset($http_response_header[0]) && preg_match('/\s2\d\d\s/', $http_response_header[0]);
            if (!$okHook) $err = $http_response_header[0] ?? 'no response';
        }
        if (!$okHook) @file_put_contents($dir . '/webhook-errors.log', date('c') . " $formName lead not sent to $where: $err\r\n", FILE_APPEND | LOCK_EX);
    }
}

// Dry run: log what would have been sent, send nothing
if ($cfg['dry_run']) {
    $log = "==== " . date('c') . " DRY RUN: email NOT sent ====\r\n"
         . "To: " . $cfg['lead_to'] . "\r\nSubject: " . $subject . "\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $body . "\r\n\r\n";
    @file_put_contents($dir . '/dry-run.log', $log, FILE_APPEND | LOCK_EX);
    out(200, ['ok' => true, 'dry_run' => true]);
}

$encSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
$sent = @mail($cfg['lead_to'], $encSubject, $body, implode("\r\n", $headers), '-f' . $cfg['from_email']);
if (!$sent) out(500, ['ok' => false, 'error' => "That didn't go through. Try once more$reach."]);

out(200, ['ok' => true]);
