<?php
/**
 * REST endpoints quản trị người dùng (/giapha/v1/users).
 *
 * Ported logic from giapha-os app/actions/user.ts & SQL functions
 * (get_admin_users, admin_create_user, set_user_role, set_user_active_status, delete_user)
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Schema;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
use WP_User;

if (!defined('ABSPATH')) {
    exit;
}

final class UsersController extends BaseController
{
    private const MIN_PASSWORD_LENGTH = 8;

    private const APP_ROLE_TO_WP = [
        'admin'  => Capabilities::ROLE_ADMIN,
        'editor' => Capabilities::ROLE_EDITOR,
        'member' => Capabilities::ROLE_MEMBER,
    ];

    private const GIAPHA_ROLES = [
        Capabilities::ROLE_MEMBER,
        Capabilities::ROLE_EDITOR,
        Capabilities::ROLE_ADMIN,
    ];

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/users', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/users/(?P<id>\d+)', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'update'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'integer',
                        'sanitize_callback' => 'absint',
                    ],
                ],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'integer',
                        'sanitize_callback' => 'absint',
                    ],
                ],
            ],
        ]);
    }

    public static function index(): WP_REST_Response
    {
        $users = get_users([
            'role__in' => array_merge(['administrator'], self::GIAPHA_ROLES),
            'orderby'  => 'registered',
            'order'    => 'DESC',
        ]);

        if (!is_array($users)) {
            $users = [];
        }

        $ids = array_map(static fn(WP_User $u): int => (int) $u->ID, $users);
        if ($ids !== []) {
            cache_users($ids);
        }

        $list = array_map([self::class, 'formatUser'], $users);

        return new WP_REST_Response(['users' => $list], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function create(WP_REST_Request $request)
    {
        $body     = self::getJsonBody($request);
        $email    = isset($body['email']) && is_string($body['email']) ? trim($body['email']) : '';
        $password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
        $roleKey  = isset($body['role']) && is_string($body['role']) ? trim($body['role']) : 'member';
        $isActive = array_key_exists('is_active', $body) ? (bool) $body['is_active'] : true;

        if ($email === '' || !is_email($email)) {
            return Validator::invalid('email', __('Địa chỉ email không hợp lệ.', 'laca'));
        }

        if ($password === '' || strlen($password) < self::MIN_PASSWORD_LENGTH) {
            return Validator::invalid('password', __('Mật khẩu phải có ít nhất 8 ký tự.', 'laca'));
        }

        if (!isset(self::APP_ROLE_TO_WP[$roleKey])) {
            return Validator::invalid('role', __('Vai trò người dùng không hợp lệ.', 'laca'));
        }

        if (email_exists($email) !== false) {
            return new WP_Error('giapha_duplicate', __('Email này đã được đăng ký.', 'laca'), ['status' => 409]);
        }

        $baseLogin = sanitize_user((string) strstr($email, '@', true), true);
        if ($baseLogin === '') {
            $baseLogin = 'member';
        }
        $login = $baseLogin;
        $i     = 1;
        while (username_exists($login) !== false) {
            $login = $baseLogin . $i;
            $i++;
        }

        $wpRole = self::APP_ROLE_TO_WP[$roleKey];
        $uid    = wp_insert_user([
            'user_login'   => $login,
            'user_email'   => $email,
            'user_pass'    => $password,
            'display_name' => $email,
            'role'         => $wpRole,
        ]);

        if (is_wp_error($uid)) {
            return new WP_Error('giapha_server', $uid->get_error_message(), ['status' => 400]);
        }

        $uid = (int) $uid;
        AccountStatus::setStatus($uid, $isActive ? AccountStatus::STATUS_ACTIVE : AccountStatus::STATUS_PENDING);

        $fresh = get_userdata($uid);
        return new WP_REST_Response(
            $fresh instanceof WP_User ? self::formatUser($fresh) : ['id' => (string) $uid],
            201
        );
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $targetId = (int) $request->get_param('id');
        $target   = get_userdata($targetId);
        if (!$target instanceof WP_User || !self::isGiaphaManagedUser($target)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy người dùng.', 'laca'), ['status' => 404]);
        }

        $currentId = get_current_user_id();
        $body      = self::getJsonBody($request);

        // Chặn tự đổi vai trò hoặc tự khoá chính mình.
        if ($targetId === $currentId) {
            if (array_key_exists('role', $body)) {
                return new WP_Error('giapha_conflict', __('Không thể tự thay đổi vai trò của chính mình.', 'laca'), ['status' => 409]);
            }
            if (array_key_exists('is_active', $body) || array_key_exists('status', $body)) {
                return new WP_Error('giapha_conflict', __('Không thể tự thay đổi trạng thái kích hoạt của chính mình.', 'laca'), ['status' => 409]);
            }
        }

        $isTargetWpAdmin = user_can($targetId, 'manage_options');
        $currentAppRole  = Capabilities::getAppRole($targetId);
        $currentStatus   = AccountStatus::getStatus($targetId);

        $newRoleKey = null;
        if (array_key_exists('role', $body)) {
            $rawRole = is_string($body['role']) ? trim($body['role']) : '';
            if (!isset(self::APP_ROLE_TO_WP[$rawRole])) {
                return Validator::invalid('role', __('Vai trò người dùng không hợp lệ.', 'laca'));
            }
            if ($isTargetWpAdmin && $rawRole !== 'admin') {
                return new WP_Error('giapha_conflict', __('Không thể hạ quyền quản trị viên hệ thống WordPress.', 'laca'), ['status' => 409]);
            }
            $newRoleKey = $rawRole;
        }

        $newStatus = null;
        if (array_key_exists('status', $body) && is_string($body['status'])) {
            $rawStatus = trim($body['status']);
            if (!in_array($rawStatus, AccountStatus::VALID_STATUSES, true)) {
                return Validator::invalid('status', __('Trạng thái tài khoản không hợp lệ.', 'laca'));
            }
            $newStatus = $rawStatus;
        } elseif (array_key_exists('is_active', $body)) {
            $wantActive = (bool) $body['is_active'];
            $newStatus  = $wantActive ? AccountStatus::STATUS_ACTIVE : AccountStatus::STATUS_LOCKED;
        }

        if ($isTargetWpAdmin && $newStatus !== null && $newStatus !== AccountStatus::STATUS_ACTIVE) {
            return new WP_Error('giapha_conflict', __('Không thể khoá quản trị viên hệ thống WordPress.', 'laca'), ['status' => 409]);
        }

        // Chặn hạ quyền hoặc khoá quản trị viên active cuối cùng.
        $wasActiveAdmin = ($currentAppRole === 'admin' && $currentStatus === AccountStatus::STATUS_ACTIVE);
        $willRemainActiveAdmin = ($newRoleKey ?? $currentAppRole) === 'admin'
            && ($newStatus ?? $currentStatus) === AccountStatus::STATUS_ACTIVE;

        if ($wasActiveAdmin && !$willRemainActiveAdmin && self::countActiveAdmins() <= 1) {
            return new WP_Error('giapha_conflict', __('Không thể hạ quyền hoặc khoá quản trị viên cuối cùng.', 'laca'), ['status' => 409]);
        }

        if ($newRoleKey !== null && !$isTargetWpAdmin) {
            // Chỉ thay vai trò gia phả, giữ nguyên các vai trò WordPress khác (editor, author, customer...).
            foreach (self::GIAPHA_ROLES as $gpRole) {
                $target->remove_role($gpRole);
            }
            $target->add_role(self::APP_ROLE_TO_WP[$newRoleKey]);
        }

        if ($newStatus !== null) {
            AccountStatus::setStatus($targetId, $newStatus);
        }

        clean_user_cache($targetId);
        $fresh = get_userdata($targetId);

        return new WP_REST_Response(
            $fresh instanceof WP_User ? self::formatUser($fresh) : ['id' => (string) $targetId],
            200
        );
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $targetId = (int) $request->get_param('id');
        if ($targetId === get_current_user_id()) {
            return new WP_Error('giapha_conflict', __('Không thể tự xoá tài khoản của chính mình.', 'laca'), ['status' => 409]);
        }

        $target = get_userdata($targetId);
        if (!$target instanceof WP_User || !self::isGiaphaManagedUser($target)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy người dùng.', 'laca'), ['status' => 404]);
        }

        if (user_can($targetId, 'manage_options')) {
            return new WP_Error('giapha_conflict', __('Không thể xoá quản trị viên hệ thống WordPress từ màn hình này.', 'laca'), ['status' => 409]);
        }

        $nonGiaphaRoles = array_diff((array) $target->roles, self::GIAPHA_ROLES);
        if ($nonGiaphaRoles !== []) {
            return new WP_Error(
                'giapha_conflict',
                __('Tài khoản này còn vai trò khác trên website, hãy xoá trong trang quản trị WordPress.', 'laca'),
                ['status' => 409]
            );
        }

        $isActiveAdmin = Capabilities::getAppRole($targetId) === 'admin' && AccountStatus::isActive($targetId);
        if ($isActiveAdmin && self::countActiveAdmins() <= 1) {
            return new WP_Error('giapha_conflict', __('Không thể xoá quản trị viên cuối cùng.', 'laca'), ['status' => 409]);
        }

        // N3: Gán created_by = NULL cho events và gallery của user trước khi wp_delete_user().
        global $wpdb;
        $eventsTable  = Schema::eventsTable();
        $galleryTable = Schema::galleryTable();
        $wpdb->query($wpdb->prepare("UPDATE {$eventsTable} SET created_by = NULL WHERE created_by = %d", $targetId));
        $wpdb->query($wpdb->prepare("UPDATE {$galleryTable} SET created_by = NULL WHERE created_by = %d", $targetId));

        require_once ABSPATH . 'wp-admin/includes/user.php';
        $deleted = wp_delete_user($targetId, get_current_user_id());
        if (!$deleted) {
            return new WP_Error('giapha_server', __('Không thể xoá người dùng.', 'laca'), ['status' => 500]);
        }

        \App\GiaPha\Services\AdminNotificationService::invalidateCache();

        return new WP_REST_Response(['deleted' => true, 'id' => (string) $targetId], 200);
    }

    private static function isGiaphaManagedUser(WP_User $user): bool
    {
        $managedRoles = array_merge(['administrator'], self::GIAPHA_ROLES);
        return array_intersect((array) $user->roles, $managedRoles) !== [];
    }

    private static function countActiveAdmins(): int
    {
        $admins = get_users([
            'role__in' => ['administrator', Capabilities::ROLE_ADMIN],
            'fields'   => 'ID',
        ]);
        if (!is_array($admins)) {
            return 0;
        }
        $count = 0;
        foreach ($admins as $uid) {
            if (AccountStatus::isActive((int) $uid)) {
                $count++;
            }
        }
        return $count;
    }

    /**
     * @return array<string, mixed>
     */
    private static function formatUser(WP_User $user): array
    {
        $uid      = (int) $user->ID;
        $status   = AccountStatus::getStatus($uid);
        $lockedAt = AccountStatus::getLockedAt($uid);

        return [
            'id'           => (string) $uid,
            'email'        => (string) $user->user_email,
            'display_name' => (string) ($user->display_name ?: $user->user_login),
            'role'         => Capabilities::getAppRole($uid),
            'is_active'    => $status === AccountStatus::STATUS_ACTIVE,
            'status'       => $status,
            'locked_at'    => $lockedAt,
            'created_at'   => Validator::formatUtcIso((string) $user->user_registered) ?? (string) $user->user_registered,
        ];
    }
}
