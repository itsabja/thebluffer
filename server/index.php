<?php

declare(strict_types=1);
ob_start();

const APP_NAME = 'The Buffer';
const APP_FA_NAME = 'بلوف زن';
const CLIENT_KEY = 'THE_GAMBLER_CLIENT_KEY_3746934_ABUL48';
const BASE_DIR = __DIR__;
const DATA_FILE = __DIR__ . '/game_data.json';
const BACKUP_DIR = __DIR__ . '/backups';
const STORAGE_DIR = __DIR__ . '/storage';
const RATELIMIT_DIR = __DIR__ . '/storage/ratelimit';
const AUTH_FILE = __DIR__ . '/storage/auth.json';
const UPLOAD_BASE = __DIR__ . '/uploads';
const UPLOAD_IMAGES = __DIR__ . '/uploads/images';
const UPLOAD_AUDIO = __DIR__ . '/uploads/audio';
const MAX_UPLOAD_BYTES = 36700160;
const MAX_AUTO_BACKUPS = 40;
const SESSION_TIMEOUT = 7200;

function initializeDirectories(): void {
    foreach ([BACKUP_DIR, STORAGE_DIR, RATELIMIT_DIR, UPLOAD_BASE, UPLOAD_IMAGES, UPLOAD_AUDIO] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function ensureDirectoryProtection(): void {
    $denyAllRules = "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n";
    foreach ([BACKUP_DIR, STORAGE_DIR] as $protectedDir) {
        $ht = $protectedDir . '/.htaccess';
        if (!file_exists($ht)) {
            @file_put_contents($ht, $denyAllRules, LOCK_EX);
        }
    }
    $uploadHt = UPLOAD_BASE . '/.htaccess';
    if (!file_exists($uploadHt)) {
        $uploadRules = "Options -Indexes\n<IfModule mod_php.c>\nphp_flag engine off\n</IfModule>\n<IfModule mod_php7.c>\nphp_flag engine off\n</IfModule>\n<IfModule mod_php8.c>\nphp_flag engine off\n</IfModule>\n<FilesMatch \"\\.(php|php\\d|phtml|phar|pl|py|jsp|asp|sh|cgi|html|htm|svg|js)$\">\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n</FilesMatch>\n";
        @file_put_contents($uploadHt, $uploadRules, LOCK_EX);
    }
}

function atomicWrite(string $path, string $content): bool {
    $tmp = $path . '.tmp.' . bin2hex(random_bytes(6));
    if (@file_put_contents($tmp, $content, LOCK_EX) === false) {
        return false;
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

function ensureAuthStore(): array {
    if (!file_exists(AUTH_FILE)) {
        $default = [
            'username' => 'admin',
            'password_hash' => password_hash('admin', PASSWORD_BCRYPT)
        ];
        @atomicWrite(AUTH_FILE, (string)json_encode($default, JSON_PRETTY_PRINT));
        return $default;
    }
    $data = json_decode((string)@file_get_contents(AUTH_FILE), true);
    if (!is_array($data) || empty($data['username']) || empty($data['password_hash'])) {
        $fallback = [
            'username' => 'admin',
            'password_hash' => password_hash('admin', PASSWORD_BCRYPT)
        ];
        @atomicWrite(AUTH_FILE, (string)json_encode($fallback, JSON_PRETTY_PRINT));
        return $fallback;
    }
    return $data;
}

function isHttpsRequest(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function getBasePath(): string {
    $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
    $dir = rtrim(dirname($scriptName), '/');
    return $dir === '/' ? '' : $dir;
}

function getBaseUrl(): string {
    $scheme = isHttpsRequest() ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return $scheme . '://' . $host . getBasePath();
}

function getRoute(): string {
    if (isset($_GET['route']) && is_string($_GET['route'])) {
        return '/' . trim($_GET['route'], '/');
    }
    $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $base = getBasePath();
    if ($base !== '' && str_starts_with($uri, $base)) {
        $uri = substr($uri, strlen($base));
    }
    $uri = '/' . trim($uri, '/');
    return $uri === '/index.php' ? '/' : $uri;
}

function getClientIp(): string {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    return preg_replace('/[^a-zA-Z0-9\.\:]/', '', $ip) ?: '0.0.0.0';
}

function getHeaderValue(string $name): string {
    $target = strtolower($name);
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strtolower((string)$k) === $target) {
                    return trim((string)$v);
                }
            }
        }
    }
    $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    if (!empty($_SERVER[$serverKey])) {
        return trim((string)$_SERVER[$serverKey]);
    }
    $redirectKey = 'REDIRECT_' . $serverKey;
    if (!empty($_SERVER[$redirectKey])) {
        return trim((string)$_SERVER[$redirectKey]);
    }
    return '';
}

function sendJson(array $payload, int $status = 200): void {
    if (ob_get_length()) {
        ob_clean();
    }
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function handleGameDataApi(): void {
    if (isset($_SERVER['HTTP_ORIGIN'])) {
        header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: X-Game-Client, Accept, Content-Type');
    header('Access-Control-Max-Age: 86400');

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'OPTIONS') {
        if (ob_get_length()) {
            ob_clean();
        }
        http_response_code(204);
        exit;
    }

    if ($method !== 'GET') {
        sendJson(['error' => 'Method Not Allowed'], 405);
    }

    $clientKey = getHeaderValue('X-Game-Client');
    if ($clientKey === '' || !hash_equals(CLIENT_KEY, $clientKey)) {
        sendJson(['error' => 'Forbidden'], 403);
    }

    $mode = $_GET['mode'] ?? '';
    if ($mode === 'sandbox') {
        sendJson([
            ['id' => 1, 'name' => 'Sandbox Item'],
            ['id' => 2, 'name' => 'Test Item']
        ], 200);
    }

    if (!file_exists(DATA_FILE)) {
        sendJson(['error' => 'Game data not found'], 500);
    }

    $content = @file_get_contents(DATA_FILE);
    if ($content === false) {
        sendJson(['error' => 'Failed to read game data'], 500);
    }

    $etag = '"' . md5($content) . '"';
    $ifNoneMatch = getHeaderValue('If-None-Match');
    if ($ifNoneMatch !== '' && trim($ifNoneMatch) === $etag) {
        if (ob_get_length()) {
            ob_clean();
        }
        http_response_code(304);
        header('ETag: ' . $etag);
        exit;
    }

    if (ob_get_length()) {
        ob_clean();
    }
    http_response_code(200);
    header('Content-Type: application/json; charset=utf-8');
    header('ETag: ' . $etag);
    header('Cache-Control: no-cache, must-revalidate');
    header('Content-Length: ' . strlen($content));
    echo $content;
    exit;
}

function configureSessionAndSecurityHeaders(): void {
    header('X-Frame-Options: SAMEORIGIN');
    header('X-Content-Type-Options: nosniff');
    header('X-XSS-Protection: 1; mode=block');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');

    ini_set('session.cookie_httponly', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.cookie_samesite', 'Strict');
    if (isHttpsRequest()) {
        ini_set('session.cookie_secure', '1');
    }

    session_start();

    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}

function isAuthenticated(): bool {
    if (empty($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
        return false;
    }
    $lastActive = $_SESSION['last_activity'] ?? 0;
    if ((time() - $lastActive) > SESSION_TIMEOUT) {
        $_SESSION = [];
        session_destroy();
        return false;
    }
    $_SESSION['last_activity'] = time();
    return true;
}

function getRateLimitFile(): string {
    return RATELIMIT_DIR . '/' . hash('sha256', getClientIp()) . '.json';
}

function checkRateLimit(): array {
    $file = getRateLimitFile();
    if (!file_exists($file)) {
        return ['allowed' => true, 'remaining' => 5, 'wait' => 0];
    }
    $data = json_decode((string)@file_get_contents($file), true);
    if (!is_array($data)) {
        return ['allowed' => true, 'remaining' => 5, 'wait' => 0];
    }
    $attempts = (int)($data['attempts'] ?? 0);
    $last = (int)($data['last_attempt'] ?? 0);
    if ($attempts >= 5) {
        $elapsed = time() - $last;
        if ($elapsed < 300) {
            return ['allowed' => false, 'remaining' => 0, 'wait' => 300 - $elapsed];
        }
        @unlink($file);
        return ['allowed' => true, 'remaining' => 5, 'wait' => 0];
    }
    return ['allowed' => true, 'remaining' => 5 - $attempts, 'wait' => 0];
}

function recordFailedAttempt(): void {
    $file = getRateLimitFile();
    $data = ['attempts' => 0, 'last_attempt' => time()];
    if (file_exists($file)) {
        $existing = json_decode((string)@file_get_contents($file), true);
        if (is_array($existing)) {
            $data['attempts'] = (int)($existing['attempts'] ?? 0);
        }
    }
    $data['attempts']++;
    $data['last_attempt'] = time();
    @atomicWrite($file, (string)json_encode($data));
}

function clearRateLimit(): void {
    $file = getRateLimitFile();
    if (file_exists($file)) {
        @unlink($file);
    }
}

function handleCaptcha(): void {
    if (!extension_loaded('gd')) {
        http_response_code(500);
        exit;
    }
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $code = '';
    for ($i = 0; $i < 5; $i++) {
        $code .= $chars[random_int(0, strlen($chars) - 1)];
    }

    $_SESSION['captcha_code'] = strtolower($code);
    $_SESSION['captcha_time'] = time();

    $width = 180;
    $height = 52;
    $img = imagecreatetruecolor($width, $height);
    imagealphablending($img, true);

    $bg = imagecolorallocate($img, 244, 247, 250);
    imagefilledrectangle($img, 0, 0, $width, $height, $bg);

    for ($i = 0; $i < 6; $i++) {
        $lineColor = imagecolorallocate($img, random_int(175, 215), random_int(185, 220), random_int(200, 235));
        imageline($img, random_int(0, $width), random_int(0, $height), random_int(0, $width), random_int(0, $height), $lineColor);
    }

    for ($i = 0; $i < 160; $i++) {
        $dotColor = imagecolorallocate($img, random_int(160, 220), random_int(170, 225), random_int(180, 230));
        imagesetpixel($img, random_int(0, $width - 1), random_int(0, $height - 1), $dotColor);
    }

    $palette = [
        [29, 35, 39],
        [34, 113, 177],
        [19, 94, 150],
        [44, 51, 56],
        [0, 112, 23]
    ];

    $startX = 16;
    for ($i = 0; $i < strlen($code); $i++) {
        $charImg = imagecreatetruecolor(18, 24);
        imagealphablending($charImg, false);
        imagesavealpha($charImg, true);
        $trans = imagecolorallocatealpha($charImg, 255, 255, 255, 127);
        imagefilledrectangle($charImg, 0, 0, 18, 24, $trans);

        $rgb = $palette[random_int(0, count($palette) - 1)];
        $textColor = imagecolorallocate($charImg, $rgb[0], $rgb[1], $rgb[2]);
        imagechar($charImg, 5, 4, 4, $code[$i], $textColor);

        $scaled = imagecreatetruecolor(34, 42);
        imagealphablending($scaled, false);
        imagesavealpha($scaled, true);
        $trans2 = imagecolorallocatealpha($scaled, 255, 255, 255, 127);
        imagefilledrectangle($scaled, 0, 0, 34, 42, $trans2);
        imagecopyresampled($scaled, $charImg, 0, 0, 0, 0, 34, 42, 18, 24);

        $angle = random_int(-15, 15);
        $rotated = imagerotate($scaled, $angle, $trans2);
        imagealphablending($rotated, false);
        imagesavealpha($rotated, true);

        $rw = imagesx($rotated);
        $rh = imagesy($rotated);
        $destX = $startX + ($i * 30) + random_int(-2, 2);
        $destY = (int)(($height - $rh) / 2) + random_int(-4, 4);

        imagecopy($img, $rotated, $destX, $destY, 0, 0, $rw, $rh);

        unset($charImg, $scaled, $rotated);
    }

    for ($i = 0; $i < 2; $i++) {
        $arcColor = imagecolorallocate($img, random_int(80, 140), random_int(110, 170), random_int(150, 210));
        imagearc($img, random_int(40, 140), random_int(10, 42), random_int(80, 180), random_int(20, 60), 0, 180, $arcColor);
    }

    if (ob_get_length()) {
        ob_clean();
    }
    header('Content-Type: image/png');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    imagepng($img);
    unset($img);
    exit;
}

function verifyCaptcha(string $input): bool {
    $expected = $_SESSION['captcha_code'] ?? '';
    $created = $_SESSION['captcha_time'] ?? 0;
    unset($_SESSION['captcha_code'], $_SESSION['captcha_time']);
    if ($expected === '' || (time() - $created) > 300) {
        return false;
    }
    return hash_equals($expected, strtolower(trim($input)));
}

function requireAdminAuth(): void {
    if (!isAuthenticated()) {
        sendJson(['error' => 'Session expired or unauthorized.'], 401);
    }
    $token = getHeaderValue('X-CSRF-TOKEN');
    if ($token === '') {
        $token = (string)($_POST['csrf_token'] ?? '');
    }
    if ($token === '' || !hash_equals($_SESSION['csrf_token'], $token)) {
        sendJson(['error' => 'Invalid security token (CSRF). Please refresh the page.'], 403);
    }
}

function parseIniBytes(string $val): int {
    $val = trim($val);
    if ($val === '') {
        return 0;
    }
    $unit = strtolower(substr($val, -1));
    $num = (int)$val;
    if ($unit === 'g') {
        return $num * 1073741824;
    }
    if ($unit === 'm') {
        return $num * 1048576;
    }
    if ($unit === 'k') {
        return $num * 1024;
    }
    return $num;
}

function getEffectiveMaxUpload(): int {
    $limits = [MAX_UPLOAD_BYTES];
    $uploadMax = parseIniBytes((string)ini_get('upload_max_filesize'));
    $postMax = parseIniBytes((string)ini_get('post_max_size'));
    if ($uploadMax > 0) {
        $limits[] = $uploadMax;
    }
    if ($postMax > 0) {
        $limits[] = $postMax;
    }
    return min($limits);
}

function formatBytes(int $bytes): string {
    if ($bytes >= 1048576) {
        return round($bytes / 1048576, 2) . ' MB';
    }
    if ($bytes >= 1024) {
        return round($bytes / 1024, 1) . ' KB';
    }
    return $bytes . ' B';
}

function pruneAutoBackups(): void {
    if (!is_dir(BACKUP_DIR)) {
        return;
    }
    $autoFiles = [];
    foreach (scandir(BACKUP_DIR) ?: [] as $f) {
        if (str_starts_with($f, 'autobackup_') && str_ends_with($f, '.json')) {
            $full = BACKUP_DIR . '/' . $f;
            $autoFiles[$full] = filemtime($full) ?: 0;
        }
    }
    if (count($autoFiles) <= MAX_AUTO_BACKUPS) {
        return;
    }
    asort($autoFiles);
    $toDelete = count($autoFiles) - MAX_AUTO_BACKUPS;
    foreach (array_keys($autoFiles) as $file) {
        if ($toDelete <= 0) {
            break;
        }
        @unlink($file);
        $toDelete--;
    }
}

function getBackupsList(): array {
    if (!is_dir(BACKUP_DIR)) {
        return [];
    }
    $items = [];
    foreach (scandir(BACKUP_DIR) ?: [] as $f) {
        if (str_ends_with($f, '.json')) {
            $p = BACKUP_DIR . '/' . $f;
            $sizeBytes = filesize($p) ?: 0;
            $mtime = filemtime($p) ?: 0;
            $items[] = [
                'name' => $f,
                'type' => str_starts_with($f, 'manual_') ? 'manual' : 'auto',
                'bytes' => $sizeBytes,
                'size' => round($sizeBytes / 1024, 2) . ' KB',
                'mtime' => $mtime,
                'time' => date('Y-m-d H:i:s', $mtime ?: time())
            ];
        }
    }
    usort($items, static fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $items;
}

function getMediaList(): array {
    $media = [];
    $baseUrl = getBaseUrl();
    foreach (['images' => UPLOAD_IMAGES, 'audio' => UPLOAD_AUDIO] as $type => $dir) {
        if (!is_dir($dir)) {
            continue;
        }
        foreach (scandir($dir) ?: [] as $f) {
            if ($f === '.' || $f === '..' || $f === '.htaccess') {
                continue;
            }
            $path = $dir . '/' . $f;
            if (!is_file($path)) {
                continue;
            }
            $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
            $dimensions = null;
            if ($type === 'images') {
                $info = @getimagesize($path);
                if (is_array($info)) {
                    $dimensions = $info[0] . 'x' . $info[1];
                }
            }
            $sizeBytes = filesize($path) ?: 0;
            $mtime = filemtime($path) ?: 0;
            $media[] = [
                'name' => $f,
                'type' => $type,
                'ext' => $ext,
                'url' => $baseUrl . '/uploads/' . $type . '/' . rawurlencode($f),
                'bytes' => $sizeBytes,
                'size' => formatBytes($sizeBytes),
                'dimensions' => $dimensions,
                'mtime' => $mtime,
                'time' => date('Y-m-d H:i', $mtime ?: time())
            ];
        }
    }
    usort($media, static fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $media;
}

function verifyMagicBytes(string $filePath, string $ext): bool {
    $head = @file_get_contents($filePath, false, null, 0, 32);
    if ($head === false || strlen($head) < 4) {
        return false;
    }
    switch ($ext) {
        case 'jpg':
            return substr($head, 0, 3) === "\xFF\xD8\xFF";
        case 'png':
            return substr($head, 0, 8) === "\x89PNG\r\n\x1A\n";
        case 'gif':
            return str_starts_with($head, 'GIF87a') || str_starts_with($head, 'GIF89a');
        case 'webp':
            return strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP';
        case 'mp3':
            if (substr($head, 0, 3) === 'ID3') {
                return true;
            }
            $b0 = ord($head[0]);
            $b1 = ord($head[1]);
            return $b0 === 0xFF && ($b1 & 0xE0) === 0xE0;
        case 'wav':
            return strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WAVE';
        case 'ogg':
            return substr($head, 0, 4) === 'OggS';
        case 'aac':
            if (substr($head, 0, 4) === 'ADIF') {
                return true;
            }
            $b0 = ord($head[0]);
            $b1 = ord($head[1]);
            if ($b0 === 0xFF && ($b1 & 0xF0) === 0xF0) {
                return true;
            }
            return strlen($head) >= 8 && substr($head, 4, 4) === 'ftyp';
        case 'm4a':
            return strlen($head) >= 8 && substr($head, 4, 4) === 'ftyp';
    }
    return false;
}

function getDiagnostics(): array {
    $auth = ensureAuthStore();
    return [
        'php_version' => PHP_VERSION,
        'gd_enabled' => extension_loaded('gd'),
        'fileinfo_enabled' => extension_loaded('fileinfo'),
        'data_file' => realpath(DATA_FILE) ?: DATA_FILE,
        'data_writable' => is_writable(DATA_FILE) || is_writable(dirname(DATA_FILE)),
        'upload_dir' => realpath(UPLOAD_BASE) ?: UPLOAD_BASE,
        'upload_writable' => is_writable(UPLOAD_IMAGES) && is_writable(UPLOAD_AUDIO),
        'backup_dir' => realpath(BACKUP_DIR) ?: BACKUP_DIR,
        'backup_writable' => is_writable(BACKUP_DIR),
        'php_upload_max' => ini_get('upload_max_filesize'),
        'php_post_max' => ini_get('post_max_size'),
        'effective_max' => formatBytes(getEffectiveMaxUpload()),
        'effective_max_bytes' => getEffectiveMaxUpload(),
        'api_endpoint' => getBaseUrl() . '/api/game-data',
        'sandbox_endpoint' => getBaseUrl() . '/api/game-data?mode=sandbox',
        'client_key_configured' => CLIENT_KEY !== 'THE_GAMBLER_CLIENT_KEY_3746934_ABUL48' && CLIENT_KEY !== '',
        'admin_username' => $auth['username'],
        'disk_free' => function_exists('disk_free_space') ? formatBytes((int)@disk_free_space(BASE_DIR)) : 'Unknown'
    ];
}

function ensureInitialJson(): string {
    if (file_exists(DATA_FILE)) {
        $content = @file_get_contents(DATA_FILE);
        if ($content !== false && $content !== '') {
            return $content;
        }
    }
    $initial = (string)json_encode([
        ['id' => 1, 'name' => 'Initial Game Item', 'enabled' => true]
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    @atomicWrite(DATA_FILE, $initial);
    return $initial;
}

function handleAdminPost(string $route): void {
    if ($route === '/api/admin/login') {
        $rate = checkRateLimit();
        if (!$rate['allowed']) {
            sendJson(['error' => 'Too many failed login attempts. Try again in ' . $rate['wait'] . ' seconds.'], 429);
        }

        $captcha = (string)($_POST['captcha'] ?? '');
        if (!verifyCaptcha($captcha)) {
            recordFailedAttempt();
            sendJson(['error' => 'Invalid or expired security captcha code.'], 400);
        }

        $user = trim((string)($_POST['username'] ?? ''));
        $pass = (string)($_POST['password'] ?? '');
        $auth = ensureAuthStore();

        if (hash_equals($auth['username'], $user) && password_verify($pass, $auth['password_hash'])) {
            clearRateLimit();
            session_regenerate_id(true);
            $_SESSION['authenticated'] = true;
            $_SESSION['last_activity'] = time();
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            sendJson(['success' => true]);
        }

        recordFailedAttempt();
        sendJson(['error' => 'Invalid username or password.'], 401);
    }

    requireAdminAuth();

    if ($route === '/api/admin/json/save') {
        $raw = (string)($_POST['content'] ?? '');
        $decoded = json_decode($raw, true);
        if ($decoded === null && json_last_error() !== JSON_ERROR_NONE) {
            sendJson(['error' => 'JSON Syntax Error: ' . json_last_error_msg()], 400);
        }

        if (file_exists(DATA_FILE) && filesize(DATA_FILE) > 0) {
            $autoBackup = BACKUP_DIR . '/autobackup_' . date('Y-m-d_His') . '_' . bin2hex(random_bytes(2)) . '.json';
            @copy(DATA_FILE, $autoBackup);
            pruneAutoBackups();
        }

        $formatted = json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($formatted === false || !atomicWrite(DATA_FILE, $formatted)) {
            sendJson(['error' => 'Could not write game_data.json. Check permissions.'], 500);
        }

        sendJson([
            'success' => true,
            'message' => 'game_data.json saved atomically with auto-backup.',
            'formatted' => $formatted,
            'backups' => getBackupsList(),
            'bytes' => strlen($formatted)
        ]);
    }

    if ($route === '/api/admin/backups/create') {
        if (!file_exists(DATA_FILE)) {
            sendJson(['error' => 'game_data.json does not exist yet.'], 404);
        }
        $name = 'manual_' . date('Y-m-d_His') . '_' . bin2hex(random_bytes(3)) . '.json';
        if (!@copy(DATA_FILE, BACKUP_DIR . '/' . $name)) {
            sendJson(['error' => 'Failed to create backup file.'], 500);
        }
        sendJson([
            'success' => true,
            'message' => 'Manual backup created: ' . $name,
            'backups' => getBackupsList()
        ]);
    }

    if ($route === '/api/admin/backups/load') {
        $file = basename((string)($_POST['file'] ?? ''));
        $target = BACKUP_DIR . '/' . $file;
        if (!str_ends_with($file, '.json') || !is_file($target)) {
            sendJson(['error' => 'Backup file not found.'], 404);
        }
        $content = @file_get_contents($target);
        if ($content === false) {
            sendJson(['error' => 'Failed to read backup file.'], 500);
        }
        sendJson(['success' => true, 'content' => $content, 'file' => $file]);
    }

    if ($route === '/api/admin/backups/restore') {
        $file = basename((string)($_POST['file'] ?? ''));
        $target = BACKUP_DIR . '/' . $file;
        if (!str_ends_with($file, '.json') || !is_file($target)) {
            sendJson(['error' => 'Backup file not found.'], 404);
        }
        $content = @file_get_contents($target);
        if ($content === false) {
            sendJson(['error' => 'Failed to read backup file.'], 500);
        }
        $decoded = json_decode($content, true);
        if ($decoded === null && json_last_error() !== JSON_ERROR_NONE) {
            sendJson(['error' => 'Backup contains invalid JSON.'], 400);
        }

        if (file_exists(DATA_FILE) && filesize(DATA_FILE) > 0) {
            $safety = BACKUP_DIR . '/autobackup_prerestore_' . date('Y-m-d_His') . '_' . bin2hex(random_bytes(2)) . '.json';
            @copy(DATA_FILE, $safety);
            pruneAutoBackups();
        }

        $formatted = json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($formatted === false || !atomicWrite(DATA_FILE, $formatted)) {
            sendJson(['error' => 'Failed to restore game_data.json.'], 500);
        }
        sendJson([
            'success' => true,
            'message' => 'Restored "' . $file . '" into game_data.json.',
            'content' => $formatted,
            'backups' => getBackupsList()
        ]);
    }

    if ($route === '/api/admin/backups/delete') {
        $file = basename((string)($_POST['file'] ?? ''));
        $target = BACKUP_DIR . '/' . $file;
        if (!str_ends_with($file, '.json') || !is_file($target)) {
            sendJson(['error' => 'Backup file not found.'], 404);
        }
        if (!@unlink($target)) {
            sendJson(['error' => 'Failed to delete backup.'], 500);
        }
        sendJson([
            'success' => true,
            'message' => 'Backup removed: ' . $file,
            'backups' => getBackupsList()
        ]);
    }

    if ($route === '/api/admin/media/upload') {
        if (!isset($_FILES['file'])) {
            sendJson(['error' => 'No file received by server.'], 400);
        }
        $file = $_FILES['file'];
        if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $errors = [
                UPLOAD_ERR_INI_SIZE => 'File exceeds PHP upload_max_filesize (' . ini_get('upload_max_filesize') . ').',
                UPLOAD_ERR_FORM_SIZE => 'File exceeds form MAX_FILE_SIZE.',
                UPLOAD_ERR_PARTIAL => 'File was partially uploaded.',
                UPLOAD_ERR_NO_FILE => 'No file uploaded.',
                UPLOAD_ERR_NO_TMP_DIR => 'Missing server temporary folder.',
                UPLOAD_ERR_CANT_WRITE => 'Failed writing file to disk.',
                UPLOAD_ERR_EXTENSION => 'Upload blocked by PHP extension.'
            ];
            sendJson(['error' => $errors[$file['error'] ?? -1] ?? 'Upload error.'], 400);
        }

        $tmpName = (string)($file['tmp_name'] ?? '');
        if ($tmpName === '' || !is_uploaded_file($tmpName)) {
            sendJson(['error' => 'Invalid upload source.'], 400);
        }

        $maxAllowed = getEffectiveMaxUpload();
        if (($file['size'] ?? 0) <= 0 || ($file['size'] ?? 0) > $maxAllowed) {
            sendJson(['error' => 'Invalid file size. Allowed limit: ' . formatBytes($maxAllowed)], 400);
        }

        $allowedMap = [
            'image/jpeg' => ['dir' => UPLOAD_IMAGES, 'ext' => 'jpg', 'type' => 'images'],
            'image/pjpeg' => ['dir' => UPLOAD_IMAGES, 'ext' => 'jpg', 'type' => 'images'],
            'image/png' => ['dir' => UPLOAD_IMAGES, 'ext' => 'png', 'type' => 'images'],
            'image/webp' => ['dir' => UPLOAD_IMAGES, 'ext' => 'webp', 'type' => 'images'],
            'image/gif' => ['dir' => UPLOAD_IMAGES, 'ext' => 'gif', 'type' => 'images'],
            'audio/mpeg' => ['dir' => UPLOAD_AUDIO, 'ext' => 'mp3', 'type' => 'audio'],
            'audio/mp3' => ['dir' => UPLOAD_AUDIO, 'ext' => 'mp3', 'type' => 'audio'],
            'audio/wav' => ['dir' => UPLOAD_AUDIO, 'ext' => 'wav', 'type' => 'audio'],
            'audio/x-wav' => ['dir' => UPLOAD_AUDIO, 'ext' => 'wav', 'type' => 'audio'],
            'audio/wave' => ['dir' => UPLOAD_AUDIO, 'ext' => 'wav', 'type' => 'audio'],
            'audio/ogg' => ['dir' => UPLOAD_AUDIO, 'ext' => 'ogg', 'type' => 'audio'],
            'application/ogg' => ['dir' => UPLOAD_AUDIO, 'ext' => 'ogg', 'type' => 'audio'],
            'audio/aac' => ['dir' => UPLOAD_AUDIO, 'ext' => 'aac', 'type' => 'audio'],
            'audio/x-aac' => ['dir' => UPLOAD_AUDIO, 'ext' => 'aac', 'type' => 'audio'],
            'audio/mp4' => ['dir' => UPLOAD_AUDIO, 'ext' => 'm4a', 'type' => 'audio'],
            'audio/x-m4a' => ['dir' => UPLOAD_AUDIO, 'ext' => 'm4a', 'type' => 'audio'],
            'video/mp4' => ['dir' => UPLOAD_AUDIO, 'ext' => 'm4a', 'type' => 'audio']
        ];

        $mime = '';
        if (class_exists('finfo')) {
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = (string)$finfo->file($tmpName);
        } elseif (function_exists('mime_content_type')) {
            $mime = (string)mime_content_type($tmpName);
        }

        if ($mime === '' || !isset($allowedMap[$mime])) {
            sendJson(['error' => 'Unsupported or unsafe file MIME: ' . htmlspecialchars($mime ?: 'unknown')], 400);
        }

        $meta = $allowedMap[$mime];

        $origExt = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));
        $validExtsForType = $meta['type'] === 'images'
            ? ['jpg', 'jpeg', 'png', 'webp', 'gif']
            : ['mp3', 'wav', 'ogg', 'oga', 'aac', 'm4a', 'mp4'];
        if ($origExt !== '' && !in_array($origExt, $validExtsForType, true)) {
            sendJson(['error' => 'File extension does not match detected content type.'], 400);
        }

        if (!verifyMagicBytes($tmpName, $meta['ext'])) {
            sendJson(['error' => 'Binary signature verification failed for .' . $meta['ext'] . ' payload.'], 400);
        }

        if ($meta['type'] === 'images') {
            $imgInfo = @getimagesize($tmpName);
            if ($imgInfo === false || ($imgInfo[0] ?? 0) < 1 || ($imgInfo[1] ?? 0) < 1) {
                sendJson(['error' => 'Invalid or corrupted image dimensions.'], 400);
            }
            $expectedImgTypes = [
                'jpg' => IMAGETYPE_JPEG,
                'png' => IMAGETYPE_PNG,
                'webp' => IMAGETYPE_WEBP,
                'gif' => IMAGETYPE_GIF
            ];
            if (($imgInfo[2] ?? 0) !== ($expectedImgTypes[$meta['ext']] ?? -1)) {
                sendJson(['error' => 'Image header mismatch detected.'], 400);
            }
        }

        $origBase = preg_replace('/[^a-zA-Z0-9_-]/', '-', pathinfo((string)($file['name'] ?? 'asset'), PATHINFO_FILENAME));
        $origBase = trim((string)$origBase, '-');
        if ($origBase === '') {
            $origBase = 'asset';
        }
        $origBase = substr($origBase, 0, 28);
        $safeName = $origBase . '-' . bin2hex(random_bytes(8)) . '.' . $meta['ext'];
        $dest = $meta['dir'] . '/' . $safeName;

        if (!@move_uploaded_file($tmpName, $dest)) {
            sendJson(['error' => 'Failed saving file to storage.'], 500);
        }
        @chmod($dest, 0644);

        sendJson([
            'success' => true,
            'message' => 'Uploaded securely: ' . $safeName,
            'media' => getMediaList()
        ]);
    }

    if ($route === '/api/admin/media/rename') {
        $oldName = basename((string)($_POST['file'] ?? ''));
        $type = (string)($_POST['type'] ?? '');
        $newBase = preg_replace('/[^a-zA-Z0-9_-]/', '-', trim((string)($_POST['new_name'] ?? '')));
        $newBase = trim((string)$newBase, '-');
        $dir = $type === 'images' ? UPLOAD_IMAGES : ($type === 'audio' ? UPLOAD_AUDIO : '');

        if ($dir === '' || $oldName === '' || !is_file($dir . '/' . $oldName)) {
            sendJson(['error' => 'Media file not found.'], 404);
        }
        if ($newBase === '' || strlen($newBase) > 64) {
            sendJson(['error' => 'Invalid filename. Use letters, numbers, hyphens, or underscores.'], 400);
        }
        $ext = strtolower(pathinfo($oldName, PATHINFO_EXTENSION));
        $newName = $newBase . '.' . $ext;
        if (file_exists($dir . '/' . $newName)) {
            sendJson(['error' => 'A file with that name already exists.'], 409);
        }
        if (!@rename($dir . '/' . $oldName, $dir . '/' . $newName)) {
            sendJson(['error' => 'Could not rename file.'], 500);
        }
        sendJson([
            'success' => true,
            'message' => 'Renamed to ' . $newName,
            'media' => getMediaList()
        ]);
    }

    if ($route === '/api/admin/media/delete') {
        $name = basename((string)($_POST['file'] ?? ''));
        $type = (string)($_POST['type'] ?? '');
        $dir = $type === 'images' ? UPLOAD_IMAGES : ($type === 'audio' ? UPLOAD_AUDIO : '');
        if ($dir === '' || $name === '' || !is_file($dir . '/' . $name)) {
            sendJson(['error' => 'Media asset not found.'], 404);
        }
        if (!@unlink($dir . '/' . $name)) {
            sendJson(['error' => 'Failed to delete asset.'], 500);
        }
        sendJson([
            'success' => true,
            'message' => 'Deleted: ' . $name,
            'media' => getMediaList()
        ]);
    }

    if ($route === '/api/admin/password') {
        $current = (string)($_POST['current_password'] ?? '');
        $newUser = trim((string)($_POST['new_username'] ?? ''));
        $newPass = (string)($_POST['new_password'] ?? '');
        $confirm = (string)($_POST['confirm_password'] ?? '');

        $auth = ensureAuthStore();
        if (!password_verify($current, $auth['password_hash'])) {
            sendJson(['error' => 'Current password is incorrect.'], 403);
        }
        if (!preg_match('/^[a-zA-Z0-9_]{3,32}$/', $newUser)) {
            sendJson(['error' => 'Username must be 3-32 alphanumeric or underscore characters.'], 400);
        }
        if ($newPass !== '') {
            if (strlen($newPass) < 6) {
                sendJson(['error' => 'New password must be at least 6 characters.'], 400);
            }
            if ($newPass !== $confirm) {
                sendJson(['error' => 'Password confirmation does not match.'], 400);
            }
            $hash = password_hash($newPass, PASSWORD_BCRYPT);
        } else {
            $hash = $auth['password_hash'];
        }

        $updated = ['username' => $newUser, 'password_hash' => $hash];
        if (!atomicWrite(AUTH_FILE, (string)json_encode($updated, JSON_PRETTY_PRINT))) {
            sendJson(['error' => 'Failed updating credentials store.'], 500);
        }
        sendJson(['success' => true, 'message' => 'Credentials updated successfully.', 'username' => $newUser]);
    }

    sendJson(['error' => 'Unknown API endpoint.'], 404);
}

initializeDirectories();
ensureDirectoryProtection();

$route = getRoute();
$gameApiRoutes = ['/api/game-data', '/api/data', '/game-data', '/data', '/data.php', '/get_data.php'];

if (in_array($route, $gameApiRoutes, true)) {
    handleGameDataApi();
}

configureSessionAndSecurityHeaders();

if ($route === '/captcha') {
    handleCaptcha();
}

if ($route === '/logout' || (isset($_GET['action']) && $_GET['action'] === 'logout')) {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
    header('Location: ' . getBasePath() . '/');
    exit;
}

if ($route === '/api/admin/json/download') {
    if (!isAuthenticated()) {
        http_response_code(401);
        exit('Unauthorized');
    }
    if (!file_exists(DATA_FILE)) {
        http_response_code(404);
        exit('Data file not found.');
    }
    if (ob_get_length()) {
        ob_clean();
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="game_data_' . date('Ymd_His') . '.json"');
    header('Content-Length: ' . filesize(DATA_FILE));
    readfile(DATA_FILE);
    exit;
}

if ($route === '/api/admin/backups/download') {
    if (!isAuthenticated()) {
        http_response_code(401);
        exit('Unauthorized');
    }
    $file = basename((string)($_GET['file'] ?? ''));
    $path = BACKUP_DIR . '/' . $file;
    if ($file === '' || !str_ends_with($file, '.json') || !is_file($path)) {
        http_response_code(404);
        exit('Backup file not found.');
    }
    if (ob_get_length()) {
        ob_clean();
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $file . '"');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    handleAdminPost($route);
}

if ($route === '/api/admin/state') {
    requireAdminAuth();
    sendJson([
        'success' => true,
        'json' => ensureInitialJson(),
        'backups' => getBackupsList(),
        'media' => getMediaList(),
        'diagnostics' => getDiagnostics()
    ]);
}

if ($route === '/api/admin/test-game-api') {
    requireAdminAuth();
    $mode = ($_GET['mode'] ?? '') === 'sandbox' ? 'sandbox' : 'live';
    if ($mode === 'sandbox') {
        sendJson([
            'success' => true,
            'status' => 200,
            'sample' => [['id' => 1, 'name' => 'Sandbox Item'], ['id' => 2, 'name' => 'Test Item']]
        ]);
    }
    $content = ensureInitialJson();
    $decoded = json_decode($content, true);
    sendJson([
        'success' => true,
        'status' => 200,
        'bytes' => strlen($content),
        'valid' => json_last_error() === JSON_ERROR_NONE,
        'preview_items' => is_array($decoded) ? count($decoded) : 0
    ]);
}

$isAuth = isAuthenticated();
$baseUrl = getBaseUrl();
$basePath = getBasePath();
$initialJson = $isAuth ? ensureInitialJson() : '{}';
$initialBackups = $isAuth ? getBackupsList() : [];
$initialMedia = $isAuth ? getMediaList() : [];
$diagnostics = $isAuth ? getDiagnostics() : [];
$authInfo = ensureAuthStore();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= htmlspecialchars(APP_NAME . ' Admin Center', ENT_QUOTES, 'UTF-8') ?></title>
    <script src="assets/tailwind.js"></script>
    <script src="assets/phosphor/index.js"></script>

    <link rel="stylesheet" href="assets/codemirror/lib/codemirror.css">
    <link rel="stylesheet" href="assets/codemirror/addon/fold/foldgutter.css">
    <link rel="stylesheet" href="assets/codemirror/theme/material-darker.css">
    <link rel="stylesheet" href="assets/phosphor/fill/style.css">
    <style>
        :root {
            --wp-dark: #1d2327;
            --wp-dark-2: #2c3338;
            --wp-blue: #2271b1;
            --wp-blue-hover: #135e96;
            --wp-bg: #f0f0f1;
            --wp-border: #dcdcde;
        }
        body {
            background-color: var(--wp-bg);
            color: #2c3338;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif;
        }
        .CodeMirror {
            height: 580px;
            font-family: "JetBrains Mono", "SFMono-Regular", Consolas, Menlo, monospace;
            font-size: 13px;
            line-height: 1.6;
        }
        @media (max-width: 768px) {
            .CodeMirror {
                height: 400px;
            }
        }
        .wp-sidebar-link.active {
            background-color: var(--wp-blue);
            color: #ffffff;
            border-left-color: #72aee6;
        }
        .wp-sidebar-link:not(.active):hover {
            background-color: var(--wp-dark-2);
            color: #72aee6;
        }
        .fade-in {
            animation: fadeIn 0.18s ease-out;
        }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(4px); }
            to { opacity: 1; transform: translateY(0); }
        }
    </style>
</head>
<body class="min-h-screen antialiased">

<?php if (!$isAuth): ?>
    <div class="min-h-screen flex items-center justify-center px-4 py-10">
        <div class="w-full max-w-md">

            <div id="login-alert" class="hidden mb-4 px-4 py-3 rounded border-l-4 border-[#d63638] bg-[#fcf0f1] text-[#8a1f11] text-sm font-medium shadow-sm"></div>

            <div class="bg-white border border-[#dcdcde] rounded shadow-sm p-6">
                <form id="loginForm" class="space-y-4">
                    <div>
                        <label for="username" class="block text-xs font-semibold uppercase tracking-wide text-[#50575e] mb-1.5">Username</label>
                        <div class="relative">
                            <i class="ph ph-user absolute left-3 top-1/2 -translate-y-1/2 text-[#646970]"></i>
                            <input type="text" id="username" name="username" required autocomplete="username" class="w-full pl-9 pr-3 py-2 text-sm border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]">
                        </div>
                    </div>

                    <div>
                        <label for="password" class="block text-xs font-semibold uppercase tracking-wide text-[#50575e] mb-1.5">Password</label>
                        <div class="relative">
                            <i class="ph ph-lock-key absolute left-3 top-1/2 -translate-y-1/2 text-[#646970]"></i>
                            <input type="password" id="password" name="password" required autocomplete="current-password" class="w-full pl-9 pr-3 py-2 text-sm border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]">
                        </div>
                    </div>

                    <div>
                        <label for="captcha" class="block text-xs font-semibold uppercase tracking-wide text-[#50575e] mb-1.5">Security Verification</label>
                        <div class="flex items-center gap-2 mb-2">
                            <img id="captchaImg" src="<?= htmlspecialchars($basePath . '/captcha?t=' . time(), ENT_QUOTES, 'UTF-8') ?>" alt="Captcha" class="h-[52px] w-[180px] rounded border border-[#dcdcde] bg-[#f4f7fa] select-none">
                            <button type="button" id="refreshCaptchaBtn" class="h-[52px] px-3 rounded border border-[#8c8f94] bg-[#f6f7f7] hover:bg-[#f0f0f1] text-[#2c3338] text-sm font-medium inline-flex items-center gap-1.5 transition" title="Refresh Captcha">
                                <i class="ph ph-arrows-clockwise text-base"></i>
                                <span>New</span>
                            </button>
                        </div>
                        <input type="text" id="captcha" name="captcha" required maxlength="6" autocomplete="off" placeholder="Enter 5-character code" class="w-full px-3 py-2 text-sm uppercase tracking-widest border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1] focus:ring-1 focus:ring-[#2271b1]">
                    </div>

                    <button type="submit" id="loginBtn" class="w-full py-2.5 px-4 bg-[#2271b1] hover:bg-[#135e96] text-white text-sm font-semibold rounded shadow-sm transition inline-flex items-center justify-center gap-2">
                        <i class="ph ph-sign-in text-base"></i>
                        <span>Sign In to Dashboard</span>
                    </button>
                </form>
            </div>
        </div>
    </div>
<?php else: ?>
    <header class="fixed top-0 left-0 right-0 h-11 bg-[#1d2327] text-[#c3c4c7] flex items-center justify-between px-4 z-50 shadow-sm">
        <div class="flex items-center gap-3">
            <button type="button" id="sidebarToggle" class="md:hidden text-white p-1 rounded hover:bg-[#2c3338]">
                <i class="ph ph-list text-xl"></i>
            </button>
            <a href="#editor" onclick="switchTab('editor'); return false;" class="flex items-center gap-2 text-white font-semibold text-sm tracking-tight">
                <i class="ph-fill ph-dice-five text-[#72aee6] text-lg"></i>
                <span><?= htmlspecialchars(APP_NAME . ' Admin', ENT_QUOTES, 'UTF-8') ?></span>
            </a>
        </div>
        <div class="flex items-center gap-3 text-xs">
            <span class="hidden sm:inline text-[#c3c4c7]">Signed in as <strong id="topbar-username" class="text-white"><?= htmlspecialchars($authInfo['username'], ENT_QUOTES, 'UTF-8') ?></strong></span>
            <a href="<?= htmlspecialchars($basePath . '/logout', ENT_QUOTES, 'UTF-8') ?>" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2c3338] hover:bg-[#d63638] text-white transition">
                <i class="ph ph-sign-out"></i>
                <span>Log Out</span>
            </a>
        </div>
    </header>

    <div class="flex pt-11 min-h-screen">
        <div id="sidebarBackdrop" class="fixed inset-0 bg-black/50 z-30 hidden md:hidden"></div>

        <aside id="sidebar" class="fixed md:static inset-y-0 left-0 top-11 w-56 bg-[#1d2327] text-[#f0f0f1] z-40 transform -translate-x-full md:translate-x-0 transition-transform duration-200 flex-shrink-0 flex flex-col justify-between">
            <nav class="pt-3 space-y-0.5">
                <button type="button" data-tab="editor" class="wp-sidebar-link active w-full flex items-center gap-3 px-4 py-3 text-left text-[13px] font-medium border-l-4 border-transparent transition">
                    <i class="ph ph-code text-base"></i>
                    <span>JSON Editor</span>
                </button>
                <button type="button" data-tab="media" class="wp-sidebar-link w-full flex items-center gap-3 px-4 py-3 text-left text-[13px] font-medium border-l-4 border-transparent transition">
                    <i class="ph ph-images text-base"></i>
                    <span>Media Library</span>
                    <span id="sidebar-media-count" class="ml-auto text-[11px] px-1.5 py-0.5 rounded bg-[#2c3338] text-[#c3c4c7]"><?= count($initialMedia) ?></span>
                </button>
                <button type="button" data-tab="backups" class="wp-sidebar-link w-full flex items-center gap-3 px-4 py-3 text-left text-[13px] font-medium border-l-4 border-transparent transition">
                    <i class="ph ph-clock-counter-clockwise text-base"></i>
                    <span>Backups & Restore</span>
                    <span id="sidebar-backup-count" class="ml-auto text-[11px] px-1.5 py-0.5 rounded bg-[#2c3338] text-[#c3c4c7]"><?= count($initialBackups) ?></span>
                </button>
                <button type="button" data-tab="info" class="wp-sidebar-link w-full flex items-center gap-3 px-4 py-3 text-left text-[13px] font-medium border-l-4 border-transparent transition">
                    <i class="ph ph-shield-check text-base"></i>
                    <span>Security & API</span>
                </button>
            </nav>

            <div class="p-4 border-t border-[#2c3338] text-[11px] text-[#8c8f94]">
                <div class="flex items-center gap-1.5 text-[#72aee6] font-medium mb-1">
                    <i class="ph-fill ph-lock-simple"></i>
                    <span>Front Controller Active</span>
                </div>
                <div>Max Upload: <?= htmlspecialchars($diagnostics['effective_max'], ENT_QUOTES, 'UTF-8') ?></div>
            </div>
        </aside>

        <main class="flex-1 min-w-0 p-4 sm:p-6 lg:p-7">
            <div class="max-w-7xl mx-auto">
                <div id="toastContainer" class="fixed top-14 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none"></div>

                <section id="view-editor" class="tab-view fade-in">
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div>
                            <h1 class="text-xl sm:text-2xl font-semibold text-[#1d2327]">Game Data JSON Editor</h1>
                            <p class="text-xs text-[#646970] mt-0.5">Atomic write with automatic pre-save backup & live validation (Ctrl+S to save)</p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" onclick="toggleEditorTheme()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition" title="Toggle Dark/Light Theme">
                                <i class="ph ph-moon"></i>
                                <span>Theme</span>
                            </button>
                            <button type="button" onclick="document.getElementById('importJsonInput').click()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-upload-simple"></i>
                                <span>Import .json</span>
                            </button>
                            <input type="file" id="importJsonInput" accept=".json,application/json" class="hidden">
                            <button type="button" onclick="copyCurrentJSON()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-copy"></i>
                                <span>Copy</span>
                            </button>
                            <button type="button" onclick="pasteAndReplace()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-clipboard-text"></i>
                                <span>Paste</span>
                            </button>
                            <button type="button" onclick="formatJSON()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-magic-wand"></i>
                                <span>Format</span>
                            </button>
                            <button type="button" onclick="minifyJSON()" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-arrows-in-line-vertical"></i>
                                <span>Minify</span>
                            </button>
                            <a href="<?= htmlspecialchars($basePath . '/api/admin/json/download', ENT_QUOTES, 'UTF-8') ?>" class="h-8 px-3 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-xs font-medium inline-flex items-center gap-1.5 transition">
                                <i class="ph ph-download-simple"></i>
                                <span>Export</span>
                            </a>
                            <button type="button" id="saveBtn" onclick="saveJSON()" class="h-8 px-4 rounded bg-[#2271b1] hover:bg-[#135e96] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition">
                                <i class="ph ph-floppy-disk"></i>
                                <span>Save Changes</span>
                            </button>
                        </div>
                    </div>

                    <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden">
                        <div class="px-4 py-2.5 bg-[#fafafa] border-b border-[#dcdcde] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div class="flex items-center gap-2">
                                <span class="font-semibold text-[#1d2327]">Target:</span>
                                <code class="px-1.5 py-0.5 bg-[#f0f0f1] rounded text-[#2271b1] font-mono">game_data.json</code>
                            </div>
                            <div id="json-live-status" class="inline-flex items-center gap-1.5 font-medium text-[#008a20]">
                                <i class="ph-fill ph-check-circle"></i>
                                <span>Valid JSON</span>
                            </div>
                        </div>
                        <div>
                            <textarea id="json-code"><?= htmlspecialchars($initialJson, ENT_QUOTES, 'UTF-8') ?></textarea>
                        </div>
                    </div>
                </section>

                <section id="view-media" class="tab-view hidden fade-in">
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div>
                            <h1 class="text-xl sm:text-2xl font-semibold text-[#1d2327]">Media Assets Library</h1>
                            <p class="text-xs text-[#646970] mt-0.5">Strict MIME, magic-byte & header verification with direct CDN-ready URLs</p>
                        </div>
                    </div>

                    <div class="bg-white border border-[#dcdcde] rounded shadow-sm mb-6 overflow-hidden">
                        <div class="px-4 py-3 bg-[#fafafa] border-b border-[#dcdcde] flex items-center justify-between">
                            <h2 class="text-sm font-semibold text-[#1d2327] flex items-center gap-2">
                                <i class="ph ph-cloud-arrow-up text-[#2271b1] text-base"></i>
                                <span>Upload Media Assets</span>
                            </h2>
                            <span class="text-xs text-[#646970]">Effective limit: <?= htmlspecialchars($diagnostics['effective_max'], ENT_QUOTES, 'UTF-8') ?></span>
                        </div>
                        <div class="p-5">
                            <div id="dropArea" class="border-2 border-dashed border-[#8c8f94] hover:border-[#2271b1] hover:bg-[#f0f6fc] rounded bg-[#fafafa] p-8 text-center cursor-pointer transition">
                                <i class="ph ph-file-arrow-up text-4xl text-[#2271b1] mb-2"></i>
                                <div class="text-sm font-semibold text-[#1d2327]">Click to select files or drag & drop here</div>
                                <p class="text-xs text-[#646970] mt-1">Supports multiple files: <code>jpg, png, webp, gif, mp3, wav, ogg, aac, m4a</code></p>
                                <input type="file" id="fileInput" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.mp3,.wav,.ogg,.aac,.m4a" class="hidden">
                            </div>

                            <div id="uploadProgressWrap" class="hidden mt-4 space-y-2">
                                <div class="flex items-center justify-between text-xs font-medium text-[#1d2327]">
                                    <span id="uploadProgressLabel">Uploading...</span>
                                    <span id="uploadProgressPct">0%</span>
                                </div>
                                <div class="w-full h-2 bg-[#f0f0f1] rounded-full overflow-hidden">
                                    <div id="uploadProgressBar" class="h-full bg-[#2271b1] transition-all duration-150" style="width: 0%"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden">
                        <div class="px-4 py-3 bg-[#fafafa] border-b border-[#dcdcde] flex flex-wrap items-center justify-between gap-3">
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="setMediaFilter('all')" id="filter-all" class="media-filter-btn px-3 py-1 rounded text-xs font-semibold bg-[#2271b1] text-white transition">All</button>
                                <button type="button" onclick="setMediaFilter('images')" id="filter-images" class="media-filter-btn px-3 py-1 rounded text-xs font-medium bg-white border border-[#dcdcde] text-[#2c3338] hover:bg-[#f0f0f1] transition">Images</button>
                                <button type="button" onclick="setMediaFilter('audio')" id="filter-audio" class="media-filter-btn px-3 py-1 rounded text-xs font-medium bg-white border border-[#dcdcde] text-[#2c3338] hover:bg-[#f0f0f1] transition">Audio</button>
                            </div>
                            <div class="relative w-full sm:w-64">
                                <i class="ph ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#646970] text-sm"></i>
                                <input type="text" id="mediaSearchInput" oninput="renderMediaGrid()" placeholder="Search assets..." class="w-full pl-8 pr-3 py-1.5 text-xs border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1]">
                            </div>
                        </div>
                        <div class="p-4">
                            <div id="mediaGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"></div>
                        </div>
                    </div>
                </section>

                <section id="view-backups" class="tab-view hidden fade-in">
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
                        <div>
                            <h1 class="text-xl sm:text-2xl font-semibold text-[#1d2327]">Backups & Point-in-Time Restore</h1>
                            <p class="text-xs text-[#646970] mt-0.5">Automatic snapshots are rotated cleanly (last <?= MAX_AUTO_BACKUPS ?> kept)</p>
                        </div>
                        <button type="button" onclick="createBackup()" class="h-8 px-4 rounded bg-[#2271b1] hover:bg-[#135e96] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition">
                            <i class="ph ph-plus-circle"></i>
                            <span>Create Manual Backup</span>
                        </button>
                    </div>

                    <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden">
                        <div class="overflow-x-auto">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr class="bg-[#fafafa] border-b border-[#dcdcde] text-[#50575e] uppercase tracking-wider">
                                        <th class="px-4 py-3 font-semibold">Filename</th>
                                        <th class="px-4 py-3 font-semibold">Type</th>
                                        <th class="px-4 py-3 font-semibold">Created</th>
                                        <th class="px-4 py-3 font-semibold">Size</th>
                                        <th class="px-4 py-3 font-semibold text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody id="backupsTableBody" class="divide-y divide-[#dcdcde]"></tbody>
                            </table>
                        </div>
                    </div>
                </section>

                <section id="view-info" class="tab-view hidden fade-in">
                    <div class="mb-5">
                        <h1 class="text-xl sm:text-2xl font-semibold text-[#1d2327]">Security, Game API & Diagnostics</h1>
                        <p class="text-xs text-[#646970] mt-0.5">Router status, game parser endpoint testing, and admin credentials</p>
                    </div>

                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden">
                            <div class="px-4 py-3 bg-[#fafafa] border-b border-[#dcdcde] flex items-center justify-between">
                                <h2 class="text-sm font-semibold text-[#1d2327] flex items-center gap-2">
                                    <i class="ph ph-plugs-connected text-[#2271b1]"></i>
                                    <span>Game Client API Integration</span>
                                </h2>
                                <button type="button" onclick="testGameApi()" class="h-7 px-2.5 rounded border border-[#2271b1] text-[#2271b1] hover:bg-[#2271b1] hover:text-white text-xs font-medium transition">
                                    Test Live API
                                </button>
                            </div>
                            <div class="p-4 space-y-3 text-xs">
                                <div>
                                    <span class="block font-semibold text-[#50575e] mb-1">Production Endpoint (GET)</span>
                                    <div class="flex items-center gap-2">
                                        <code class="flex-1 px-2.5 py-1.5 bg-[#f0f0f1] rounded font-mono break-all"><?= htmlspecialchars($diagnostics['api_endpoint'], ENT_QUOTES, 'UTF-8') ?></code>
                                        <button type="button" onclick="copyToClipboard('<?= htmlspecialchars($diagnostics['api_endpoint'], ENT_QUOTES, 'UTF-8') ?>')" class="px-2.5 py-1.5 border border-[#8c8f94] rounded bg-white hover:bg-[#f6f7f7]">Copy</button>
                                    </div>
                                </div>
                                <div>
                                    <span class="block font-semibold text-[#50575e] mb-1">Sandbox Endpoint (GET)</span>
                                    <div class="flex items-center gap-2">
                                        <code class="flex-1 px-2.5 py-1.5 bg-[#f0f0f1] rounded font-mono break-all"><?= htmlspecialchars($diagnostics['sandbox_endpoint'], ENT_QUOTES, 'UTF-8') ?></code>
                                        <button type="button" onclick="copyToClipboard('<?= htmlspecialchars($diagnostics['sandbox_endpoint'], ENT_QUOTES, 'UTF-8') ?>')" class="px-2.5 py-1.5 border border-[#8c8f94] rounded bg-white hover:bg-[#f6f7f7]">Copy</button>
                                    </div>
                                </div>
                                <div>
                                    <span class="block font-semibold text-[#50575e] mb-1">Required Header</span>
                                    <code class="block px-2.5 py-1.5 bg-[#f0f0f1] rounded font-mono">X-Game-Client: &lt;CLIENT_KEY&gt;</code>
                                </div>
                                <div class="pt-1 flex items-center gap-2">
                                    <span class="font-semibold text-[#50575e]">Client Key Status:</span>
                                    <?php if ($diagnostics['client_key_configured']): ?>
                                        <span class="px-2 py-0.5 rounded bg-[#edfaef] text-[#007017] font-semibold">Custom Key Configured</span>
                                    <?php else: ?>
                                        <span class="px-2 py-0.5 rounded bg-[#fcf0f1] text-[#d63638] font-semibold">Using Default Placeholder Key</span>
                                    <?php endif; ?>
                                </div>
                            </div>
                        </div>

                        <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden">
                            <div class="px-4 py-3 bg-[#fafafa] border-b border-[#dcdcde]">
                                <h2 class="text-sm font-semibold text-[#1d2327] flex items-center gap-2">
                                    <i class="ph ph-key text-[#2271b1]"></i>
                                    <span>Update Admin Credentials</span>
                                </h2>
                            </div>
                            <form id="passwordForm" class="p-4 space-y-3 text-xs">
                                <div>
                                    <label class="block font-semibold text-[#50575e] mb-1">Current Password</label>
                                    <input type="password" name="current_password" required class="w-full px-3 py-1.5 border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1]">
                                </div>
                                <div>
                                    <label class="block font-semibold text-[#50575e] mb-1">Username</label>
                                    <input type="text" name="new_username" required value="<?= htmlspecialchars($authInfo['username'], ENT_QUOTES, 'UTF-8') ?>" class="w-full px-3 py-1.5 border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1]">
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label class="block font-semibold text-[#50575e] mb-1">New Password (optional)</label>
                                        <input type="password" name="new_password" minlength="6" class="w-full px-3 py-1.5 border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1]">
                                    </div>
                                    <div>
                                        <label class="block font-semibold text-[#50575e] mb-1">Confirm New Password</label>
                                        <input type="password" name="confirm_password" minlength="6" class="w-full px-3 py-1.5 border border-[#8c8f94] rounded focus:outline-none focus:border-[#2271b1]">
                                    </div>
                                </div>
                                <button type="submit" class="h-8 px-4 rounded bg-[#2271b1] hover:bg-[#135e96] text-white font-semibold transition">Save Credentials</button>
                            </form>
                        </div>

                        <div class="bg-white border border-[#dcdcde] rounded shadow-sm overflow-hidden lg:col-span-2">
                            <div class="px-4 py-3 bg-[#fafafa] border-b border-[#dcdcde]">
                                <h2 class="text-sm font-semibold text-[#1d2327] flex items-center gap-2">
                                    <i class="ph ph-cpu text-[#2271b1]"></i>
                                    <span>Environment Diagnostics</span>
                                </h2>
                            </div>
                            <div class="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">PHP Runtime</div>
                                    <div class="font-semibold text-[#1d2327] mt-0.5"><?= htmlspecialchars($diagnostics['php_version'], ENT_QUOTES, 'UTF-8') ?></div>
                                </div>
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">GD Captcha Engine</div>
                                    <div class="font-semibold mt-0.5 <?= $diagnostics['gd_enabled'] ? 'text-[#008a20]' : 'text-[#d63638]' ?>"><?= $diagnostics['gd_enabled'] ? 'Active' : 'Missing php-gd' ?></div>
                                </div>
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">Fileinfo MIME Guard</div>
                                    <div class="font-semibold mt-0.5 <?= $diagnostics['fileinfo_enabled'] ? 'text-[#008a20]' : 'text-[#d63638]' ?>"><?= $diagnostics['fileinfo_enabled'] ? 'Active' : 'Missing fileinfo' ?></div>
                                </div>
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">Data File Permission</div>
                                    <div class="font-semibold mt-0.5 <?= $diagnostics['data_writable'] ? 'text-[#008a20]' : 'text-[#d63638]' ?>"><?= $diagnostics['data_writable'] ? 'Writable' : 'Read-Only' ?></div>
                                </div>
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">Upload Limits (PHP / Effective)</div>
                                    <div class="font-semibold text-[#1d2327] mt-0.5"><?= htmlspecialchars($diagnostics['php_upload_max'] . ' / ' . $diagnostics['effective_max'], ENT_QUOTES, 'UTF-8') ?></div>
                                </div>
                                <div class="p-3 rounded bg-[#fafafa] border border-[#dcdcde]">
                                    <div class="text-[#646970]">Free Disk Space</div>
                                    <div class="font-semibold text-[#1d2327] mt-0.5"><?= htmlspecialchars($diagnostics['disk_free'], ENT_QUOTES, 'UTF-8') ?></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </main>
    </div>

    <div id="imageModal" class="fixed inset-0 z-50 hidden bg-black/75 flex items-center justify-center p-4" onclick="closeImageModal()">
        <div class="bg-white rounded max-w-3xl w-full overflow-hidden shadow-xl" onclick="event.stopPropagation()">
            <div class="px-4 py-2.5 bg-[#1d2327] text-white flex items-center justify-between text-xs">
                <span id="modalTitle" class="font-semibold truncate"></span>
                <button type="button" onclick="closeImageModal()" class="text-[#c3c4c7] hover:text-white"><i class="ph ph-x text-base"></i></button>
            </div>
            <div class="p-4 bg-[#f0f0f1] flex items-center justify-center max-h-[75vh] overflow-auto">
                <img id="modalImg" src="" alt="Preview" class="max-w-full max-h-[70vh] rounded shadow-sm">
            </div>
        </div>
    </div>
<?php endif; ?>

<script src="assets/codemirror/lib/codemirror.js"></script>
<script src="assets/codemirror/mode/javascript/javascript.js"></script>
<script src="assets/codemirror/addon/edit/matchbrackets.js"></script>
<script src="assets/codemirror/addon/edit/closebrackets.js"></script>
<script src="assets/codemirror/addon/fold/foldcode.js"></script>
<script src="assets/codemirror/addon/fold/foldgutter.js"></script>
<script src="assets/codemirror/addon/fold/brace-fold.js"></script>

<script>
const BASE_PATH = <?= json_encode($basePath, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES) ?>;
const CSRF_TOKEN = <?= json_encode($_SESSION['csrf_token'] ?? '', JSON_HEX_TAG | JSON_UNESCAPED_SLASHES) ?>;

let mediaData = <?= json_encode($initialMedia, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>;
let backupsData = <?= json_encode($initialBackups, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>;
let currentMediaFilter = 'all';
let editorTheme = 'default';

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeAttrArg(str) {
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'");
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) {
        const alertBox = document.getElementById('login-alert');
        if (alertBox) {
            alertBox.textContent = message;
            alertBox.classList.remove('hidden');
        }
        return;
    }
    const colors = {
        success: 'border-[#008a20] bg-[#edfaef] text-[#005a15]',
        error: 'border-[#d63638] bg-[#fcf0f1] text-[#8a1f11]',
        info: 'border-[#2271b1] bg-white text-[#1d2327]'
    };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto px-4 py-3 rounded border border-[#dcdcde] border-l-4 shadow-md text-xs font-medium flex items-center justify-between gap-3 fade-in ${colors[type] || colors.info}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="opacity-60 hover:opacity-100"><i class="ph ph-x"></i></button>`;
    toast.querySelector('button').onclick = () => toast.remove();
    container.appendChild(toast);
    setTimeout(() => {
        if (toast.parentNode) toast.remove();
    }, 5000);
}

async function apiPost(endpoint, formData) {
    try {
        const res = await fetch(BASE_PATH + endpoint, {
            method: 'POST',
            headers: { 'X-CSRF-TOKEN': CSRF_TOKEN },
            body: formData
        });
        const text = await res.text();
        try {
            const parsed = JSON.parse(text);
            if (!res.ok && !parsed.error) {
                parsed.error = 'Request failed with HTTP ' + res.status;
            }
            return parsed;
        } catch (err) {
            return { error: 'Invalid server response (' + res.status + ')' };
        }
    } catch (e) {
        return { error: 'Network error: ' + e.message };
    }
}

const loginForm = document.getElementById('loginForm');
const refreshCaptchaBtn = document.getElementById('refreshCaptchaBtn');

function reloadCaptcha() {
    const img = document.getElementById('captchaImg');
    const input = document.getElementById('captcha');
    if (img) img.src = BASE_PATH + '/captcha?t=' + Date.now();
    if (input) input.value = '';
}

if (refreshCaptchaBtn) {
    refreshCaptchaBtn.addEventListener('click', reloadCaptcha);
}

if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('loginBtn');
        const alertBox = document.getElementById('login-alert');
        if (alertBox) alertBox.classList.add('hidden');
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner animate-spin"></i><span>Verifying...</span>';

        const fd = new FormData(loginForm);
        const res = await apiPost('/api/admin/login', fd);
        if (res.success) {
            location.reload();
        } else {
            showToast(res.error || 'Authentication failed.', 'error');
            reloadCaptcha();
            btn.disabled = false;
            btn.innerHTML = '<i class="ph ph-sign-in text-base"></i><span>Sign In to Dashboard</span>';
        }
    });
}

const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('sidebarBackdrop');
const sidebarToggle = document.getElementById('sidebarToggle');

function toggleSidebar(forceClose = false) {
    if (!sidebar || !backdrop) return;
    if (forceClose) {
        sidebar.classList.add('-translate-x-full');
        backdrop.classList.add('hidden');
        return;
    }
    sidebar.classList.toggle('-translate-x-full');
    backdrop.classList.toggle('hidden');
}

if (sidebarToggle) sidebarToggle.addEventListener('click', () => toggleSidebar());
if (backdrop) backdrop.addEventListener('click', () => toggleSidebar(true));

document.querySelectorAll('.wp-sidebar-link').forEach((btn) => {
    btn.addEventListener('click', () => {
        switchTab(btn.getAttribute('data-tab'));
    });
});

function switchTab(tabId) {
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
    document.querySelectorAll('.wp-sidebar-link').forEach((b) => b.classList.remove('active'));
    const target = document.getElementById('view-' + tabId);
    const nav = document.querySelector(`.wp-sidebar-link[data-tab="${tabId}"]`);
    if (target) target.classList.remove('hidden');
    if (nav) nav.classList.add('active');
    toggleSidebar(true);
    if (tabId === 'editor' && window.cmInstance) {
        setTimeout(() => window.cmInstance.refresh(), 20);
    }
}

const codeArea = document.getElementById('json-code');
if (codeArea) {
    if (typeof CodeMirror !== 'undefined') {
        window.cmInstance = CodeMirror.fromTextArea(codeArea, {
            lineNumbers: true,
            mode: { name: 'javascript', json: true },
            tabSize: 2,
            lineWrapping: true,
            matchBrackets: true,
            autoCloseBrackets: true,
            foldGutter: true,
            gutters: ['CodeMirror-linenumbers', 'CodeMirror-foldgutter'],
            extraKeys: {
                'Ctrl-S': () => saveJSON(),
                'Cmd-S': () => saveJSON()
            }
        });
        window.cmInstance.on('change', updateJsonStatus);
    } else {
        codeArea.className = 'w-full h-[580px] p-3 font-mono text-xs border-0 focus:outline-none';
        codeArea.addEventListener('input', updateJsonStatus);
    }
    updateJsonStatus();
}

function getEditorContent() {
    if (window.cmInstance) return window.cmInstance.getValue();
    return document.getElementById('json-code').value;
}

function setEditorContent(val) {
    if (window.cmInstance) {
        window.cmInstance.setValue(val);
    } else {
        document.getElementById('json-code').value = val;
    }
    updateJsonStatus();
}

function updateJsonStatus() {
    const badge = document.getElementById('json-live-status');
    if (!badge) return;
    const raw = getEditorContent();
    const kb = (new Blob([raw]).size / 1024).toFixed(2);
    try {
        JSON.parse(raw);
        badge.className = 'inline-flex items-center gap-1.5 font-medium text-[#008a20]';
        badge.innerHTML = `<i class="ph-fill ph-check-circle"></i><span>Valid JSON (${kb} KB)</span>`;
    } catch (e) {
        badge.className = 'inline-flex items-center gap-1.5 font-medium text-[#d63638]';
        badge.innerHTML = `<i class="ph-fill ph-warning-circle"></i><span>${escapeHtml(e.message)}</span>`;
    }
}

function toggleEditorTheme() {
    if (!window.cmInstance) return;
    editorTheme = editorTheme === 'default' ? 'material-darker' : 'default';
    window.cmInstance.setOption('theme', editorTheme);
}

function copyToClipboard(str) {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(str).then(() => showToast('Copied to clipboard.', 'info'));
    } else {
        const tmp = document.createElement('textarea');
        tmp.value = str;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        document.body.removeChild(tmp);
        showToast('Copied to clipboard.', 'info');
    }
}

function copyCurrentJSON() {
    copyToClipboard(getEditorContent());
}

async function pasteAndReplace() {
    let text = '';
    if (navigator.clipboard && window.isSecureContext) {
        try {
            text = await navigator.clipboard.readText();
        } catch (err) {
            text = prompt('Paste your JSON payload here:') || '';
        }
    } else {
        text = prompt('Paste your JSON payload here:') || '';
    }
    if (!text.trim()) return;
    try {
        const parsed = JSON.parse(text);
        setEditorContent(JSON.stringify(parsed, null, 2));
        showToast('Pasted and formatted valid JSON.', 'success');
    } catch (e) {
        showToast('Invalid JSON pasted: ' + e.message, 'error');
    }
}

function formatJSON() {
    try {
        const parsed = JSON.parse(getEditorContent());
        setEditorContent(JSON.stringify(parsed, null, 2));
        showToast('JSON formatted.', 'info');
    } catch (e) {
        showToast('Format failed: ' + e.message, 'error');
    }
}

function minifyJSON() {
    try {
        const parsed = JSON.parse(getEditorContent());
        setEditorContent(JSON.stringify(parsed));
        showToast('JSON minified.', 'info');
    } catch (e) {
        showToast('Minify failed: ' + e.message, 'error');
    }
}

const importJsonInput = document.getElementById('importJsonInput');
if (importJsonInput) {
    importJsonInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result));
                setEditorContent(JSON.stringify(parsed, null, 2));
                showToast('Imported "' + file.name + '" into editor. Click Save Changes to apply.', 'info');
            } catch (err) {
                showToast('Invalid JSON file: ' + err.message, 'error');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });
}

