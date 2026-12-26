<?php
/**
 * Rewrite route /gia-pha/* và kiểm soát template shell cho SPA.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Frontend;

use App\GiaPha\Auth\PublicAccess;

if (!defined('ABSPATH')) {
    exit;
}

final class AppRoute
{
    public const QUERY_VAR       = 'giapha_app';
    public const REWRITE_VERSION = '1';

    public static function registerRewrite(): void
    {
        add_rewrite_rule(
            '^gia-pha(?:/.*)?$',
            'index.php?' . self::QUERY_VAR . '=1',
            'top'
        );
    }

    /**
     * Flush rewrite rules 1 lần ở wp_loaded (sau khi mọi CPT/taxonomy ở init đã đăng ký xong).
     */
    public static function maybeFlush(): void
    {
        if (get_option('giapha_rewrite_version') !== self::REWRITE_VERSION) {
            flush_rewrite_rules(false);
            update_option('giapha_rewrite_version', self::REWRITE_VERSION, false);
        }
    }

    /**
     * @param string[] $vars
     * @return string[]
     */
    public static function registerQueryVars(array $vars): array
    {
        $vars[] = self::QUERY_VAR;
        return $vars;
    }

    public static function isAppRequest(): bool
    {
        return (bool) get_query_var(self::QUERY_VAR);
    }

    /**
     * Tắt thanh quản trị WordPress trên mọi route /gia-pha/* (ưu tiên PHP_INT_MAX
     * để thắng filter `__return_true` của parent và có hiệu lực trước `_wp_admin_bar_init`).
     *
     * @param mixed $show
     */
    public static function filterShowAdminBar($show): bool
    {
        return self::isAppRequest() ? false : (bool) $show;
    }

    public static function handleTemplateRedirect(): void
    {
        if (!self::isAppRequest()) {
            return;
        }

        $requestPath = (string) wp_parse_url(
            isset($_SERVER['REQUEST_URI']) ? (string) wp_unslash($_SERVER['REQUEST_URI']) : '',
            PHP_URL_PATH
        );
        if (preg_match('#^/gia-pha/sw\.js$#', $requestPath)) {
            self::serveServiceWorker();
            exit;
        }

        if (!is_user_logged_in() && !PublicAccess::isEnabled()) {
            $requestUri = isset($_SERVER['REQUEST_URI'])
                ? (string) wp_unslash($_SERVER['REQUEST_URI'])
                : '/gia-pha/';
            if ($requestUri === '' || $requestUri[0] !== '/') {
                $requestUri = '/' . ltrim($requestUri, '/');
            }
            $parts  = wp_parse_url(home_url());
            $host   = $parts['host'] ?? '';
            $origin = ($parts['scheme'] ?? 'http') . '://' . $host
                . (isset($parts['port']) ? ':' . $parts['port'] : '');
            $currentUrl = $host !== '' ? $origin . $requestUri : home_url($requestUri);
            wp_safe_redirect(wp_login_url($currentUrl));
            exit;
        }

        status_header(200);
        nocache_headers();
        if (!headers_sent()) {
            header('X-Robots-Tag: noindex, nofollow');
        }

        // Giữ lại để phòng hờ; việc tắt chính đã được xử lý qua filter `show_admin_bar` ở độ ưu tiên PHP_INT_MAX.
        show_admin_bar(false);
        AppAssets::stripThemeHooks();
    }

    public static function filterTemplateInclude(string $template): string
    {
        if (!self::isAppRequest()) {
            return $template;
        }

        $shell = CHILD_THEME_DIR . 'giapha' . DIRECTORY_SEPARATOR . 'app-shell.php';
        return is_readable($shell) ? $shell : $template;
    }

    private static function serveServiceWorker(): void
    {
        $swFile = CHILD_DIST_DIR . 'sw.js';
        if (!is_readable($swFile)) {
            $swFile = CHILD_RESOURCES_DIR . 'scripts' . DIRECTORY_SEPARATOR . 'sw.js';
        }
        if (!is_readable($swFile)) {
            status_header(404);
            exit;
        }

        status_header(200);
        header('Content-Type: application/javascript; charset=utf-8');
        header('Cache-Control: no-cache, no-store, must-revalidate');
        header('Service-Worker-Allowed: /gia-pha/');
        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
        echo (string) file_get_contents($swFile);
    }
}
