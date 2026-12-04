<?php
/*
 * Local preview only. PHP's built-in server ignores .htaccess, so this router blocks
 * the same files SiteGround's .htaccess blocks: config.php, .env, the leads and check-cache folders,
 * CSV/log/markdown/JSON/zip files and the .htaccess files themselves.
 *
 *   php -S localhost:8000 -t dist/marketing tools/dev-router.php
 */
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$blocked = preg_match('~(^|/)(config\.php|\.env[^/]*|\.htaccess)$~i', $path)
        || preg_match('~^/(leads|check-cache)(/|$)~i', $path)
        || preg_match('~\.(csv|log|md|json|zip)$~i', $path);
if ($blocked) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "403 Forbidden\n";
    return true;
}
return false;   // let the built-in server handle everything else
