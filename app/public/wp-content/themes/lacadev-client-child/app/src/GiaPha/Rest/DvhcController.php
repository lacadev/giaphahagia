<?php
/**
 * REST API danh mục Đơn vị hành chính cũ/mới & đồng bộ (GP-11 F).
 * Toàn bộ endpoint chỉ dành cho quản trị (`giapha_manage`) vì "Nơi ở hiện tại" là thông tin riêng tư.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\AuditLog;
use App\GiaPha\Services\DvhcSyncService;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class DvhcController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/dvhc/index', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'index'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/dvhc/new/(?P<code>[0-9]{1,10})', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'newProvince'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/dvhc/old/(?P<code>[0-9]{1,10})', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'oldProvince'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/dvhc/resolve', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'resolve'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/dvhc/status', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'status'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/dvhc/sync', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'syncNow'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);
    }

    public static function index(WP_REST_Request $request): WP_REST_Response
    {
        return new WP_REST_Response(DvhcSyncService::getIndex(), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function newProvince(WP_REST_Request $request)
    {
        $code = (string) $request->get_param('code');
        return self::respond(DvhcSyncService::getNewProvince($code), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function oldProvince(WP_REST_Request $request)
    {
        $code = (string) $request->get_param('code');
        return self::respond(DvhcSyncService::getOldProvince($code), 200);
    }

    public static function resolve(WP_REST_Request $request): WP_REST_Response
    {
        $oldCode = $request->get_param('old_code');
        $newCode = $request->get_param('new_code');
        return new WP_REST_Response(
            DvhcSyncService::resolveCodes(
                is_string($oldCode) ? $oldCode : null,
                is_string($newCode) ? $newCode : null
            ),
            200
        );
    }

    public static function status(WP_REST_Request $request): WP_REST_Response
    {
        return new WP_REST_Response(DvhcSyncService::getStatus(), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function syncNow(WP_REST_Request $request)
    {
        $result = DvhcSyncService::syncNow();
        if ($result instanceof WP_Error) {
            return $result;
        }
        AuditLog::record('dvhc', 'catalog', 'sync', null, $result['status'] ?? null, 'app');
        return new WP_REST_Response($result, 200);
    }
}