async function saveJSON() {
    const btn = document.getElementById('saveBtn');
    const content = getEditorContent();
    try {
        JSON.parse(content);
    } catch (e) {
        showToast('Cannot save invalid JSON: ' + e.message, 'error');
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner animate-spin"></i><span>Saving...</span>';

    const fd = new FormData();
    fd.append('content', content);
    const res = await apiPost('/api/admin/json/save', fd);
    if (res.success) {
        if (res.formatted) setEditorContent(res.formatted);
        if (Array.isArray(res.backups)) {
            backupsData = res.backups;
            renderBackupsTable();
        }
        showToast(res.message, 'success');
    } else {
        showToast(res.error || 'Failed to save.', 'error');
    }

    btn.disabled = false;
    btn.innerHTML = '<i class="ph ph-floppy-disk"></i><span>Save Changes</span>';
}

function setMediaFilter(type) {
    currentMediaFilter = type;
    document.querySelectorAll('.media-filter-btn').forEach((b) => {
        b.className = 'media-filter-btn px-3 py-1 rounded text-xs font-medium bg-white border border-[#dcdcde] text-[#2c3338] hover:bg-[#f0f0f1] transition';
    });
    const active = document.getElementById('filter-' + type);
    if (active) {
        active.className = 'media-filter-btn px-3 py-1 rounded text-xs font-semibold bg-[#2271b1] text-white transition';
    }
    renderMediaGrid();
}

function renderMediaGrid() {
    const grid = document.getElementById('mediaGrid');
    const counter = document.getElementById('sidebar-media-count');
    if (counter) counter.textContent = String(mediaData.length);
    if (!grid) return;

    const query = (document.getElementById('mediaSearchInput')?.value || '').trim().toLowerCase();
    const filtered = mediaData.filter((item) => {
        if (currentMediaFilter !== 'all' && item.type !== currentMediaFilter) return false;
        if (query && !item.name.toLowerCase().includes(query)) return false;
        return true;
    });

    if (filtered.length === 0) {
        grid.innerHTML = '<div class="col-span-full py-12 text-center text-xs text-[#646970]">No media assets found matching your filter.</div>';
        return;
    }

    grid.innerHTML = filtered.map((item) => {
        const safeUrl = escapeHtml(item.url);
        const safeName = escapeHtml(item.name);
        const jsUrl = escapeHtml(escapeAttrArg(item.url));
        const jsName = escapeHtml(escapeAttrArg(item.name));
        const jsType = escapeHtml(escapeAttrArg(item.type));

        const preview = item.type === 'images'
            ? `<img src="${safeUrl}" loading="lazy" alt="${safeName}" class="w-full h-full object-cover cursor-pointer hover:scale-105 transition duration-200" onclick="openImageModal('${jsUrl}', '${jsName}')">`
            : `<div class="flex flex-col items-center justify-center text-[#2271b1] gap-1"><i class="ph-fill ph-music-notes text-4xl"></i><span class="text-[10px] uppercase font-semibold tracking-wider text-[#646970]">${escapeHtml(item.ext)}</span></div>`;

        const audioPlayer = item.type === 'audio'
            ? `<audio controls preload="none" class="w-full h-8 mt-1"><source src="${safeUrl}"></audio>`
            : '';

        const metaLine = item.dimensions
            ? `${escapeHtml(item.size)} &bull; ${escapeHtml(item.dimensions)}`
            : `${escapeHtml(item.size)} &bull; ${escapeHtml(item.time)}`;

        return `
        <div class="border border-[#dcdcde] bg-white rounded overflow-hidden shadow-sm flex flex-col">
            <div class="h-36 bg-[#f0f0f1] flex items-center justify-center overflow-hidden relative">
                ${preview}
                <span class="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-semibold uppercase">${escapeHtml(item.ext)}</span>
            </div>
            <div class="p-3 flex flex-col gap-1.5 flex-1">
                <div class="text-xs font-semibold text-[#1d2327] truncate" title="${safeName}">${safeName}</div>
                <div class="text-[11px] text-[#646970]">${metaLine}</div>
                ${audioPlayer}
                <div class="mt-auto pt-2 flex items-center gap-1.5">
                    <button type="button" onclick="copyToClipboard('${jsUrl}')" class="flex-1 h-7 px-2 rounded border border-[#8c8f94] bg-[#f6f7f7] hover:bg-[#f0f0f1] text-[11px] font-medium inline-flex items-center justify-center gap-1">
                        <i class="ph ph-link"></i><span>Copy URL</span>
                    </button>
                    <button type="button" onclick="renameMedia('${jsName}', '${jsType}')" class="h-7 px-2 rounded border border-[#8c8f94] bg-white hover:bg-[#f0f0f1] text-[#2c3338] text-[11px]" title="Rename">
                        <i class="ph ph-pencil-simple"></i>
                    </button>
                    <button type="button" onclick="deleteMedia('${jsName}', '${jsType}')" class="h-7 px-2 rounded border border-[#e0a3a4] bg-white hover:bg-[#d63638] text-[#d63638] hover:text-white text-[11px] transition" title="Delete">
                        <i class="ph ph-trash"></i>
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');
}

function openImageModal(url, title) {
    const modal = document.getElementById('imageModal');
    const img = document.getElementById('modalImg');
    const lbl = document.getElementById('modalTitle');
    if (modal && img && lbl) {
        img.src = url;
        lbl.textContent = title;
        modal.classList.remove('hidden');
    }
}

function closeImageModal() {
    const modal = document.getElementById('imageModal');
    const img = document.getElementById('modalImg');
    if (modal) modal.classList.add('hidden');
    if (img) img.src = '';
}

const dropArea = document.getElementById('dropArea');
const fileInput = document.getElementById('fileInput');

if (dropArea && fileInput) {
    dropArea.addEventListener('click', () => fileInput.click());
    dropArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropArea.classList.add('border-[#2271b1]', 'bg-[#f0f6fc]');
    });
    dropArea.addEventListener('dragleave', () => {
        dropArea.classList.remove('border-[#2271b1]', 'bg-[#f0f6fc]');
    });
    dropArea.addEventListener('drop', (e) => {
        e.preventDefault();
        dropArea.classList.remove('border-[#2271b1]', 'bg-[#f0f6fc]');
        if (e.dataTransfer.files.length) handleFileBatch(Array.from(e.dataTransfer.files));
    });
    fileInput.addEventListener('change', () => {
        if (fileInput.files.length) {
            handleFileBatch(Array.from(fileInput.files));
            fileInput.value = '';
        }
    });
}

async function handleFileBatch(files) {
    const wrap = document.getElementById('uploadProgressWrap');
    const bar = document.getElementById('uploadProgressBar');
    const pct = document.getElementById('uploadProgressPct');
    const lbl = document.getElementById('uploadProgressLabel');
    wrap.classList.remove('hidden');

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        lbl.textContent = `Uploading (${i + 1}/${files.length}): ${file.name}`;
        bar.style.width = '0%';
        pct.textContent = '0%';

        const res = await uploadSingleWithProgress(file, (percent) => {
            bar.style.width = percent + '%';
            pct.textContent = percent + '%';
        });

        if (res.success) {
            if (Array.isArray(res.media)) {
                mediaData = res.media;
                renderMediaGrid();
            }
            showToast(res.message, 'success');
        } else {
            showToast(`${file.name}: ${res.error || 'Upload failed'}`, 'error');
        }
    }

    setTimeout(() => wrap.classList.add('hidden'), 600);
}

function uploadSingleWithProgress(file, onProgress) {
    return new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', BASE_PATH + '/api/admin/media/upload', true);
        xhr.setRequestHeader('X-CSRF-TOKEN', CSRF_TOKEN);
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                onProgress(Math.round((e.loaded / e.total) * 100));
            }
        };
        xhr.onload = () => {
            try {
                resolve(JSON.parse(xhr.responseText));
            } catch (e) {
                resolve({ error: 'Unexpected server response (' + xhr.status + ')' });
            }
        };
        xhr.onerror = () => resolve({ error: 'Network error during upload.' });
        const fd = new FormData();
        fd.append('file', file);
        xhr.send(fd);
    });
}

async function renameMedia(oldName, type) {
    const base = oldName.replace(/\.[^/.]+$/, '');
    const newBase = prompt('Enter new filename (without extension):', base);
    if (!newBase || newBase.trim() === '' || newBase.trim() === base) return;

    const fd = new FormData();
    fd.append('file', oldName);
    fd.append('type', type);
    fd.append('new_name', newBase.trim());

    const res = await apiPost('/api/admin/media/rename', fd);
    if (res.success) {
        if (Array.isArray(res.media)) {
            mediaData = res.media;
            renderMediaGrid();
        }
        showToast(res.message, 'success');
    } else {
        showToast(res.error || 'Rename failed.', 'error');
    }
}

async function deleteMedia(name, type) {
    if (!confirm(`Permanently delete "${name}"?`)) return;
    const fd = new FormData();
    fd.append('file', name);
    fd.append('type', type);
    const res = await apiPost('/api/admin/media/delete', fd);
    if (res.success) {
        if (Array.isArray(res.media)) {
            mediaData = res.media;
            renderMediaGrid();
        }
        showToast(res.message, 'info');
    } else {
        showToast(res.error || 'Delete failed.', 'error');
    }
}

function renderBackupsTable() {
    const tbody = document.getElementById('backupsTableBody');
    const counter = document.getElementById('sidebar-backup-count');
    if (counter) counter.textContent = String(backupsData.length);
    if (!tbody) return;

    if (backupsData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="px-4 py-8 text-center text-[#646970]">No backups available yet.</td></tr>';
        return;
    }

    tbody.innerHTML = backupsData.map((b) => {
        const badge = b.type === 'manual'
            ? '<span class="px-2 py-0.5 rounded bg-[#f0f6fc] text-[#2271b1] font-semibold">Manual</span>'
            : '<span class="px-2 py-0.5 rounded bg-[#f0f0f1] text-[#50575e] font-medium">Auto</span>';
        const jsName = escapeHtml(escapeAttrArg(b.name));

        return `
        <tr class="hover:bg-[#fafafa]">
            <td class="px-4 py-3 font-mono text-[#1d2327]">${escapeHtml(b.name)}</td>
            <td class="px-4 py-3">${badge}</td>
            <td class="px-4 py-3 text-[#646970]">${escapeHtml(b.time)}</td>
            <td class="px-4 py-3 text-[#646970]">${escapeHtml(b.size)}</td>
            <td class="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                <button type="button" onclick="loadBackupToEditor('${jsName}')" class="h-7 px-2.5 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-[#2c3338] inline-flex items-center gap-1">
                    <i class="ph ph-code"></i><span>Load</span>
                </button>
                <button type="button" onclick="restoreBackup('${jsName}')" class="h-7 px-2.5 rounded bg-[#008a20] hover:bg-[#007017] text-white inline-flex items-center gap-1">
                    <i class="ph ph-arrow-counter-clockwise"></i><span>Restore</span>
                </button>
                <a href="${escapeHtml(BASE_PATH)}/api/admin/backups/download?file=${encodeURIComponent(b.name)}" class="h-7 px-2.5 rounded border border-[#8c8f94] bg-white hover:bg-[#f6f7f7] text-[#2c3338] inline-flex items-center gap-1">
                    <i class="ph ph-download-simple"></i><span>Download</span>
                </a>
                <button type="button" onclick="deleteBackup('${jsName}')" class="h-7 px-2.5 rounded border border-[#e0a3a4] bg-white hover:bg-[#d63638] text-[#d63638] hover:text-white inline-flex items-center gap-1 transition">
                    <i class="ph ph-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join('');
}

async function createBackup() {
    const res = await apiPost('/api/admin/backups/create', new FormData());
    if (res.success) {
        if (Array.isArray(res.backups)) {
            backupsData = res.backups;
            renderBackupsTable();
        }
        showToast(res.message, 'success');
    } else {
        showToast(res.error || 'Backup creation failed.', 'error');
    }
}

async function loadBackupToEditor(filename) {
    if (!confirm(`Load "${filename}" into the JSON Editor? Unsaved edits will be replaced.`)) return;
    const fd = new FormData();
    fd.append('file', filename);
    const res = await apiPost('/api/admin/backups/load', fd);
    if (res.success) {
        try {
            const parsed = JSON.parse(res.content);
            setEditorContent(JSON.stringify(parsed, null, 2));
        } catch (e) {
            setEditorContent(res.content);
        }
        switchTab('editor');
        showToast(`Loaded "${filename}" into editor. Click Save Changes to apply.`, 'info');
    } else {
        showToast(res.error || 'Failed to load backup.', 'error');
    }
}

async function restoreBackup(filename) {
    if (!confirm(`Restore "${filename}" and overwrite current game_data.json?`)) return;
    const fd = new FormData();
    fd.append('file', filename);
    const res = await apiPost('/api/admin/backups/restore', fd);
    if (res.success) {
        if (res.content) setEditorContent(res.content);
        if (Array.isArray(res.backups)) {
            backupsData = res.backups;
            renderBackupsTable();
        }
        showToast(res.message, 'success');
    } else {
        showToast(res.error || 'Restore failed.', 'error');
    }
}

async function deleteBackup(filename) {
    if (!confirm(`Delete backup "${filename}" permanently?`)) return;
    const fd = new FormData();
    fd.append('file', filename);
    const res = await apiPost('/api/admin/backups/delete', fd);
    if (res.success) {
        if (Array.isArray(res.backups)) {
            backupsData = res.backups;
            renderBackupsTable();
        }
        showToast(res.message, 'info');
    } else {
        showToast(res.error || 'Delete failed.', 'error');
    }
}

async function testGameApi() {
    try {
        const res = await fetch(BASE_PATH + '/api/admin/test-game-api', {
            headers: { 'X-CSRF-TOKEN': CSRF_TOKEN }
        });
        const data = await res.json();
        if (data.success) {
            showToast(`API Healthy (HTTP 200) - ${data.bytes} bytes, Valid JSON: ${data.valid}, Root Items: ${data.preview_items}`, 'success');
        } else {
            showToast(data.error || 'API check failed.', 'error');
        }
    } catch (e) {
        showToast('API test error: ' + e.message, 'error');
    }
}

const passwordForm = document.getElementById('passwordForm');
if (passwordForm) {
    passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(passwordForm);
        const res = await apiPost('/api/admin/password', fd);
        if (res.success) {
            showToast(res.message, 'success');
            if (res.username) {
                const topUser = document.getElementById('topbar-username');
                if (topUser) topUser.textContent = res.username;
            }
            passwordForm.querySelectorAll('input[type="password"]').forEach((i) => i.value = '');
        } else {
            showToast(res.error || 'Failed to update credentials.', 'error');
        }
    });
}

if (document.getElementById('mediaGrid')) {
    renderMediaGrid();
}
if (document.getElementById('backupsTableBody')) {
    renderBackupsTable();
}
</script>
</body>
</html>