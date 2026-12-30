<?php
/**
 * Điểm khởi động duy nhất cho module Gia phả.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha;

use App\GiaPha\Admin\DemoAdminPage;
use App\GiaPha\Admin\GiaPhaAdminMenu;
use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Database\Schema;
use App\GiaPha\Demo\DemoCommand;
use App\GiaPha\Frontend\AppAssets;
use App\GiaPha\Frontend\AppRoute;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Rest\BackupController;
use App\GiaPha\Rest\MediaController;
use App\GiaPha\Rest\RemindersController;
use App\GiaPha\Rest\RestRoutes;
use App\GiaPha\Security\MapHeaders;
use App\GiaPha\Services\ApprovalService;
use App\GiaPha\Services\CronScheduler;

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
        MapHeaders::register();
        CronScheduler::register();
        add_action('wp_loaded', [AppRoute::class, 'maybeFlush']);

        add_action('rest_api_init', [RestRoutes::class, 'register']);
        add_filter('rest_pre_serve_request', [MediaController::class, 'serveBinary'], 10, 3);
        add_filter('rest_pre_serve_request', [RemindersController::class, 'serveRawIcs'], 10, 3);
        add_filter('rest_pre_serve_request', [BackupController::class, 'serveBinary'], 10, 3);
        add_filter('laca_rest_public_routes', [self::class, 'allowPublicReadRoutes']);
        add_filter('laca_rest_public_route_prefixes', [self::class, 'allowPublicReadRoutePrefixes']);

        add_action('user_register', [AccountStatus::class, 'onUserRegister']);

        add_filter('query_vars', [AppRoute::class, 'registerQueryVars']);
        add_filter('show_admin_bar', [AppRoute::class, 'filterShowAdminBar'], PHP_INT_MAX);
        add_action('template_redirect', [ApprovalService::class, 'handleApprovalRequest'], 5);
        add_action('template_redirect', [AppRoute::class, 'handleTemplateRedirect'], 1);
        add_filter('template_include', [AppRoute::class, 'filterTemplateInclude'], 99);
        add_action('wp_enqueue_scripts', [AppAssets::class, 'enqueue'], 100);
        GiaPhaAdminMenu::register();
        if (get_option('giapha_demo_manifest')) {
            DemoAdminPage::register();
        }

        if (defined('WP_CLI') && WP_CLI && class_exists('WP_CLI')) {
            \WP_CLI::add_command('giapha demo', DemoCommand::class);
            \WP_CLI::add_command('giapha reindex', static function (): void {
                $count = \App\GiaPha\Models\PersonRepository::reindexAllSearchText();
                \WP_CLI::success(sprintf('Đã cập nhật chỉ mục tìm kiếm cho %d thành viên.', $count));
            });
            \WP_CLI::add_command('giapha import-json', static function (array $args): void {
                $file = $args[0] ?? '';
                if (!is_string($file) || trim($file) === '') {
                    \WP_CLI::error('Vui lòng truyền đường dẫn tệp JSON: wp giapha import-json <file>');
                }
                $res = \App\GiaPha\Services\JsonImporter::importFile($file);
                if (is_wp_error($res)) {
                    \WP_CLI::error($res->get_error_message());
                }
                \WP_CLI::success(sprintf(
                    'Đã nhập JSON: +%d thành viên (bỏ qua %d), +%d quan hệ (bỏ qua %d), đời bắt đầu = %d.',
                    $res['persons_added'],
                    $res['persons_skipped'],
                    $res['relationships_added'],
                    $res['relationships_skipped'],
                    $res['generation_start']
                ));
            });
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
        $routes[] = '/giapha/v1/health';
        // Link xác nhận / huỷ đăng ký nhắc giỗ từ email luôn truy cập được bằng token/chữ ký riêng.
        $routes[] = '/giapha/v1/reminders/confirm';
        $routes[] = '/giapha/v1/reminders/unsubscribe';

        if (PublicAccess::isEnabled()) {
            // Các route công khai chỉ mở khi PublicAccess bật (GP-08b S4).
            $routes[] = '/giapha/v1/guest-token';
            $routes[] = '/giapha/v1/submissions';
            $routes[] = '/giapha/v1/gallery/submit';
            $routes[] = '/giapha/v1/reminders/subscribe';

            if (self::isReadOnlyHttpMethod()) {
                $routes[] = '/giapha/v1/bootstrap';
                $routes[] = '/giapha/v1/snapshot';
                $routes[] = '/giapha/v1/events';
                $routes[] = '/giapha/v1/gallery';
                $routes[] = '/giapha/v1/branches';
                $routes[] = '/giapha/v1/documents';
                $routes[] = '/giapha/v1/calendar.ics';
                $routes[] = '/giapha/v1/export/gedcom';
            }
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
            $prefixes[] = '/giapha/v1/documents/';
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
