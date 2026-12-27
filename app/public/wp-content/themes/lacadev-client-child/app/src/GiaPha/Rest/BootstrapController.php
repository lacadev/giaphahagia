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
use App\GiaPha\Security\GuestGuard;
use App\GiaPha\Services\BranchService;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\SubmissionService;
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
            $recaptcha = GuestGuard::getRecaptchaConfig();
            $payload   = [
                'user'                 => null,
                'settings'             => $publicEnabled
                    ? SettingsRepository::getForApi()
                    : [
                        'introduction'  => '',
                        'kinship_terms' => new stdClass(),
                    ],
                'data_version'         => $publicEnabled ? DataVersion::get() : '',
                'recaptcha_configured' => $recaptcha['configured'],
                'recaptcha_site_key'   => $recaptcha['configured'] ? $recaptcha['site_key'] : '',
                'pending_counts'       => null,
            ];

            $response = new WP_REST_Response($payload, 200);
            $response->header('Cache-Control', 'private, no-store');
            return self::maybeMarkOfflineCacheable($response);
        }

        $user     = wp_get_current_user();
        $userId   = (int) $user->ID;
        $status   = AccountStatus::getStatus($userId);
        $isActive = $status === AccountStatus::STATUS_ACTIVE;
        $canView  = $isActive || $publicEnabled;

        $recaptcha         = GuestGuard::getRecaptchaConfig();
        $canManage         = Capabilities::can(Capabilities::CAP_MANAGE, $userId);
        $editableBranchIds = $isActive ? BranchService::editableBranchIds($userId) : [];
        $canReview         = $canManage || ($isActive && $editableBranchIds !== []);
        $payload           = [
            'user' => [
                'id'                  => $userId,
                'email'               => (string) $user->user_email,
                'display_name'        => (string) $user->display_name,
                'role'                => Capabilities::getAppRole($userId),
                'caps'                => Capabilities::getEffectiveCaps($userId),
                'editable_branch_ids' => $editableBranchIds,
                'status'              => $status,
                'locked_at'           => AccountStatus::getLockedAt($userId),
            ],
            'settings' => $canView
                ? SettingsRepository::getForApi()
                : [
                    'introduction'  => '',
                    'kinship_terms' => new stdClass(),
                ],
            'data_version'         => $canView ? DataVersion::get() : '',
            'recaptcha_configured' => $recaptcha['configured'],
            'recaptcha_site_key'   => $recaptcha['configured'] ? $recaptcha['site_key'] : '',
            'pending_counts'       => $canReview ? SubmissionService::pendingCounts($canManage ? null : $userId) : null,
        ];

        $response = new WP_REST_Response($payload, 200);
        $response->header('Cache-Control', 'private, no-store');
        return $response;
    }
}
