<?php
/**
 * Endpoint kiểm tra sống công khai: GET /giapha/v1/health (GP-08 P12).
 * Không lộ thông tin nhạy cảm, không cache; trả 503 nếu không truy vấn được DB.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Schema;
use App\GiaPha\Services\AutoBackupService;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class HealthController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/health', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'handle'],
            'permission_callback' => '__return_true',
        ]);
    }

    public static function handle(): WP_REST_Response
    {
        global $wpdb;
        $dbOk = false;
        try {
            $ping = $wpdb->get_var('SELECT 1');
            $dbOk = ((string) $ping === '1');
        } catch (\Throwable $e) {
            $dbOk = false;
        }

        $status  = $dbOk ? 200 : 503;
        $payload = [
            'ok'   => $dbOk,
            'db'   => $dbOk,
            'time' => gmdate('Y-m-d\TH:i:s\Z'),
        ];

        // GP-08b S1: Chỉ quản trị viên (giapha_manage) mới thấy trạng thái thư mục riêng tư và phiên bản DB.
        if (Capabilities::can(Capabilities::CAP_MANAGE)) {
            $payload['private_dir_exposed'] = AutoBackupService::checkPrivateDirExposed();
            $payload['version']             = Schema::DB_VERSION;
        }

        $res = new WP_REST_Response($payload, $status);
        $res->header('Cache-Control', 'no-store, no-cache, must-revalidate');
        return $res;
    }
}
