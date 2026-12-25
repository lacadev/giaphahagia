<?php
/**
 * Kiểm soát chế độ mở đọc công khai gia phả cho khách chưa đăng nhập.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Auth;

if (!defined('ABSPATH')) {
    exit;
}

final class PublicAccess
{
    public const OPTION_KEY    = 'giapha_public_view';
    public const WP_OPTION_KEY = '_giapha_public_view';

    private static ?bool $enabledCache = null;

    /**
     * Trả true khi cài đặt "Cho phép khách xem gia phả không cần đăng nhập" đang bật.
     * Mặc định bật khi quản trị viên chưa từng lưu tuỳ chọn này.
     */
    public static function isEnabled(): bool
    {
        if (self::$enabledCache !== null) {
            return self::$enabledCache;
        }

        $sentinel = '__GIAPHA_PUBLIC_VIEW_MISSING__';
        $raw      = get_option(self::WP_OPTION_KEY, $sentinel);

        if ($raw === $sentinel) {
            $enabled = true;
        } else {
            $val     = function_exists('getOption') ? getOption(self::OPTION_KEY) : $raw;
            $enabled = self::toBool($val);
        }

        self::$enabledCache = (bool) apply_filters('giapha_public_view_enabled', $enabled);

        return self::$enabledCache;
    }

    /**
     * Khách hoặc bất kỳ tài khoản nào có quyền xem khi công khai bật,
     * ngược lại yêu cầu tài khoản active có quyền giapha_view.
     */
    public static function canView(?int $userId = null): bool
    {
        return self::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW, $userId);
    }

    /**
     * Xoá cache trong cùng request (dùng khi thay đổi option trong script kiểm tra).
     */
    public static function clearCache(): void
    {
        self::$enabledCache = null;
    }

    /**
     * @param mixed $val
     */
    private static function toBool($val): bool
    {
        if (is_bool($val)) {
            return $val;
        }
        if (is_int($val)) {
            return $val === 1;
        }
        if (is_string($val)) {
            $norm = strtolower(trim($val));
            return in_array($norm, ['yes', '1', 'true', 'on'], true);
        }
        return false;
    }
}
