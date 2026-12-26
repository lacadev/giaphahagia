<?php
/**
 * Bộ lọc quyền riêng tư cho người còn sống khi xem ở chế độ khách (GP-08 P7).
 *
 * Khi `privacy_hide_living_for_guests` BẬT và người xem là khách chưa đăng nhập:
 * - Người còn sống (`is_deceased = false`): chỉ giữ năm sinh (`birth_year`),
 *   ẩn `birth_month`, `birth_day`, `birth_time`, `avatar_url`, `note` và mọi trường riêng tư.
 * - Người đã mất giữ nguyên toàn bộ thông tin công khai.
 * - Thành viên đã đăng nhập thấy đủ như hiện tại.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\SettingsRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class PrivacyFilter
{
    public static function shouldMaskLiving(): bool
    {
        if (Capabilities::can(Capabilities::CAP_VIEW)) {
            return false;
        }
        $settings = SettingsRepository::get();
        return !empty($settings['privacy_hide_living_for_guests']);
    }

    /**
     * @param array<string, mixed> $person
     * @return array<string, mixed>
     */
    public static function maskPerson(array $person): array
    {
        if (!self::shouldMaskLiving()) {
            return $person;
        }
        if (!empty($person['is_deceased'])) {
            return $person;
        }

        $person['birth_month'] = null;
        $person['birth_day']   = null;
        $person['birth_time']  = null;
        $person['avatar_url']  = null;
        $person['note']        = null;

        unset($person['phone_number'], $person['occupation'], $person['current_residence']);

        return $person;
    }
}
