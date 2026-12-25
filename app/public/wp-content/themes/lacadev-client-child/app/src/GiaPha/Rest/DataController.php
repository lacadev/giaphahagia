<?php
/**
 * REST endpoints quản trị dữ liệu (/giapha/v1/data/* và /giapha/v1/persons/lunar).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\DataTransferService;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class DataController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/data/export', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'exportData'],
            'permission_callback' => [self::class, 'requireManage'],
            'args'                => [
                'root_id' => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/data/restore', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'restore'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/data/append', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'append'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/data/merge-preview', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'mergePreview'],
            'permission_callback' => [self::class, 'requireManage'],
            'args'                => [
                'keep' => ['required' => true, 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field'],
                'drop' => ['required' => true, 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/data/merge', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'merge'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/lunar', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'applyLunar'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);
    }

    public static function exportData(WP_REST_Request $request): WP_REST_Response
    {
        $root   = trim((string) $request->get_param('root_id'));
        $rootId = ($root !== '' && Validator::isUuid($root)) ? $root : null;

        return new WP_REST_Response(DataTransferService::exportJson($rootId), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function restore(WP_REST_Request $request)
    {
        $payload = self::getJsonBody($request);
        $res     = DataTransferService::restoreBackup($payload);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return new WP_REST_Response(['success' => true, 'imported' => $res], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function append(WP_REST_Request $request)
    {
        $payload = self::getJsonBody($request);
        $res     = DataTransferService::appendImport($payload);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return new WP_REST_Response(['success' => true, 'imported' => $res], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function mergePreview(WP_REST_Request $request)
    {
        $keepId = trim((string) $request->get_param('keep'));
        $dropId = trim((string) $request->get_param('drop'));

        $res = DataTransferService::mergePreviewData($keepId, $dropId);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return new WP_REST_Response($res, 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function merge(WP_REST_Request $request)
    {
        $body   = self::getJsonBody($request);
        $keepId = isset($body['keep_id']) && is_string($body['keep_id']) ? trim($body['keep_id']) : '';
        $dropId = isset($body['drop_id']) && is_string($body['drop_id']) ? trim($body['drop_id']) : '';

        $res = DataTransferService::mergePersons($keepId, $dropId);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return new WP_REST_Response(['summary' => $res], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function applyLunar(WP_REST_Request $request)
    {
        $body    = self::getJsonBody($request);
        $updates = $body['updates'] ?? null;
        if (!is_array($updates)) {
            return Validator::invalid('updates', __('Danh sách cập nhật ngày giỗ âm lịch không hợp lệ.', 'laca'));
        }

        $res = DataTransferService::applyLunarRecompute($updates);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return new WP_REST_Response($res, 200);
    }
}
