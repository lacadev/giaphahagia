<?php
/**
 * Điểm khởi động duy nhất cho module Gia phả.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha;

use App\GiaPha\Admin\DemoAdminPage;
use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Database\Schema;
use App\GiaPha\Demo\DemoCommand;
use App\GiaPha\Frontend\AppAssets;
use App\GiaPha\Frontend\AppRoute;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Rest\MediaController;
use App\GiaPha\Rest\RestRoutes;
use App\GiaPha\Services\ApprovalService;

if (!defined('ABSPATH')) {
    exit;
}

final class Bootstrap
{
    private static bool $booted = false;

    public static function boot(): void
    {
        if (self::$booted) {
            return;
        }
        self::$booted = true;

        add_action('init', [Schema::class, 'maybeUpgrade']);
        add_action('init', [Capabilities::class, 'maybeInstall']);
        add_action('init', [AppRoute::class, 'registerRewrite']);
        add_action('init', [PublicShortcodes::class, 'register']);
        add_action('wp_loaded', [AppRoute::class, 'maybeFlush']);

        add_action('rest_api_init', [RestRoutes::class, 'register']);
        add_filter('rest_pre_serve_request', [MediaController::class, 'serveBinary'], 10, 3);
        add_filter('laca_rest_public_routes', [self::class, 'allowPublicReadRoutes']);
        add_filter('laca_rest_public_route_prefixes', [self::class, 'allowPublicReadRoutePrefixes']);

        add_action('user_register', [AccountStatus::class, 'onUserRegister']);

        add_filter('query_vars', [AppRoute::class, 'registerQueryVars']);
        add_filter('show_admin_bar', [AppRoute::class, 'filterShowAdminBar'], PHP_INT_MAX);
        add_action('template_redirect', [ApprovalService::class, 'handleApprovalRequest'], 5);
        add_action('template_redirect', [AppRoute::class, 'handleTemplateRedirect']);
        add_filter('template_include', [AppRoute::class, 'filterTemplateInclude'], 99);
        add_action('wp_enqueue_scripts', [AppAssets::class, 'enqueue'], 100);
        DemoAdminPage::register();

        if (defined('WP_CLI') && WP_CLI && class_exists('WP_CLI')) {
            \WP_CLI::add_command('giapha demo', DemoCommand::class);
        }
    }

    /**
     * Cho phép /giapha/v1/media và các route GET chỉ đọc của gia phả (khi công khai bật)
     * vượt qua tường chặn REST của parent; mọi route ghi vẫn bị chặn ở cả lớp này lẫn permission_callback.
     *
     * @param string[] $routes
     * @return string[]
     */
    public static function allowPublicReadRoutes(array $routes): array
    {
        $routes[] = '/giapha/v1/media';

        if (PublicAccess::isEnabled() && self::isReadOnlyHttpMethod()) {
            $routes[] = '/giapha/v1/bootstrap';
            $routes[] = '/giapha/v1/snapshot';
            $routes[] = '/giapha/v1/events';
            $routes[] = '/giapha/v1/gallery';
        }

        return $routes;
    }

    /**
     * Cho phép GET /giapha/v1/persons/{uuid} vượt qua tường chặn REST khi công khai bật.
     *
     * @param string[] $prefixes
     * @return string[]
     */
    public static function allowPublicReadRoutePrefixes(array $prefixes): array
    {
        if (PublicAccess::isEnabled() && self::isReadOnlyHttpMethod()) {
            $prefixes[] = '/giapha/v1/persons/';
        }

        return $prefixes;
    }

    private static function isReadOnlyHttpMethod(): bool
    {
        $method = isset($_SERVER['REQUEST_METHOD'])
            ? strtoupper((string) $_SERVER['REQUEST_METHOD'])
            : 'GET';
        return $method === 'GET' || $method === 'HEAD';
    }
}
