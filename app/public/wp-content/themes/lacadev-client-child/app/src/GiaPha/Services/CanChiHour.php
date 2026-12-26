<?php
/**
 * Chuyển đổi giờ 24h (HH:MM) sang tên giờ Địa Chi Việt Nam (GP-08 P8).
 *
 * Bảng 12 canh giờ:
 * - Tý:   23:00 – 00:59
 * - Sửu:  01:00 – 02:59
 * - Dần:  03:00 – 04:59
 * - Mão:  05:00 – 06:59
 * - Thìn: 07:00 – 08:59
 * - Tỵ:   09:00 – 10:59
 * - Ngọ:  11:00 – 12:59
 * - Mùi:  13:00 – 14:59
 * - Thân: 15:00 – 16:59
 * - Dậu:  17:00 – 18:59
 * - Tuất: 19:00 – 20:59
 * - Hợi:  21:00 – 22:59
 *
 * Lưu ý nghiệp vụ (P8): giờ mất sau 23:00 chỉ dùng để hiển thị chi tiết, KHÔNG làm đổi ngày giỗ
 * (vẫn giữ theo ngày dương/âm đã nhập như GP-04).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

if (!defined('ABSPATH')) {
    exit;
}

final class CanChiHour
{
    private const BRANCHES = [
        'Tý',   // 23:00 - 00:59
        'Sửu',  // 01:00 - 02:59
        'Dần',  // 03:00 - 04:59
        'Mão',  // 05:00 - 06:59
        'Thìn', // 07:00 - 08:59
        'Tỵ',   // 09:00 - 10:59
        'Ngọ',  // 11:00 - 12:59
        'Mùi',  // 13:00 - 14:59
        'Thân', // 15:00 - 16:59
        'Dậu',  // 17:00 - 18:59
        'Tuất', // 19:00 - 20:59
        'Hợi',  // 21:00 - 22:59
    ];

    /**
     * @return array{hhmm: string, branch: string, label: string}|null
     */
    public static function fromTime(?string $time): ?array
    {
        if ($time === null || trim($time) === '') {
            return null;
        }
        if (!preg_match('/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/', trim($time), $m)) {
            return null;
        }
        $hour   = (int) $m[1];
        $minute = (int) $m[2];
        $index  = (int) floor((($hour + 1) % 24) / 2);
        $branch = self::BRANCHES[$index] ?? 'Tý';
        $hhmm   = sprintf('%02d:%02d', $hour, $minute);

        return [
            'hhmm'   => $hhmm,
            'branch' => $branch,
            'label'  => sprintf(
                /* translators: %s: tên địa chi của giờ (Tý, Sửu, ...) */
                __('giờ %s', 'laca'),
                $branch
            ),
        ];
    }
}
