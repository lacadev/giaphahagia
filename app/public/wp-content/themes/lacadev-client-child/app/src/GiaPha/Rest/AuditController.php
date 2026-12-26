<?php
/**
 * REST endpoints cho lịch sử thay đổi & khôi phục (chỉ admin `giapha_manage`).
 *
 * - GET  /giapha/v1/audit?entity_type=&entity_id=&page=
 * - POST /giapha/v1/audit/{id}/restore
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\AuditLog;
use WP_REST_Request;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class AuditController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/audit', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'index'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/audit/(?P<id>\d+)/restore', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'restore'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);
    }

    public static function index(WP_REST_Request $request)
    {
        $page    = max(1, (int) $request->get_param('page'));
        $perPage = (int) ($request->get_param('per_page') ?: AuditLog::DEFAULT_PAGE_SIZE);
        $filters = [
            'entity_type' => (string) ($request->get_param('entity_type') ?? ''),
            'entity_id'   => (string) ($request->get_param('entity_id') ?? ''),
            'action'      => (string) ($request->get_param('action') ?? ''),
        ];

        return self::fromResult(AuditLog::paginate($filters, $page, $perPage));
    }

    public static function restore(WP_REST_Request $request)
    {
        $id     = (int) $request->get_param('id');
        $result = AuditLog::restore($id);
        return self::fromResult($result);
    }
}
