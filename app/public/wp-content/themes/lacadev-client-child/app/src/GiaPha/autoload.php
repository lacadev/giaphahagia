<?php
/**
 * PSR-4 autoloader cho module App\GiaPha\ trong child theme.
 *
 * Composer của parent chỉ map App\ → parent/app/src nên child tự đăng ký
 * autoloader riêng cho namespace App\GiaPha\.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

spl_autoload_register(static function (string $class): void {
    $prefix = 'App\\GiaPha\\';
    if (strpos($class, $prefix) !== 0) {
        return;
    }

    $relative = substr($class, strlen($prefix));
    $file     = CHILD_APP_DIR . 'src' . DIRECTORY_SEPARATOR . 'GiaPha' . DIRECTORY_SEPARATOR
        . str_replace('\\', DIRECTORY_SEPARATOR, $relative) . '.php';

    if (is_readable($file)) {
        require_once $file;
    }
});
