<?php
/**
 * Quản lý role và capability cho ứng dụng Gia phả.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Auth;

if (!defined('ABSPATH')) {
    exit;
}

final class Capabilities
{
    public const CAP_VIEW   = 'giapha_view';
    public const CAP_EDIT   = 'giapha_edit';
    public const CAP_MANAGE = 'giapha_manage';

    public const ROLE_MEMBER = 'giapha_member';
    public const ROLE_EDITOR = 'giapha_editor';
    public const ROLE_ADMIN  = 'giapha_admin';

    public const CAPS_VERSION = '1.0.0';
    public const OPTION_KEY   = 'giapha_caps_version';

    public static function maybeInstall(): void
    {
        if (get_option(self::OPTION_KEY) === self::CAPS_VERSION) {
            return;
        }

        self::install();
    }

    public static function install(): void
    {
        $roleMap = [
            self::ROLE_MEMBER => [
                'label' => __('Thành viên gia phả', 'laca'),
                'caps'  => [
                    'read'         => true,
                    self::CAP_VIEW => true,
                ],
            ],
            self::ROLE_EDITOR => [
                'label' => __('Biên tập viên gia phả', 'laca'),
                'caps'  => [
                    'read'         => true,
                    self::CAP_VIEW => true,
                    self::CAP_EDIT => true,
                ],
            ],
            self::ROLE_ADMIN => [
                'label' => __('Quản trị gia phả', 'laca'),
                'caps'  => [
                    'read'           => true,
                    self::CAP_VIEW   => true,
                    self::CAP_EDIT   => true,
                    self::CAP_MANAGE => true,
                ],
            ],
        ];

        foreach ($roleMap as $slug => $definition) {
            $role = get_role($slug);
            if ($role === null) {
                add_role($slug, $definition['label'], $definition['caps']);
            } else {
                foreach ($definition['caps'] as $cap => $grant) {
                    if ($grant) {
                        $role->add_cap($cap);
                    }
                }
            }
        }

        $admin = get_role('administrator');
        if ($admin !== null) {
            $admin->add_cap(self::CAP_VIEW);
            $admin->add_cap(self::CAP_EDIT);
            $admin->add_cap(self::CAP_MANAGE);
        }

        update_option(self::OPTION_KEY, self::CAPS_VERSION, true);
    }

    /**
     * Kiểm tra quyền chuẩn cho mọi REST permission_callback và service.
     * Yêu cầu: đã đăng nhập + tài khoản active + có capability tương ứng.
     */
    public static function can(string $cap, ?int $userId = null): bool
    {
        if ($userId === null) {
            if (!is_user_logged_in()) {
                return false;
            }
            $userId = get_current_user_id();
        }

        if ($userId <= 0) {
            return false;
        }

        if (!AccountStatus::isActive($userId)) {
            return false;
        }

        return user_can($userId, $cap);
    }

    /**
     * Quy đổi WP role/cap sang tên role của upstream ('admin' | 'editor' | 'member').
     */
    public static function getAppRole(int $userId): string
    {
        if ($userId <= 0) {
            return 'member';
        }

        if (user_can($userId, self::CAP_MANAGE) || user_can($userId, 'manage_options')) {
            return 'admin';
        }

        if (user_can($userId, self::CAP_EDIT)) {
            return 'editor';
        }

        return 'member';
    }

    /**
     * Danh sách capability hiệu lực của user (trả rỗng khi pending/locked).
     *
     * @return string[]
     */
    public static function getEffectiveCaps(int $userId): array
    {
        if ($userId <= 0 || !AccountStatus::isActive($userId)) {
            return [];
        }

        $caps = [];
        foreach ([self::CAP_VIEW, self::CAP_EDIT, self::CAP_MANAGE] as $cap) {
            if (user_can($userId, $cap)) {
                $caps[] = $cap;
            }
        }

        return $caps;
    }
}
