<?php
/**
 * REST endpoints cho bộ đếm lượt xem công khai (GP-19):
 * - POST /giapha/v1/views
 * - GET  /giapha/v1/views/summary
 * - GET  /giapha/v1/views/site
 * - GET  /giapha/v1/views/{type}/{id}
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\ViewStatsRepository;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if (!defined('ABSPATH')) {
    exit;
}

final class ViewsController extends BaseController
{
    public const SUMMARY_TRANSIENT_KEY = 'giapha_views_summary_v1';
    public const SUMMARY_TTL_SECONDS   = 5 * MINUTE_IN_SECONDS;
    public const BOT_UA_PATTERN        = '/bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python-requests/i';

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/views', [
            'methods'             => 'POST',
            'callback'            => [self::class, 'record'],
            'permission_callback' => [BaseController::class, 'requireView'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/views/summary', [
            'methods'             => 'GET',
            'callback'            => [self::class, 'summary'],
            'permission_callback' => [BaseController::class, 'requireView'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/views/site', [
            'methods'             => 'GET',
            'callback'            => [self::class, 'showSite'],
            'permission_callback' => [BaseController::class, 'requireView'],
        ]);

        register_rest_route(
            self::REST_NAMESPACE,
            '/views/(?P<type>album|person)/(?P<id>' . self::UUID_PATTERN . ')',
            [
                'methods'             => 'GET',
                'callback'            => [self::class, 'showObject'],
                'permission_callback' => [BaseController::class, 'requireView'],
            ]
        );
    }

    public static function invalidateSummaryCache(): void
    {
        delete_transient(self::SUMMARY_TRANSIENT_KEY);
    }

    /**
     * POST /giapha/v1/views — ghi nhận tối đa +1 lượt xem/máy/ngày cho site/album/person.
     * Không yêu cầu nonce (trang có thể bị LiteSpeed cache); không đếm quản trị viên hoặc bot.
     */
    public static function record(WP_REST_Request $request)
    {
        $body = $request->get_json_params();
        if (!is_array($body)) {
            $body = $request->get_params();
        }

        $type = isset($body['type']) && is_string($body['type']) ? trim($body['type']) : '';
        $id   = isset($body['id']) && is_string($body['id']) ? trim($body['id']) : '';

        $targetCheck = self::validateTarget($type, $id);
        if ($targetCheck instanceof WP_Error) {
            return $targetCheck;
        }
        $objectId = $targetCheck;

        $ua = substr(
            trim((string) ($request->get_header('user-agent') ?: ($_SERVER['HTTP_USER_AGENT'] ?? ''))),
            0,
            255
        );

        $skipCount = Capabilities::can(Capabilities::CAP_MANAGE)
            || $ua === ''
            || preg_match(self::BOT_UA_PATTERN, $ua) === 1;

        $counted = false;
        if (!$skipCount) {
            // GP-19b: Không xoá transient summary sau mỗi lượt; summary tự làm mới sau TTL 5 phút.
            $counted = ViewStatsRepository::recordIfNew($type, $objectId, null, $ua);
        }

        return self::noStoreResponse([
            'total'   => ViewStatsRepository::getTotal($type, $objectId),
            'today'   => ViewStatsRepository::getToday($type, $objectId),
            'counted' => $counted,
        ]);
    }

    /**
     * GET /giapha/v1/views/site
     */
    public static function showSite(): WP_REST_Response
    {
        return self::noStoreResponse([
            'total' => ViewStatsRepository::getTotal('site', ''),
            'today' => ViewStatsRepository::getToday('site', ''),
        ]);
    }

    /**
     * GET /giapha/v1/views/{type}/{id}
     */
    public static function showObject(WP_REST_Request $request)
    {
        $type = (string) $request->get_param('type');
        $id   = (string) $request->get_param('id');

        $targetCheck = self::validateTarget($type, $id);
        if ($targetCheck instanceof WP_Error) {
            return $targetCheck;
        }
        $objectId = $targetCheck;

        return self::noStoreResponse([
            'total' => ViewStatsRepository::getTotal($type, $objectId),
            'today' => ViewStatsRepository::getToday($type, $objectId),
        ]);
    }

    /**
     * GET /giapha/v1/views/summary (cache transient 5 phút).
     */
    public static function summary(): WP_REST_Response
    {
        $cached = get_transient(self::SUMMARY_TRANSIENT_KEY);
        if (is_array($cached) && isset($cached['site'], $cached['topAlbums'], $cached['topPersons'])) {
            return self::noStoreResponse($cached);
        }

        $summary = [
            'site' => [
                'total'  => ViewStatsRepository::getTotal('site', ''),
                'today'  => ViewStatsRepository::getToday('site', ''),
                'last30' => ViewStatsRepository::getDailySeries('site', '', 30),
            ],
            'topAlbums'  => ViewStatsRepository::getTop('album', 10),
            'topPersons' => ViewStatsRepository::getTop('person', 10),
        ];

        set_transient(self::SUMMARY_TRANSIENT_KEY, $summary, self::SUMMARY_TTL_SECONDS);
        return self::noStoreResponse($summary);
    }

    /**
     * Kiểm tra type hợp lệ và đối tượng tồn tại (album phải đã duyệt, person phải còn tồn tại).
     * Trả object_id chuẩn hoá hoặc WP_Error 404.
     *
     * @return string|WP_Error
     */
    private static function validateTarget(string $type, string $id)
    {
        if (!in_array($type, ViewStatsRepository::TYPES, true)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy đối tượng lượt xem.', 'laca'), ['status' => 404]);
        }

        if ($type === 'site') {
            return '';
        }

        if (!Validator::isUuid($id)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy đối tượng lượt xem.', 'laca'), ['status' => 404]);
        }

        if ($type === 'album') {
            $album = GalleryAlbumRepository::findById($id);
            if ($album === null || (string) ($album['status'] ?? '') !== GalleryAlbumRepository::STATUS_APPROVED) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
            }
            return $id;
        }

        if (!PersonRepository::exists($id)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        return $id;
    }

    /**
     * @param array<string, mixed> $data
     */
    private static function noStoreResponse(array $data): WP_REST_Response
    {
        $response = new WP_REST_Response($data, 200);
        $response->header('Cache-Control', 'no-store');
        return $response;
    }
}
