<?php
/**
 * Quản lý trạng thái tài khoản (pending / active / locked) qua user meta.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Auth;

use App\GiaPha\Services\ApprovalService;

if (!defined('ABSPATH')) {
    exit;
}

final class AccountStatus
{
    public const META_STATUS    = 'giapha_status';
    public const META_LOCKED_AT = 'giapha_locked_at';

    public const STATUS_PENDING = 'pending';
    public const STATUS_ACTIVE  = 'active';
    public const STATUS_LOCKED  = 'locked';

    public const VALID_STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_ACTIVE,
        self::STATUS_LOCKED,
    ];

    public static function getStatus(int $userId): string
    {
        if ($userId <= 0) {
            return self::STATUS_LOCKED;
        }

        if (user_can($userId, 'manage_options')) {
            return self::STATUS_ACTIVE;
        }

        $status = (string) get_user_meta($userId, self::META_STATUS, true);
        if (in_array($status, self::VALID_STATUSES, true)) {
            return $status;
        }

        return self::STATUS_PENDING;
    }

    public static function isActive(int $userId): bool
    {
        return self::getStatus($userId) === self::STATUS_ACTIVE;
    }

    public static function setStatus(int $userId, string $status): bool
    {
        if ($userId <= 0 || !in_array($status, self::VALID_STATUSES, true)) {
            return false;
        }

        update_user_meta($userId, self::META_STATUS, $status);

        if ($status === self::STATUS_LOCKED) {
            update_user_meta($userId, self::META_LOCKED_AT, gmdate('Y-m-d\TH:i:s\Z'));
            ApprovalService::revokeToken($userId);
        } else {
            delete_user_meta($userId, self::META_LOCKED_AT);
        }

        if (class_exists(\App\GiaPha\Services\AdminNotificationService::class)) {
            \App\GiaPha\Services\AdminNotificationService::invalidateCache();
        }

        return true;
    }

    public static function getLockedAt(int $userId): ?string
    {
        $val = get_user_meta($userId, self::META_LOCKED_AT, true);
        return is_string($val) && $val !== '' ? $val : null;
    }

    /**
     * Hook user_register: tài khoản tự đăng ký hoặc Google login (người tạo không có giapha_manage)
     * sẽ nhận role giapha_member + trạng thái pending.
     */
    public static function onUserRegister(int $userId): void
    {
        if ($userId <= 0) {
            return;
        }

        $existingStatus = (string) get_user_meta($userId, self::META_STATUS, true);
        if (in_array($existingStatus, self::VALID_STATUSES, true)) {
            return;
        }

        if (user_can($userId, 'manage_options')) {
            self::setStatus($userId, self::STATUS_ACTIVE);
            return;
        }

        // Quản trị viên đang tạo user (trong WP Admin hoặc API /users) → giữ role đã chọn;
        // chỉ gán trạng thái active khi user thuộc vai trò gia phả (user WP thường không gán meta).
        if (Capabilities::can(Capabilities::CAP_MANAGE) || current_user_can('manage_options')) {
            $newUser = get_userdata($userId);
            $giaphaRoles = [
                Capabilities::ROLE_MEMBER,
                Capabilities::ROLE_EDITOR,
                Capabilities::ROLE_ADMIN,
            ];
            if ($newUser instanceof \WP_User && array_intersect((array) $newUser->roles, $giaphaRoles) !== []) {
                self::setStatus($userId, self::STATUS_ACTIVE);
            }
            return;
        }

        $user = get_userdata($userId);
        if ($user instanceof \WP_User) {
            $user->set_role(Capabilities::ROLE_MEMBER);
        }

        self::setStatus($userId, self::STATUS_PENDING);
        ApprovalService::notifyAdmins($userId);
    }
}
