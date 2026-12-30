<?php
/**
 * REST endpoints thông báo quản trị viên (/giapha/v1/notifications — GP-23).
 *
 * Chỉ quản trị viên (Capabilities::CAP_MANAGE) mới được truy cập.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\AdminNotificationService;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class NotificationsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/notifications', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'limit' => [
                        'required'          => false,
                        'type'              => 'integer',
                        'default'           => 30,
                        'sanitize_callback' => 'absint',
                    ],
                ],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/notifications/seen', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'markSeen'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
        ]);
    }

    public static function index(WP_REST_Request $request): WP_REST_Response
    {
        $limit = (int) $request->get_param('limit');
        if ($limit <= 0) {
            $limit = 30;
        }
        $limit = max(1, min(50, $limit));

        $data     = AdminNotificationService::collect($limit, get_current_user_id());
        $response = new WP_REST_Response($data, 200);
        $response->header('Cache-Control', 'private, no-store');

        return $response;
    }

    public static function markSeen(): WP_REST_Response
    {
        $data     = AdminNotificationService::markSeen(get_current_user_id());
        $response = new WP_REST_Response($data, 200);
        $response->header('Cache-Control', 'private, no-store');

        return $response;
    }
}
