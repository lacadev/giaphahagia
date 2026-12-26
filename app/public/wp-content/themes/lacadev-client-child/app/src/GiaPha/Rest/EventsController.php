<?php
/**
 * REST endpoints cho sự kiện tuỳ chỉnh (/giapha/v1/events).
 *
 * Quyền khớp RLS của upstream và chế độ mở đọc công khai:
 *  - GET /events: requireView (công khai khi PublicAccess bật).
 *  - POST /events: chỉ thành viên đã đăng nhập và đang hoạt động (requireMember).
 *  - PATCH/DELETE /events/{id}: requireMember + chỉ người tạo (created_by) hoặc quản trị (giapha_manage).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Models\EventRepository;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class EventsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/events', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireView'],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireMember'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/events/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'update'],
                'permission_callback' => [self::class, 'requireMember'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'string',
                        'validate_callback' => static fn($v): bool => Validator::isUuid($v),
                    ],
                ],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireMember'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'string',
                        'validate_callback' => static fn($v): bool => Validator::isUuid($v),
                    ],
                ],
            ],
        ]);
    }

    public static function index(): WP_REST_Response
    {
        $response = new WP_REST_Response([
            'events' => EventRepository::findAll(),
        ], 200);
        return self::maybeMarkOfflineCacheable($response);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function create(WP_REST_Request $request)
    {
        $payload   = self::getJsonBody($request);
        $validated = Validator::validateEventPayload($payload, false);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        $userId = get_current_user_id();
        $row    = Transaction::run(static function () use ($validated, $userId) {
            return EventRepository::insert($validated, $userId);
        });

        if ($row instanceof WP_Error) {
            return $row;
        }

        return new WP_REST_Response(EventRepository::formatForApi($row), 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã sự kiện không hợp lệ.', 'laca'));
        }

        $existing = EventRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy sự kiện.', 'laca'), ['status' => 404]);
        }

        if (!self::canModify($existing)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền chỉnh sửa sự kiện này.', 'laca'),
                ['status' => 403]
            );
        }

        $payload   = self::getJsonBody($request);
        $validated = Validator::validateEventPayload($payload, true);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        $row = Transaction::run(static function () use ($id, $validated) {
            return EventRepository::update($id, $validated);
        });

        if ($row instanceof WP_Error) {
            return $row;
        }

        return new WP_REST_Response(EventRepository::formatForApi($row), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã sự kiện không hợp lệ.', 'laca'));
        }

        $existing = EventRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy sự kiện.', 'laca'), ['status' => 404]);
        }

        if (!self::canModify($existing)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền xoá sự kiện này.', 'laca'),
                ['status' => 403]
            );
        }

        $res = Transaction::run(static function () use ($id) {
            return EventRepository::delete($id);
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    /**
     * @param array<string, mixed> $eventRow
     */
    private static function canModify(array $eventRow): bool
    {
        if (Capabilities::can(Capabilities::CAP_MANAGE)) {
            return true;
        }

        $uid       = get_current_user_id();
        $createdBy = isset($eventRow['created_by']) && $eventRow['created_by'] !== null
            ? (int) $eventRow['created_by']
            : 0;

        return $uid > 0 && $createdBy > 0 && $createdBy === $uid;
    }
}
