<?php
/**
 * REST endpoint GET /giapha/v1/bootstrap.
 *
 * Tài khoản pending/locked vẫn gọi được để ứng dụng hiển thị màn hình chờ duyệt/bị khoá;
 * cài đặt dòng họ và data_version chỉ trả khi tài khoản đang active.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Services\DataVersion;
use stdClass;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class BootstrapController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/bootstrap', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'handle'],
            'permission_callback' => [self::class, 'requireBootstrap'],
        ]);
    }

    /**
     * @return bool|WP_Error
     */
    public static function requireBootstrap()
    {
        if (PublicAccess::isEnabled()) {
            return true;
        }
        return self::requireLoggedIn();
    }

    public static function handle(WP_REST_Request $request): WP_REST_Response
    {
        $publicEnabled = PublicAccess::isEnabled();

        if (!is_user_logged_in()) {
            $payload = [
                'user'         => null,
                'settings'     => $publicEnabled
                    ? SettingsRepository::getForApi()
                    : [
                        'introduction'  => '',
                        'kinship_terms' => new stdClass(),
                    ],
                'data_version' => $publicEnabled ? DataVersion::get() : '',
            ];

            $response = new WP_REST_Response($payload, 200);
            $response->header('Cache-Control', 'private, no-store');
            return $response;
        }

        $user     = wp_get_current_user();
        $userId   = (int) $user->ID;
        $status   = AccountStatus::getStatus($userId);
        $isActive = $status === AccountStatus::STATUS_ACTIVE;
        $canView  = $isActive || $publicEnabled;

        $payload = [
            'user' => [
                'id'           => $userId,
                'email'        => (string) $user->user_email,
                'display_name' => (string) $user->display_name,
                'role'         => Capabilities::getAppRole($userId),
                'caps'         => Capabilities::getEffectiveCaps($userId),
                'status'       => $status,
                'locked_at'    => AccountStatus::getLockedAt($userId),
            ],
            'settings' => $canView
                ? SettingsRepository::getForApi()
                : [
                    'introduction'  => '',
                    'kinship_terms' => new stdClass(),
                ],
            'data_version' => $canView ? DataVersion::get() : '',
        ];

        $response = new WP_REST_Response($payload, 200);
        $response->header('Cache-Control', 'private, no-store');
        return $response;
    }
}
