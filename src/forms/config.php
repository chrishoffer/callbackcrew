<?php
/*
 * Website form settings.
 *
 * You don't edit this file. Settings (lead inbox, from address, HubSpot IDs) live in
 * a .env file, ideally one folder ABOVE public_html so the web can never reach it.
 * Public values (the phone shown in error messages) come from src/config/site.json
 * at build time.
 *
 * .env keys: LEAD_INBOX, FROM_EMAIL, FROM_NAME, DRY_RUN, HUBSPOT_PUSH_ENABLED,
 * HUBSPOT_PORTAL_ID, HUBSPOT_FORM_GRADER, HUBSPOT_FORM_CONTACT, HUBSPOT_REGION,
 * GOOGLE_PLACES_API_KEY (report card Google lookup; blank = off), GOOGLE_PLACES_MONTHLY_CAP.
 * See .env.example in the project.
 */
if (!defined('CC_FORMS')) { http_response_code(403); exit; }

function cc_load_env(): array {
    // The folder above is only used when it is off the web: never when it is, or sits inside,
    // a public_html folder (for example a subdomain at public_html/check, where the folder above
    // is another site's public folder). Then only the .env beside this file counts.
    $paths = [__DIR__ . '/.env'];
    if (!preg_match('~(^|[/\\\\])public_html([/\\\\]|$)~i', dirname(__DIR__))) array_unshift($paths, dirname(__DIR__) . '/.env');
    foreach ($paths as $path) {
        if (!is_file($path) || !is_readable($path)) continue;
        $env = [];
        foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) continue;
            [$k, $v] = array_map('trim', explode('=', $line, 2));
            if (strlen($v) >= 2 && ($v[0] === '"' || $v[0] === "'") && substr($v, -1) === $v[0]) $v = substr($v, 1, -1);
            $env[$k] = $v;
        }
        return $env;
    }
    return [];
}

$env = cc_load_env();

return [
    'lead_to'          => $env['LEAD_INBOX'] ?? '',
    'from_email'       => $env['FROM_EMAIL'] ?? '',
    'from_name'        => $env['FROM_NAME'] ?? '{{ brand }}',
    // Dry run is ON unless .env says DRY_RUN=0. In dry run nothing is emailed;
    // the would-be email is written to leads/dry-run.log instead.
    'dry_run'          => ($env['DRY_RUN'] ?? '1') !== '0',
    // Optional: each lead also goes into HubSpot as a form submission (no API key needed)
    'hubspot_enabled'  => ($env['HUBSPOT_PUSH_ENABLED'] ?? '0') === '1',
    'hubspot_portal'   => $env['HUBSPOT_PORTAL_ID'] ?? '',
    'hubspot_region'   => $env['HUBSPOT_REGION'] ?? 'na1',
    'hubspot_forms'    => [
        'grader'  => $env['HUBSPOT_FORM_GRADER'] ?? '',
        'contact' => $env['HUBSPOT_FORM_CONTACT'] ?? '',
    ],
    // Optional: report card Google lookup (check.php). OFF while the key is blank.
    // The key is a secret: it is only ever sent to Google in a request header, never shown or logged.
    'places_key'       => $env['GOOGLE_PLACES_API_KEY'] ?? '',
    // Text Search Enterprise: 1,000 free a month, then about $35 per 1,000 (Dec 4, 2026). 900 keeps a margin.
    'places_cap'       => (isset($env['GOOGLE_PLACES_MONTHLY_CAP']) && preg_match('/^\d+$/', $env['GOOGLE_PLACES_MONTHLY_CAP'])) ? (int)$env['GOOGLE_PLACES_MONTHLY_CAP'] : 900,
    'keep_csv'         => true,
    'phone'            => '{{ phone }}',
    'site_name'        => '{{ brand }}',
];
