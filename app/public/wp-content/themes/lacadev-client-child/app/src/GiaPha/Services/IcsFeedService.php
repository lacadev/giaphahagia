<?php
/**
 * Sinh nguồn lịch theo dõi chuẩn RFC 5545 (.ics / webcal://) cho 2 năm tới (GP-08 P5).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Models\PersonRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class IcsFeedService
{
    public static function buildCalendarIcs(int $yearsAhead = 2): string
    {
        $currentYear = DeathAnniversaryService::currentVnYear();
        $siteName    = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
        $host        = (string) (wp_parse_url(home_url('/'), PHP_URL_HOST) ?: 'giaphahagia.local');
        $dtStamp     = gmdate('Ymd\THis\Z');

        // Nạp bản đồ death_time cho người đã mất (1 query, không N+1)
        $deathTimeMap = [];
        foreach (PersonRepository::findAll() as $p) {
            if (!empty($p['is_deceased']) && !empty($p['death_time'])) {
                $deathTimeMap[(string) $p['id']] = Validator::formatTimeShort((string) $p['death_time']);
            }
        }

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//GiaPhaHoHa//LichGioChap 1.1//VI',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:' . self::escapeText(sprintf(__('Lịch giỗ chạp — %s', 'laca'), $siteName)),
            'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
            'REFRESH-INTERVAL;VALUE=DURATION:P1D',
            'X-PUBLISHED-TTL:P1D',
        ];

        $endYear = $currentYear + max(1, min(3, $yearsAhead));
        for ($yr = $currentYear; $yr <= $endYear; $yr++) {
            $data = DeathAnniversaryService::forYear($yr, true);
            foreach ($data['items'] ?? [] as $item) {
                $iso = (string) ($item['solar_date'] ?? '');
                if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $iso, $m)) {
                    continue;
                }
                $dtStart = $m[1] . $m[2] . $m[3];
                $dtEndObj = \DateTimeImmutable::createFromFormat('!Y-m-d', $iso, DeathAnniversaryService::vnTimeZone());
                $dtEnd    = $dtEndObj instanceof \DateTimeImmutable ? $dtEndObj->modify('+1 day')->format('Ymd') : $dtStart;

                $type     = sanitize_key((string) ($item['type'] ?? 'event'));
                $entityId = (string) ($item['person_id'] ?? $item['event_id'] ?? md5((string) ($item['name'] ?? '') . $iso));
                $uid      = "gp-{$type}-{$entityId}-{$yr}@{$host}";

                $label   = (string) ($item['label'] ?? $type);
                $name    = (string) ($item['name'] ?? '');
                $summary = $label !== '' ? "{$label}: {$name}" : $name;

                $descParts = [];
                if (!empty($item['lunar_day']) && !empty($item['lunar_month'])) {
                    $descParts[] = sprintf(
                        __('Âm lịch: %02d/%02d%s %s', 'laca'),
                        (int) $item['lunar_day'],
                        (int) $item['lunar_month'],
                        !empty($item['lunar_leap']) ? ' ' . __('nhuận', 'laca') : '',
                        (string) ($item['lunar_year_name'] ?? '')
                    );
                }
                $pid = is_string($item['person_id'] ?? null) ? $item['person_id'] : '';
                if ($pid !== '' && !empty($deathTimeMap[$pid])) {
                    $hourInfo    = CanChiHour::fromTime($deathTimeMap[$pid]);
                    $descParts[] = sprintf(
                        __('Giờ mất: %s', 'laca'),
                        $hourInfo ? ($hourInfo['hhmm'] . ' (' . $hourInfo['label'] . ')') : $deathTimeMap[$pid]
                    );
                }
                if (!empty($item['location'])) {
                    $descParts[] = __('Địa điểm: ', 'laca') . (string) $item['location'];
                }
                $url = $pid !== '' ? home_url('/gia-pha/members/' . rawurlencode($pid)) : home_url('/lich-gio-chap/');
                $descParts[] = $url;

                $lines[] = 'BEGIN:VEVENT';
                $lines[] = 'UID:' . self::escapeText($uid);
                $lines[] = 'DTSTAMP:' . $dtStamp;
                $lines[] = 'DTSTART;VALUE=DATE:' . $dtStart;
                $lines[] = 'DTEND;VALUE=DATE:' . $dtEnd;
                $lines[] = 'SUMMARY:' . self::escapeText($summary);
                $lines[] = 'DESCRIPTION:' . self::escapeText(implode("\n", $descParts));
                if (!empty($item['location'])) {
                    $lines[] = 'LOCATION:' . self::escapeText((string) $item['location']);
                }
                $lines[] = 'URL:' . $url;
                $lines[] = 'END:VEVENT';
            }
        }

        $lines[] = 'END:VCALENDAR';
        return implode("\r\n", $lines) . "\r\n";
    }

    private static function escapeText(string $text): string
    {
        $clean = str_replace(["\\", ";", ",", "\r\n", "\n", "\r"], ["\\\\", "\\;", "\\,", "\\n", "\\n", "\\n"], $text);
        return $clean;
    }
}
