<?php
/*
 * Website form handler (PHP 8). One file for every form on a site.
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
        'subject' => fn($d) => 'New report card lead: ' . $d['shop'] . ($d['grade'] !== '' ? ' (grade ' . $d['grade'] . ')' : '')
                               . ($d['test_call'] === 'yes' ? ' — test call requested' : ''),
        'contact' => true,
        'fields'  => [
            'shop'     => ['label' => 'Business', 'type' => 'text', 'max' => 120, 'required' => 'Start your own report card first, so we know which business it\'s for.'],
            'trade'    => ['label' => 'Trade', 'type' => 'text', 'max' => 40],
            'town'     => ['label' => 'Town', 'type' => 'text', 'max' => 60],
            'site'     => ['label' => 'Website checked', 'type' => 'text', 'max' => 120],
            'score'    => ['label' => 'Score (out of 100)', 'type' => 'int', 'min' => 0, 'max' => 100],
            'grade'    => ['label' => 'Grade', 'type' => 'enum', 'opts' => ['A', 'B', 'C', 'D', 'F', '']],
            'sections' => ['label' => 'Sections answered (of 5)', 'type' => 'int', 'min' => 0, 'max' => 5],
            'answers'  => ['label' => 'Answers', 'type' => 'text', 'max' => 600],
            'name'     => ['label' => 'Name', 'type' => 'text', 'max' => 80, 'required' => 'Add your name so we know who to ask for.'],
            'phone'    => ['label' => 'Phone', 'type' => 'text', 'max' => 30],
            'email'    => ['label' => 'Email', 'type' => 'text', 'max' => 120],
            'prefer'   => ['label' => 'Reach by', 'type' => 'enum', 'opts' => ['text', 'email', 'call'], 'default' => 'email'],
            'textOk'   => ['label' => 'Texts OK', 'type' => 'bool'],
            'test_call'=> ['label' => 'Wants a free after-hours test call', 'type' => 'bool'],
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
    'intake' => [
        'title'   => 'Client intake form',
        'subject' => fn($d) => 'New client intake: ' . $d['shop'],
        'contact' => false,
        'fields'  => [
            'shop'            => ['label' => 'Business name', 'type' => 'text', 'max' => 120, 'required' => 'Add your business name.'],
            'legal_name'      => ['label' => 'Legal business name', 'type' => 'text', 'max' => 120],
            'business_type'   => ['label' => 'Business type', 'type' => 'enum', 'opts' => ['sole', 'llc', 'corp', 'notsure'], 'default' => 'notsure'],
            'owner'           => ['label' => 'Owner name', 'type' => 'text', 'max' => 80, 'required' => 'Add your name.'],
            'phone'           => ['label' => 'Owner cell', 'type' => 'text', 'max' => 30, 'required' => 'Add your cell phone so we can reach you.', 'phone' => true],
            'email'           => ['label' => 'Owner email', 'type' => 'text', 'max' => 120, 'required' => 'Add your email.', 'email' => true],
            'biz_phone'       => ['label' => 'Number customers call', 'type' => 'text', 'max' => 30, 'required' => 'Add the phone number customers call.', 'phone' => true],
            'biz_phone_type'  => ['label' => 'That number is a', 'type' => 'enum', 'opts' => ['cell', 'landline', 'voip', 'notsure'], 'default' => 'notsure'],
            'carrier'         => ['label' => 'Phone carrier', 'type' => 'enum', 'opts' => ['', 'verizon', 'att', 'tmobile', 'verizon_mvno', 'landline', 'voip', 'googlevoice', 'other', 'notsure'], 'required' => 'Pick the phone company for the number customers call (or "Not sure").'],
            'carrier_other'   => ['label' => 'Carrier (other)', 'type' => 'text', 'max' => 60],
            'site_url'        => ['label' => 'Current website', 'type' => 'text', 'max' => 200],
            'domain_status'   => ['label' => 'Own a domain', 'type' => 'enum', 'opts' => ['have', 'none', 'notsure'], 'default' => 'notsure'],
            'domain_where'    => ['label' => 'Domain registered with', 'type' => 'text', 'max' => 80],
            'services'        => ['label' => 'Services', 'type' => 'text', 'max' => 600, 'required' => 'Pick at least one service you offer.'],
            'services_other'  => ['label' => 'Other services', 'type' => 'text', 'max' => 300],
            'towns'           => ['label' => 'Towns served', 'type' => 'text', 'max' => 800, 'required' => 'Pick at least one town or area you serve.'],
            'towns_other'     => ['label' => 'Other towns', 'type' => 'text', 'max' => 300],
            'hours'           => ['label' => 'Hours', 'type' => 'text', 'max' => 200, 'required' => 'Add your hours (at least one open day).',
                                  'pattern' => '/^(mon|tue|wed|thu|fri|sat|sun)=(closed|\d{2}:\d{2}-\d{2}:\d{2})(; (mon|tue|wed|thu|fri|sat|sun)=(closed|\d{2}:\d{2}-\d{2}:\d{2})){6}$/'],
            'emergencies'     => ['label' => 'Takes emergency calls', 'type' => 'enum', 'opts' => ['no', 'yes', 'sometimes'], 'default' => 'no'],
            'callback_minutes'=> ['label' => 'Usual call-back time', 'type' => 'enum', 'opts' => ['15', '30', '60', 'sameday'], 'default' => 'sameday'],
            'gbp_status'      => ['label' => 'Has a Google Business Profile', 'type' => 'enum', 'opts' => ['yes', 'no', 'notsure'], 'default' => 'notsure'],
            'gbp_email'       => ['label' => 'Google account that owns it', 'type' => 'text', 'max' => 120, 'email' => true],
            'job_tool'        => ['label' => 'Tracks jobs in', 'type' => 'enum', 'opts' => ['paper', 'jobber', 'housecall', 'servicetitan', 'other'], 'default' => 'paper'],
            'job_tool_other'  => ['label' => 'Job tool (other)', 'type' => 'text', 'max' => 60],
            'review_link'     => ['label' => 'Google review link', 'type' => 'text', 'max' => 300],
            'insured'         => ['label' => 'Insured', 'type' => 'enum', 'opts' => ['yes', 'no', 'notsure'], 'default' => 'notsure'],
            'licensed'        => ['label' => 'Licenses', 'type' => 'text', 'max' => 200],
            'min_charge'      => ['label' => 'Minimum job or trip charge', 'type' => 'text', 'max' => 120],
            'brand_colors'    => ['label' => 'Colors or logo notes', 'type' => 'text', 'max' => 120],
            'photos_plan'     => ['label' => 'Photos', 'type' => 'enum', 'opts' => ['link', 'text', 'later'], 'default' => 'later'],
            'photos_link'     => ['label' => 'Photos link', 'type' => 'text', 'max' => 300],
            'text_signoff'    => ['label' => 'Texts signed as', 'type' => 'text', 'max' => 40],
            'notes'           => ['label' => 'Anything else', 'type' => 'multiline', 'max' => 1500],
            'consent'         => ['label' => 'OK to set up texting in business name', 'type' => 'bool'],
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
    if ($d[$key] !== '' && !empty($f['pattern']) && !preg_match($f['pattern'], $d[$key])) $fail('Check the ' . lcfirst($f['label']) . ' and try again.');
    if ($d[$key] !== '' && !empty($f['phone'])) { $n = strlen(preg_replace('/\D/', '', $d[$key])); if ($n < 10 || $n > 15) $fail('Check the ' . lcfirst($f['label']) . '. Include the area code.'); }
    if ($d[$key] !== '' && !empty($f['email']) && !filter_var($d[$key], FILTER_VALIDATE_EMAIL)) $fail('Check the ' . lcfirst($f['label']) . '. It doesn\'t look like a full email address.');
}

// Never accept passwords. Nothing on our forms asks for one, but people paste them in notes.
foreach ($d as $key => $v) {
    if (preg_match('/\b(pass(word|code|wd)?|pwd|pw)\s*(is|=|:)\s*\S/i', $v)) {
        $fail("Please don't put passwords in this form. We'll set up access with you directly, without you sharing a password.");
    }
}
if ($formName === 'intake' && ($d['consent'] ?? 'no') !== 'yes') $fail('Tick the box at the bottom to say the details are right and we can set up texting in your business name.');

// Shared rules for forms that ask how to reach someone
if (!empty($F['contact'])) {
    $phone = $d['phone'] ?? ''; $email = $d['email'] ?? ''; $prefer = $d['prefer'] ?? 'email';
    $digits = preg_replace('/\D/', '', $phone);
    if (($d['test_call'] ?? 'no') === 'yes' && $phone === '') $fail('Add a phone number so we can call.');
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
$fromName = clean($cfg['from_name'] ?: ($cfg['site_name'] ?: 'Website'), 60);
$headers = [
    'From: ' . $fromName . ' <' . $cfg['from_email'] . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'X-Mailer: SiteForms',
];
if (($d['email'] ?? '') !== '') $headers[] = 'Reply-To: ' . $d['email'];

$dir = __DIR__ . '/leads';
if (!is_dir($dir)) @mkdir($dir, 0750);

// Backup copy first, so a lead isn't lost if mail fails.
// One CSV per form (leads/grader.csv, leads/contact.csv, ...). If a form has gained or lost fields
// since its CSV was started (e.g. the grader's site and test_call columns, Dec 4, 2026), the old file
// is set aside as leads/<form>-before-<date>.csv and a fresh file starts with the new header, so
// columns never shift under an old header. All of this happens under one lock (leads/.csv.lock).
if (!empty($cfg['keep_csv'])) {
    $csv = $dir . '/' . $formName . '.csv';
    $header = array_merge(['when'], array_keys($F['fields']));
    $lk = @fopen($dir . '/.csv.lock', 'c');
    if ($lk) flock($lk, LOCK_EX);
    if (is_file($csv) && filesize($csv) > 0) {
        $rh = @fopen($csv, 'r');
        $first = $rh ? fgetcsv($rh, 0, ',', '"', '\\') : false;
        if ($rh) fclose($rh);
        if ($first !== $header) {
            $old = $dir . '/' . $formName . '-before-' . date('Y-m-d-His') . '.csv';
            if (!@rename($csv, $old)) $csv = $dir . '/' . $formName . '-' . substr(md5(implode(',', $header)), 0, 8) . '.csv';
        }
    }
    clearstatcache();
    $fh = @fopen($csv, 'a');
    if ($fh) {
        if (flock($fh, LOCK_EX)) {
            if (filesize($csv) === 0) fputcsv($fh, $header, ',', '"', '\\');
            $safe = function ($v) { return preg_match('/^[=+\-@\t]/', $v) ? "'" . $v : $v; };   // no spreadsheet formulas
            $row = array_merge([date('c')], array_map(fn($k) => str_replace("\n", ' / ', $d[$k]), array_keys($F['fields'])));
            fputcsv($fh, array_map($safe, $row), ',', '"', '\\');
            fflush($fh);
            flock($fh, LOCK_UN);
        }
        fclose($fh);
    }
    if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
}

// Optional push into HubSpot (off unless HUBSPOT_PUSH_ENABLED=1 in .env).
// Uses HubSpot's form submission address (no API key needed): each lead becomes a
// submission of a HubSpot form, which creates or updates the contact and can start
// that form's follow-up email. One HubSpot form per site form (grader, contact).
// A HubSpot problem never blocks the visitor: the lead is already in the CSV and the email.
if (!empty($cfg['hubspot_enabled']) && array_key_exists($formName, $cfg['hubspot_forms'] ?? [])) {
    $portal = preg_replace('/\D/', '', (string)$cfg['hubspot_portal']);
    $guid = strtolower((string)($cfg['hubspot_forms'][$formName] ?? ''));
    $host = ($cfg['hubspot_region'] ?? '') === 'eu1' ? 'api-eu1.hsforms.com' : 'api.hsforms.com';
    $ready = $portal !== '' && preg_match('/^[0-9a-f-]{36}$/', $guid);
    $name = $d['name'] ?? '';
    $parts = preg_split('/\s+/', trim($name), 2);
    // HubSpot property names: built-in ones as-is, our own ones start with cc_ (create them once in HubSpot)
    $map = [
        'email' => $d['email'] ?? '', 'firstname' => $parts[0] ?? '', 'lastname' => $parts[1] ?? '',
        'phone' => $d['phone'] ?? '', 'company' => $d['shop'] ?? '', 'city' => $d['town'] ?? '',
        'message' => $d['message'] ?? '',
        'cc_lead_form' => $formName, 'cc_trade' => $d['trade'] ?? '', 'cc_report_score' => $d['score'] ?? '',
        'cc_report_grade' => $d['grade'] ?? '', 'cc_report_answers' => $d['answers'] ?? '',
        'cc_reach_by' => $d['prefer'] ?? '', 'cc_texts_ok' => $d['textOk'] ?? 'no',
        'cc_test_call' => $d['test_call'] ?? '',   // grader only; create this property in HubSpot once
    ];
    $fields = [];
    foreach ($map as $k => $v) if ($v !== '') $fields[] = ['objectTypeId' => '0-1', 'name' => $k, 'value' => $v];
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $payload = ['fields' => $fields, 'context' => [
        'pageUri' => $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . '/' . ($formName === 'grader' ? 'index.html' : $formName . '.html'),
        'pageName' => $F['title'],
    ]];
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $where = $ready ? "$host (HubSpot form for '$formName')" : "(HubSpot portal ID or form ID for '$formName' not set)";   // IDs aren't logged
    if ($cfg['dry_run']) {
        @file_put_contents($dir . '/dry-run.log', "==== " . date('c') . " DRY RUN: HubSpot NOT sent, would POST to $where ====\r\n$json\r\n\r\n", FILE_APPEND | LOCK_EX);
    } elseif ($ready) {
        $url = "https://$host/submissions/v3/integration/submit/$portal/$guid";
        $okPush = false; $err = '';
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4]);
            $resp = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch);
            curl_close($ch);
            $okPush = $code >= 200 && $code < 300;
            if (!$okPush && $err === '') $err = "HTTP $code " . substr((string)$resp, 0, 300);
        } else {
            $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $json, 'timeout' => 6, 'ignore_errors' => true]]);
            $resp = @file_get_contents($url, false, $ctx);
            $okPush = $resp !== false && isset($http_response_header[0]) && preg_match('/\s2\d\d\s/', $http_response_header[0]);
            if (!$okPush) $err = ($http_response_header[0] ?? 'no response') . ' ' . substr((string)$resp, 0, 300);
        }
        if (!$okPush) @file_put_contents($dir . '/hubspot-errors.log', date('c') . " $formName lead not sent to HubSpot: $err\r\n", FILE_APPEND | LOCK_EX);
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
