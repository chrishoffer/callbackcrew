<?php
/*
 * Missed Money Check form handler.
 *  GET  send.php?info=1  -> the public contact details from config.php (name, phone, email)
 *  POST send.php         -> checks a lead, emails it to lead_to, and keeps a CSV backup
 * No settings in here; edit config.php.
 */
define('MMC', 1);
$cfg = require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out($code, $data) { http_response_code($code); echo json_encode($data); exit; }
function is_placeholder($v) { return $v === '' || $v[0] === '['; }
function clean($v, $max) {
    $v = is_string($v) ? $v : '';
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v);   // no line breaks or control characters
    $v = trim(preg_replace('/\s+/u', ' ', $v));
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    if (!isset($_GET['info'])) out(404, ['ok' => false]);
    $pub = [];
    foreach (['name' => 'your_name', 'phone' => 'phone', 'email' => 'email'] as $k => $c) {
        $v = (string)($cfg[$c] ?? '');
        $pub[$k] = is_placeholder($v) ? '' : $v;
    }
    out(200, $pub);
}
if ($method !== 'POST') out(405, ['ok' => false]);

$reach = is_placeholder((string)$cfg['phone']) ? '' : ' or call ' . $cfg['phone'];
$fail = function ($msg) { out(422, ['ok' => false, 'error' => $msg]); };

// Not set up yet
if (!filter_var($cfg['lead_to'], FILTER_VALIDATE_EMAIL) || !filter_var($cfg['from_email'], FILTER_VALIDATE_EMAIL)) {
    out(503, ['ok' => false, 'error' => "The form isn't switched on yet. Please try again soon$reach."]);
}

// Spam checks: hidden field must stay empty; humans take more than 3 seconds
if (trim((string)($_POST['website'] ?? '')) !== '' || (int)($_POST['elapsed'] ?? 0) < 3) {
    out(200, ['ok' => true]);   // quietly drop bots
}

$shop   = clean($_POST['shop'] ?? '', 120);
$trade  = clean($_POST['trade'] ?? '', 40);
$town   = clean($_POST['town'] ?? '', 60);
$source = in_array($_POST['source'] ?? '', ['list', 'self'], true) ? $_POST['source'] : 'other';
$score  = max(0, min(100, (int)($_POST['score'] ?? 0)));
$name   = clean($_POST['name'] ?? '', 80);
$phone  = clean($_POST['phone'] ?? '', 30);
$email  = clean($_POST['email'] ?? '', 120);
$prefer = in_array($_POST['prefer'] ?? '', ['text', 'email', 'call'], true) ? $_POST['prefer'] : 'email';
$textOk = ($_POST['textOk'] ?? '0') === '1';

if ($shop === '') $fail('Look up your shop above first, or fill in the self-check.');
if ($name === '') $fail('Add your name so we know who to ask for.');
$digits = preg_replace('/\D/', '', $phone);
if ($phone !== '' && (strlen($digits) < 10 || strlen($digits) > 15)) $fail('That phone number looks off. Include the area code.');
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) $fail("That email doesn't look complete.");
if ($phone === '' && $email === '') $fail('Add a cell phone or an email so we can send the report.');
if (($prefer === 'text' || $prefer === 'call') && $phone === '') $fail('Add a cell phone, or pick email.');
if ($prefer === 'email' && $email === '') $fail('Add an email, or pick text or a call.');
if ($prefer === 'text' && !$textOk) $fail('Tick the box to say texts are OK, or pick email or a call.');

// Simple rate limit: one sent lead per visitor every 30 seconds (checked after the form is valid)
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
$stamp = sys_get_temp_dir() . '/mmc_' . md5($ip . __DIR__);
if (is_file($stamp) && time() - filemtime($stamp) < 30) $fail('Give it a few seconds and try again.');
@touch($stamp);

$when = date('D M j, Y g:i a T');
$lines = [
    "New request for a full report from the Missed Money Check.",
    "",
    "Shop:        $shop" . ($town !== '' ? " ($town)" : ''),
    "Trade:       $trade",
    "Quick score: $score out of 100" . ($source === 'self' ? ' (from the self-check)' : ' (from the list of checked shops)'),
    "",
    "Name:        $name",
    "Phone:       " . ($phone !== '' ? $phone : '-'),
    "Email:       " . ($email !== '' ? $email : '-'),
    "Send by:     " . ($prefer === 'call' ? 'a call' : $prefer),
    "Texts OK:    " . ($textOk ? 'yes' : 'no'),
    "",
    "Sent $when from " . ($_SERVER['HTTP_HOST'] ?? 'the check page') . '.',
];
$body = implode("\r\n", $lines);
$subject = 'New check page lead: ' . $shop;
$fromName = clean($cfg['from_name'] ?? 'Missed Money Check', 60);
$headers = [
    'From: ' . $fromName . ' <' . $cfg['from_email'] . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'X-Mailer: MissedMoneyCheck',
];
if ($email !== '') $headers[] = 'Reply-To: ' . $email;

// Backup copy first, so a lead isn't lost if mail fails
if (!empty($cfg['keep_csv'])) {
    $dir = __DIR__ . '/leads';
    if (!is_dir($dir)) @mkdir($dir, 0750);
    $fh = @fopen($dir . '/leads.csv', 'a');
    if ($fh) {
        if (flock($fh, LOCK_EX)) {
            if (filesize($dir . '/leads.csv') === 0) fputcsv($fh, ['when', 'shop', 'town', 'trade', 'score', 'source', 'name', 'phone', 'email', 'prefer', 'texts_ok']);
            $safe = function ($v) { return preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v; };  // no spreadsheet formulas
            fputcsv($fh, array_map($safe, [date('c'), $shop, $town, $trade, (string)$score, $source, $name, $phone, $email, $prefer, $textOk ? 'yes' : 'no']));
            flock($fh, LOCK_UN);
        }
        fclose($fh);
    }
}

$encSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
$sent = @mail($cfg['lead_to'], $encSubject, $body, implode("\r\n", $headers), '-f' . $cfg['from_email']);
if (!$sent) out(500, ['ok' => false, 'error' => "That didn't go through. Try once more$reach."]);

out(200, ['ok' => true]);
