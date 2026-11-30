<?php
/*
 * Callback Crew form settings.
 *
 * You don't edit this file. Secrets (lead inbox, from address, webhook) live in
 * a .env file, ideally one folder ABOVE public_html so the web can never reach it.
 * Public values (the phone shown in error messages) come from src/config/site.json
 * at build time.
 *
 * .env keys: LEAD_INBOX, FROM_EMAIL, FROM_NAME, DRY_RUN, HIGHLEVEL_WEBHOOK_ENABLED,
 * HIGHLEVEL_WEBHOOK_URL. See .env.example in the project.
 */
if (!defined('CC_FORMS')) { http_response_code(403); exit; }

function cc_load_env(): array {
    foreach ([dirname(__DIR__) . '/.env', __DIR__ . '/.env'] as $path) {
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
    'from_name'        => $env['FROM_NAME'] ?? 'Callback Crew',
    // Dry run is ON unless .env says DRY_RUN=0. In dry run nothing is emailed;
    // the would-be email is written to leads/dry-run.log instead.
    'dry_run'          => ($env['DRY_RUN'] ?? '1') !== '0',
    'webhook_enabled'  => ($env['HIGHLEVEL_WEBHOOK_ENABLED'] ?? '0') === '1',
    'webhook_url'      => $env['HIGHLEVEL_WEBHOOK_URL'] ?? '',
    'keep_csv'         => true,
    'phone'            => '{{ phone }}',
    'site_name'        => '{{ brand }}',
];
