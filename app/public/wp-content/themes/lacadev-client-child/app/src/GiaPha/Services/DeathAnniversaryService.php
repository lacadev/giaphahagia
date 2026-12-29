<?php
/**
 * Dịch vụ tính lịch giỗ chạp tự động theo năm Dương lịch từ dữ liệu gia phả.
 *
 * Quy tắc khớp utils/eventHelpers.ts::computeEvents:
 *  - Ưu tiên ngày mất Âm lịch (death_lunar_*); thiếu thì đổi từ ngày mất Dương lịch.
 *  - Cờ tháng nhuận suy từ ngày mất Dương lịch khi có đủ ngày/tháng/năm.
 *  - 49 ngày = ngày mất DL + 48 ngày; 100 ngày = ngày mất DL + 99 ngày (tính cả ngày mất là ngày thứ 1).
 *  - Giỗ đầu = năm ÂL mất + 1; Giỗ hết = năm ÂL mất + 2; Giỗ thường = năm ÂL mất + n (n >= 3).
 *  - Ngày 30 rơi vào tháng thiếu (29 ngày) lùi về ngày cuối tháng (29).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Models\EventRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Models\SettingsRepository;
use DateInterval;
use DateTimeImmutable;
use DateTimeZone;

if (!defined('ABSPATH')) {
    exit;
}

final class DeathAnniversaryService
{
    public const TRANSIENT_PREFIX = 'giapha_gio_';
    public const MIN_YEAR         = 1900;
    public const MAX_YEAR         = 2100;

    public const TYPE_DAY_49       = 'day49';
    public const TYPE_DAY_100      = 'day100';
    public const TYPE_GIO_DAU      = 'gio_dau';
    public const TYPE_GIO_HET      = 'gio_het';
    public const TYPE_GIO_THUONG   = 'gio_thuong';
    public const TYPE_CUSTOM_EVENT = 'custom_event';

    private const TYPE_ORDER = [
        self::TYPE_DAY_49       => 1,
        self::TYPE_DAY_100      => 2,
        self::TYPE_GIO_DAU      => 3,
        self::TYPE_GIO_HET      => 4,
        self::TYPE_GIO_THUONG   => 5,
        self::TYPE_CUSTOM_EVENT => 6,
    ];

    /**
     * Tính toàn bộ các mốc giỗ chạp (và tuỳ chọn sự kiện dòng họ) trong một năm Dương lịch.
     *
     * @return array{
     *   year: int,
     *   items: array<int, array<string, mixed>>,
     *   unknown: array<int, array<string, mixed>>
     * }
     */
    public static function forYear(int $solarYear, bool $includeCustomEvents = true): array
    {
        $solarYear = max(self::MIN_YEAR, min(self::MAX_YEAR, $solarYear));

        $personResult = self::getCachedPersonMilestones($solarYear);
        $items        = $personResult['items'];
        $unknown      = $personResult['unknown'];

        if ($includeCustomEvents) {
            $customItems = self::computeCustomEventsForYear($solarYear);
            if ($customItems !== []) {
                $items = array_merge($items, $customItems);
            }
        }

        usort($items, static function (array $a, array $b): int {
            $cmp = strcmp((string) $a['solar_date'], (string) $b['solar_date']);
            if ($cmp !== 0) {
                return $cmp;
            }
            $orderA = self::TYPE_ORDER[$a['type']] ?? 99;
            $orderB = self::TYPE_ORDER[$b['type']] ?? 99;
            if ($orderA !== $orderB) {
                return $orderA <=> $orderB;
            }
            return strcmp((string) $a['name'], (string) $b['name']);
        });

        return [
            'year'    => $solarYear,
            'items'   => $items,
            'unknown' => $unknown,
        ];
    }

    /**
     * Tính các mốc giỗ cho 1 người trong một năm Dương lịch (hàm thuần dùng cả cho kiểm thử).
     *
     * @param array<string, mixed> $row
     * @return array{items: array<int, array<string, mixed>>, unknown: array<string, mixed>|null}
     */
    public static function computePersonForYear(array $row, int $solarYear): array
    {
        $tz = self::vnTimeZone();

        $id          = (string) ($row['id'] ?? '');
        $name        = (string) ($row['full_name'] ?? '');
        $gender      = (string) ($row['gender'] ?? 'other');
        $generation  = self::toNullableInt($row['generation'] ?? null);
        $isInLaw     = (bool) ($row['is_in_law'] ?? false);
        $dYear       = self::toNullableInt($row['death_year'] ?? null);
        $dMonth      = self::toNullableInt($row['death_month'] ?? null);
        $dDay        = self::toNullableInt($row['death_day'] ?? null);
        $dlYear      = self::toNullableInt($row['death_lunar_year'] ?? null);
        $dlMonth     = self::toNullableInt($row['death_lunar_month'] ?? null);
        $dlDay       = self::toNullableInt($row['death_lunar_day'] ?? null);

        $hasLunarDayMonth = ($dlMonth !== null && $dlDay !== null && $dlMonth >= 1 && $dlMonth <= 12 && $dlDay >= 1 && $dlDay <= 30);
        $hasSolarDayMonth = ($dMonth !== null && $dDay !== null && $dMonth >= 1 && $dMonth <= 12 && $dDay >= 1 && $dDay <= 31);

        if (!$hasLunarDayMonth && !$hasSolarDayMonth) {
            return [
                'items'   => [],
                'unknown' => [
                    'person_id'  => $id,
                    'name'       => $name,
                    'gender'     => $gender,
                    'generation' => $generation,
                    'is_in_law'  => $isInLaw,
                    'death_year' => $dYear ?? $dlYear,
                ],
            ];
        }

        // 1. Xác định ngày mất Dương lịch đầy đủ (nếu có hoặc đổi được từ Âm lịch đủ năm).
        $deathSolar = null;
        if ($dYear !== null && $hasSolarDayMonth && LunarCalendar::isValidSolarDate($dYear, $dMonth, $dDay)) {
            $deathSolar = ['year' => $dYear, 'month' => $dMonth, 'day' => $dDay];
        }

        $lunarOfSolar = $deathSolar !== null
            ? LunarCalendar::solarToLunar($deathSolar['year'], $deathSolar['month'], $deathSolar['day'])
            : null;

        if ($deathSolar === null && $dlYear !== null && $hasLunarDayMonth) {
            // GP-14 C10: Schema bảng wp_gp_persons chưa có cột cờ death_lunar_leap riêng;
            // khi chỉ có ngày âm không kèm ngày dương, mặc định leap=false (cờ nhuận chỉ suy ra được khi có đủ ngày dương).
            $converted = LunarCalendar::lunarToSolar($dlYear, $dlMonth, $dlDay, false);
            if ($converted !== null) {
                $deathSolar = $converted;
            }
        }

        // 2. Xác định ngày mất Âm lịch + năm Âm lịch mất + cờ tháng nhuận.
        $lYear       = null;
        $lMonth      = 0;
        $lDay        = 0;
        $lLeap       = false;
        $approximate = false;

        if ($hasLunarDayMonth) {
            $lMonth = $dlMonth;
            $lDay   = $dlDay;
            $lYear  = $dlYear ?? ($lunarOfSolar['year'] ?? null);
            $lLeap  = $lunarOfSolar !== null
                && $lunarOfSolar['leap']
                && $lunarOfSolar['month'] === $lMonth
                && $lunarOfSolar['day'] === $lDay;
        } else {
            $approximate = ($dYear === null);
            $converted   = $lunarOfSolar ?? LunarCalendar::solarToLunar($solarYear, (int) $dMonth, (int) $dDay);
            if ($converted === null) {
                return [
                    'items'   => [],
                    'unknown' => [
                        'person_id'  => $id,
                        'name'       => $name,
                        'gender'     => $gender,
                        'generation' => $generation,
                        'is_in_law'  => $isInLaw,
                        'death_year' => $dYear ?? $dlYear,
                    ],
                ];
            }
            $lMonth = $converted['month'];
            $lDay   = $converted['day'];
            $lYear  = $lunarOfSolar !== null ? $lunarOfSolar['year'] : null;
            $lLeap  = $lunarOfSolar !== null ? $lunarOfSolar['leap'] : false;
        }

        $originDeath = [
            'solar'       => $deathSolar,
            'solar_month' => $dMonth,
            'solar_day'   => $dDay,
            'solar_year'  => $dYear,
            'lunar_day'   => $lDay,
            'lunar_month' => $lMonth,
            'lunar_year'  => $lYear,
            'lunar_leap'  => $lLeap,
            'approximate' => $approximate,
        ];

        $items = [];

        // 3. Mốc 49 ngày (+48) và 100 ngày (+99) — chỉ khi có đủ ngày/tháng/năm mất DL.
        if ($deathSolar !== null) {
            $deathDt = DateTimeImmutable::createFromFormat(
                '!Y-n-j',
                sprintf('%04d-%d-%d', $deathSolar['year'], $deathSolar['month'], $deathSolar['day']),
                $tz
            );
            if ($deathDt instanceof DateTimeImmutable) {
                $milestones = [
                    self::TYPE_DAY_49  => 48,
                    self::TYPE_DAY_100 => 99,
                ];
                foreach ($milestones as $type => $addDays) {
                    $dt = $deathDt->add(new DateInterval('P' . $addDays . 'D'));
                    if ((int) $dt->format('Y') !== $solarYear) {
                        continue;
                    }
                    $sY    = (int) $dt->format('Y');
                    $sM    = (int) $dt->format('n');
                    $sD    = (int) $dt->format('j');
                    $lunar = LunarCalendar::solarToLunar($sY, $sM, $sD);
                    if ($lunar === null) {
                        continue;
                    }

                    $items[] = [
                        'person_id'       => $id,
                        'name'            => $name,
                        'gender'          => $gender,
                        'generation'      => $generation,
                        'is_in_law'       => $isInLaw,
                        'type'            => $type,
                        'n'               => null,
                        'solar_date'      => $dt->format('Y-m-d'),
                        'solar_year'      => $sY,
                        'solar_month'     => $sM,
                        'solar_day'       => $sD,
                        'weekday'         => self::formatWeekday($dt),
                        'lunar_day'       => $lunar['day'],
                        'lunar_month'     => $lunar['month'],
                        'lunar_year'      => $lunar['year'],
                        'lunar_leap'      => $lunar['leap'],
                        'lunar_year_name' => LunarCalendar::lunarYearName($lunar['year']),
                        'origin_death'    => $originDeath,
                        'approximate'     => false,
                        'location'        => null,
                        'content'         => null,
                    ];
                }
            }
        }

        // 4. Giỗ âm lịch: kiểm tra năm Âm lịch Y-1 và Y, giữ mốc có ngày DL nằm trong năm Y.
        foreach ([$solarYear - 1, $solarYear] as $ly) {
            if ($lYear !== null && $ly <= $lYear) {
                continue;
            }
            $solar = LunarCalendar::lunarAnniversaryInYear($ly, $lMonth, $lDay, $lLeap);
            if ($solar === null || $solar['year'] !== $solarYear) {
                continue;
            }

            $dt = DateTimeImmutable::createFromFormat(
                '!Y-n-j',
                sprintf('%04d-%d-%d', $solar['year'], $solar['month'], $solar['day']),
                $tz
            );
            if (!$dt instanceof DateTimeImmutable) {
                continue;
            }

            $observedLunar = LunarCalendar::solarToLunar($solar['year'], $solar['month'], $solar['day']);
            $n             = $lYear !== null ? ($ly - $lYear) : null;
            if ($n === 1) {
                $type = self::TYPE_GIO_DAU;
            } elseif ($n === 2) {
                $type = self::TYPE_GIO_HET;
            } else {
                $type = self::TYPE_GIO_THUONG;
            }

            $items[] = [
                'person_id'       => $id,
                'name'            => $name,
                'gender'          => $gender,
                'generation'      => $generation,
                'is_in_law'       => $isInLaw,
                'type'            => $type,
                'n'               => $n,
                'solar_date'      => $dt->format('Y-m-d'),
                'solar_year'      => $solar['year'],
                'solar_month'     => $solar['month'],
                'solar_day'       => $solar['day'],
                'weekday'         => self::formatWeekday($dt),
                'lunar_day'       => $observedLunar !== null ? $observedLunar['day'] : $lDay,
                'lunar_month'     => $observedLunar !== null ? $observedLunar['month'] : $lMonth,
                'lunar_year'      => $ly,
                'lunar_leap'      => $observedLunar !== null ? $observedLunar['leap'] : false,
                'lunar_year_name' => LunarCalendar::lunarYearName($ly),
                'origin_death'    => $originDeath,
                'approximate'     => $approximate,
                'location'        => null,
                'content'         => null,
            ];
        }

        return [
            'items'   => $items,
            'unknown' => null,
        ];
    }

    /**
     * Danh sách ID dâu/rể có quan hệ hôn nhân đã ly hôn (và không còn cuộc hôn nhân nào khác
     * đang chung sống hoặc goá) — bị loại khỏi lịch giỗ chung khi cài đặt mặc định tắt.
     *
     * @param array<int, array<string, mixed>> $persons
     * @param array<int, array<string, mixed>> $relationships
     * @return array<string, true>
     */
    public static function excludedDivorcedInLawIds(array $persons, array $relationships): array
    {
        $hasDivorced = [];
        $hasActive   = [];

        foreach ($relationships as $rel) {
            if ((string) ($rel['type'] ?? '') !== 'marriage') {
                continue;
            }
            $status = (string) ($rel['status'] ?? 'active');
            $pa     = (string) ($rel['person_a'] ?? '');
            $pb     = (string) ($rel['person_b'] ?? '');
            if ($status === 'divorced' || $status === 'former') {
                if ($pa !== '') {
                    $hasDivorced[$pa] = true;
                }
                if ($pb !== '') {
                    $hasDivorced[$pb] = true;
                }
            } else {
                if ($pa !== '') {
                    $hasActive[$pa] = true;
                }
                if ($pb !== '') {
                    $hasActive[$pb] = true;
                }
            }
        }

        $excluded = [];
        foreach ($persons as $p) {
            $pid = (string) ($p['id'] ?? '');
            if ($pid === '' || empty($p['is_in_law'])) {
                continue;
            }
            if (isset($hasDivorced[$pid]) && !isset($hasActive[$pid])) {
                $excluded[$pid] = true;
            }
        }

        return $excluded;
    }

    /**
     * Xoá cache lịch giỗ của phiên bản dữ liệu hiện tại cho các năm lân cận.
     */
    public static function flushCache(): void
    {
        $ver  = DataVersion::get();
        $year = self::currentVnYear();
        for ($y = $year - 2; $y <= $year + 2; $y++) {
            delete_transient(self::TRANSIENT_PREFIX . $ver . '_' . $y);
            delete_transient(self::TRANSIENT_PREFIX . $ver . '_' . $y . '_d0');
            delete_transient(self::TRANSIENT_PREFIX . $ver . '_' . $y . '_d1');
        }
    }

    public static function currentVnYear(): int
    {
        return (int) (new DateTimeImmutable('now', self::vnTimeZone()))->format('Y');
    }

    public static function todayVnIso(): string
    {
        return (new DateTimeImmutable('now', self::vnTimeZone()))->format('Y-m-d');
    }

    public static function vnTimeZone(): DateTimeZone
    {
        return new DateTimeZone('Asia/Ho_Chi_Minh');
    }

    /**
     * @return array{items: array<int, array<string, mixed>>, unknown: array<int, array<string, mixed>>}
     */
    private static function getCachedPersonMilestones(int $solarYear): array
    {
        $includeDivorced = !empty(SettingsRepository::get()['include_divorced_in_death_calendar']);
        $cacheKey        = self::TRANSIENT_PREFIX . DataVersion::get() . '_' . $solarYear . ($includeDivorced ? '_d1' : '_d0');
        $cached          = get_transient($cacheKey);
        if (
            is_array($cached)
            && isset($cached['items'], $cached['unknown'])
            && is_array($cached['items'])
            && is_array($cached['unknown'])
        ) {
            return $cached;
        }

        $rows        = PersonRepository::findDeceasedForCalendar();
        $excludedIds = $includeDivorced
            ? []
            : self::excludedDivorcedInLawIds($rows, RelationshipRepository::findAll());
        $items       = [];
        $unknown     = [];

        foreach ($rows as $row) {
            $pid = (string) ($row['id'] ?? '');
            if ($pid !== '' && isset($excludedIds[$pid])) {
                continue;
            }
            $res = self::computePersonForYear($row, $solarYear);
            foreach ($res['items'] as $item) {
                $items[] = $item;
            }
            if ($res['unknown'] !== null) {
                $unknown[] = $res['unknown'];
            }
        }

        $data = [
            'items'   => $items,
            'unknown' => $unknown,
        ];

        set_transient($cacheKey, $data, 12 * HOUR_IN_SECONDS);

        return $data;
    }

    /**
     * Gộp sự kiện dòng họ từ wp_gp_events vào năm Dương lịch $solarYear.
     *
     * @return array<int, array<string, mixed>>
     */
    private static function computeCustomEventsForYear(int $solarYear): array
    {
        $events = EventRepository::findAll();
        if ($events === []) {
            return [];
        }

        $tz    = self::vnTimeZone();
        $items = [];

        foreach ($events as $ev) {
            $rawDate = (string) ($ev['event_date'] ?? '');
            if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $rawDate, $m)) {
                continue;
            }
            $origY = (int) $m[1];
            $origM = (int) $m[2];
            $origD = (int) $m[3];
            if (!LunarCalendar::isValidSolarDate($origY, $origM, $origD)) {
                continue;
            }

            $recurrence = (string) ($ev['recurrence'] ?? 'none');
            $occurrences = [];

            if ($recurrence === 'yearly_lunar') {
                $origLunar = LunarCalendar::solarToLunar($origY, $origM, $origD);
                if ($origLunar === null) {
                    continue;
                }
                foreach ([$solarYear - 1, $solarYear] as $ly) {
                    if ($ly < $origLunar['year']) {
                        continue;
                    }
                    $solar = LunarCalendar::lunarAnniversaryInYear(
                        $ly,
                        $origLunar['month'],
                        $origLunar['day'],
                        $origLunar['leap']
                    );
                    if ($solar === null || $solar['year'] !== $solarYear) {
                        continue;
                    }
                    $iso = sprintf('%04d-%02d-%02d', $solar['year'], $solar['month'], $solar['day']);
                    if ($iso < $rawDate) {
                        continue;
                    }
                    $occurrences[] = $solar;
                }
            } elseif ($recurrence === 'yearly_solar') {
                if ($solarYear < $origY) {
                    continue;
                }
                $lastDay = (int) gmdate('t', gmmktime(0, 0, 0, $origM, 1, $solarYear));
                $day     = min($origD, $lastDay);
                $occurrences[] = ['year' => $solarYear, 'month' => $origM, 'day' => $day];
            } else {
                if ($origY === $solarYear) {
                    $occurrences[] = ['year' => $origY, 'month' => $origM, 'day' => $origD];
                }
            }

            foreach ($occurrences as $occ) {
                $dt = DateTimeImmutable::createFromFormat(
                    '!Y-n-j',
                    sprintf('%04d-%d-%d', $occ['year'], $occ['month'], $occ['day']),
                    $tz
                );
                if (!$dt instanceof DateTimeImmutable) {
                    continue;
                }
                $lunar = LunarCalendar::solarToLunar($occ['year'], $occ['month'], $occ['day']);
                if ($lunar === null) {
                    continue;
                }

                $items[] = [
                    'person_id'       => null,
                    'event_id'        => (string) ($ev['id'] ?? ''),
                    'name'            => (string) ($ev['name'] ?? ''),
                    'gender'          => null,
                    'generation'      => null,
                    'is_in_law'       => false,
                    'type'            => self::TYPE_CUSTOM_EVENT,
                    'n'               => null,
                    'solar_date'      => $dt->format('Y-m-d'),
                    'solar_year'      => $occ['year'],
                    'solar_month'     => $occ['month'],
                    'solar_day'       => $occ['day'],
                    'weekday'         => self::formatWeekday($dt),
                    'lunar_day'       => $lunar['day'],
                    'lunar_month'     => $lunar['month'],
                    'lunar_year'      => $lunar['year'],
                    'lunar_leap'      => $lunar['leap'],
                    'lunar_year_name' => LunarCalendar::lunarYearName($lunar['year']),
                    'origin_death'    => null,
                    'approximate'     => false,
                    'location'        => $ev['location'] ?? null,
                    'content'         => $ev['content'] ?? null,
                ];
            }
        }

        return $items;
    }

    /**
     * Lấy tên thứ theo locale WordPress (wp_date('l')).
     */
    private static function formatWeekday(DateTimeImmutable $dt): string
    {
        $ts      = $dt->setTime(12, 0, 0)->getTimestamp();
        $weekday = wp_date('l', $ts, self::vnTimeZone());
        return is_string($weekday) ? $weekday : '';
    }

    /**
     * @param mixed $val
     */
    private static function toNullableInt($val): ?int
    {
        if ($val === null || $val === '') {
            return null;
        }
        return (int) $val;
    }
}
