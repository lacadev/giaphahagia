<?php
/**
 * REST endpoint GET /giapha/v1/media phục vụ ảnh riêng tư có chữ ký HMAC.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\MediaStorage;
use WP_Error;
use WP_HTTP_Response;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class MediaController extends BaseController
{
    /**
     * Lưu đường dẫn nội bộ của file đã xác thực trong request hiện tại;
     * KHÔNG bao giờ đặt đường dẫn tuyệt đối vào body WP_REST_Response
     * (tránh lộ đường dẫn server qua `?_envelope=1`).
     *
     * @var array{path: string, mime: string}|null
     */
    private static ?array $pendingFile = null;

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/media', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'handle'],
            // Route tự xác thực chữ ký HMAC + trạng thái active + giapha_view trong MediaStorage::verifyAndResolve().
            'permission_callback' => '__return_true',
            'args'                => [
                'f'   => ['required' => true, 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field'],
                'u'   => ['required' => true, 'type' => 'integer'],
                'exp' => ['required' => true, 'type' => 'integer'],
                'sig' => ['required' => true, 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field'],
            ],
        ]);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function handle(WP_REST_Request $request)
    {
        self::$pendingFile = null;

        $path = (string) $request->get_param('f');
        $uid  = (int) $request->get_param('u');
        $exp  = (int) $request->get_param('exp');
        $sig  = (string) $request->get_param('sig');

        $resolved = MediaStorage::verifyAndResolve($path, $uid, $exp, $sig);
        if ($resolved === null) {
            return new WP_Error(
                'giapha_not_found',
                __('Không tìm thấy tệp.', 'laca'),
                ['status' => 404]
            );
        }

        self::$pendingFile = $resolved;

        $response = new WP_REST_Response(['ok' => true], 200);
        $response->header('Content-Type', $resolved['mime']);
        $response->header('X-Content-Type-Options', 'nosniff');
        $response->header('Cache-Control', 'private, max-age=86400');

        return $response;
    }

    /**
     * Hook rest_pre_serve_request (3 tham số): xuất nhị phân trực tiếp cho GET /giapha/v1/media,
     * bỏ qua envelope (?_envelope=1) bằng cách đọc từ $pendingFile thay vì response body.
     *
     * @param bool             $served
     * @param WP_HTTP_Response $result
     * @param WP_REST_Request  $request
     */
    public static function serveBinary(bool $served, WP_HTTP_Response $result, WP_REST_Request $request): bool
    {
        if ($served) {
            self::$pendingFile = null;
            return true;
        }

        if ($request->get_route() !== '/' . self::REST_NAMESPACE . '/media' || self::$pendingFile === null) {
            return false;
        }

        $pending           = self::$pendingFile;
        self::$pendingFile = null;

        $filePath = $pending['path'];
        $mime     = $pending['mime'];

        if (!is_readable($filePath)) {
            status_header(404);
            return true;
        }

        status_header(200);
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string) filesize($filePath));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, max-age=86400');

        readfile($filePath);
        return true;
    }
}
