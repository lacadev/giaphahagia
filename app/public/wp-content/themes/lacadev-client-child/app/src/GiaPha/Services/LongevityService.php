<?php
/**
 * Tính tuổi âm (tuổi mụ), mốc mừng thọ và danh sách các cụ cao niên phía PHP (GP-11 D).
 * Khớp 1:1 với utils/longevity.ts trên frontend.
 *
 * Công thức tuổi âm (tuổi mụ):
 *   tuổi âm = năm âm lịch đích - năm âm lịch sinh + 1
 *   - Nếu có đủ ngày/tháng/năm sinh dương lịch: đổi sang năm âm lịch sinh bằng LunarCalendar::solarToLunar().
 *   - Nếu chỉ có năm sinh: lấy birth_year làm năm âm lịch sinh và gắn cờ `estimated = true`.
 *   - Loại trừ người > 105 tuổi mà chưa `status_confirmed` (chuyển sang bảng "Thông tin còn thiếu").
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\SettingsRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class LongevityService
{
    public const MAX_UNCONFIRMED_AGE = 105;

    /**
     * Kiểm tra người có đã mất hay không (khớp 1:1 với `isPersonDeceased` / `isEffectivelyDeceased` phía TS — GP-14 C6).
     *
     * @param array<string, mixed> $person
     */
    public static function isEffectivelyDeceased(array $person): bool
    {
        if (!empty($person['is_deceased'])) {
            return true;
        }
        foreach (['death_year', 'death_month', 'death_day', 'death_lunar_year', 'death_lunar_month', 'death_lunar_day'] as $k) {
            if (isset($person[$k]) && is_numeric($person[$k]) && (int) $person[$k] > 0) {
                return true;
            }
        }
        return false;
    }

    /**
     * Trích xuất thông tin năm/ngày sinh âm lịch cho người còn sống có năm sinh.
     *
     * @param array<string, mixed> $person
     * @return array{
     *   birth_lunar_year: int,
     *   birth_lunar_month: ?int,
     *   birth_lunar_day: ?int,
     *   birth_lunar_leap: bool,
     *   estimated: bool,
     *   can_chi: string
     * }|null
     */
    public static function extractBirthLunar(array $person): ?array
    {
        if (self::isEffectivelyDeceased($person)) {
            return null;
        }
        $by = isset($person['birth_year']) && is_numeric($person['birth_year']) ? (int) $person['birth_year'] : 0;
        if ($by <= 0) {
            return null;
        }
        $bm = isset($person['birth_month']) && is_numeric($person['birth_month']) ? (int) $person['birth_month'] : 0;
        $bd = isset($person['birth_day']) && is_numeric($person['birth_day']) ? (int) $person['birth_day'] : 0;

        if ($bm >= 1 && $bm <= 12 && $bd >= 1 && $bd <= 31 && LunarCalendar::isValidSolarDate($by, $bm, $bd)) {
            $lunar = LunarCalendar::solarToLunar($by, $bm, $bd);
            if ($lunar !== null) {
                $ly = (int) $lunar['year'];
                return [
                    'birth_lunar_year'  => $ly,
                    'birth_lunar_month' => (int) $lunar['month'],
                    'birth_lunar_day'   => (int) $lunar['day'],
                    'birth_lunar_leap'  => !empty($lunar['leap']),
                    'estimated'         => false,
                    'can_chi'           => LunarCalendar::lunarYearName($ly),
                ];
            }
        }

        return [
            'birth_lunar_year'  => $by,
            'birth_lunar_month' => null,
            'birth_lunar_day'   => null,
            'birth_lunar_leap'  => false,
            'estimated'         => true,
            'can_chi'           => LunarCalendar::lunarYearName($by),
        ];
    }

    public static function lunarAge(int $birthLunarYear, int $targetLunarYear): int
    {
        return $targetLunarYear - $birthLunarYear + 1;
    }

    /**
     * Danh sách người tròn mốc mừng thọ trong 1 năm âm lịch cụ thể.
     *
     * @param array<int, array<string, mixed>>|null $persons
     * @param array<string, mixed>|null             $settings
     * @return array<int, array<string, mixed>>
     */
    public static function milestonesForLunarYear(
        int $targetLunarYear,
        ?array $persons = null,
        ?array $settings = null
    ): array {
        $settings   = $settings ?? SettingsRepository::get();
        $milestones = array_map('intval', (array) ($settings['longevity_milestones'] ?? [70, 80, 90, 100]));
        $persons    = $persons ?? PersonRepository::findAll();

        $result = [];
        foreach ($persons as $p) {
            $birth = self::extractBirthLunar($p);
            if ($birth === null) {
                continue;
            }
            $age = self::lunarAge($birth['birth_lunar_year'], $targetLunarYear);
            if ($age > self::MAX_UNCONFIRMED_AGE && empty($p['status_confirmed'])) {
                continue;
            }
            if (!in_array($age, $milestones, true)) {
                continue;
            }
            $result[] = [
                'person_id'         => (string) ($p['id'] ?? ''),
                'full_name'         => (string) ($p['full_name'] ?? ''),
                'generation'        => isset($p['generation']) && $p['generation'] !== null ? (int) $p['generation'] : null,
                'birth_year'        => (int) $p['birth_year'],
                'birth_lunar_year'  => $birth['birth_lunar_year'],
                'birth_lunar_month' => $birth['birth_lunar_month'],
                'birth_lunar_day'   => $birth['birth_lunar_day'],
                'birth_lunar_leap'  => $birth['birth_lunar_leap'],
                'estimated'         => $birth['estimated'],
                'can_chi'           => $birth['can_chi'],
                'lunar_age'         => $age,
                'target_lunar_year' => $targetLunarYear,
            ];
        }

        usort($result, static function (array $a, array $b): int {
            if ($a['lunar_age'] !== $b['lunar_age']) {
                return $b['lunar_age'] <=> $a['lunar_age'];
            }
            return strcmp($a['full_name'], $b['full_name']);
        });

        return $result;
    }

    /**
     * Tìm những người tròn mốc mừng thọ có ngày sinh âm lịch rơi đúng sau $daysAhead ngày kể từ $todayVnIso.
     *
     * @param array<int, array<string, mixed>>|null $persons
     * @param array<string, mixed>|null             $settings
     * @return array<int, array<string, mixed>>
     */
    public static function upcomingMilestoneBirthdays(
        string $todayVnIso,
        int $daysAhead = 7,
        ?array $persons = null,
        ?array $settings = null
    ): array {
        $tz    = DeathAnniversaryService::vnTimeZone();
        $today = \DateTimeImmutable::createFromFormat('!Y-m-d', $todayVnIso, $tz);
        if (!$today instanceof \DateTimeImmutable) {
            return [];
        }
        $targetSolar = $today->modify('+' . max(0, $daysAhead) . ' days');
        $targetLunar = LunarCalendar::solarToLunar(
            (int) $targetSolar->format('Y'),
            (int) $targetSolar->format('n'),
            (int) $targetSolar->format('j')
        );
        if ($targetLunar === null) {
            return [];
        }

        $targetSolarIso  = $targetSolar->format('Y-m-d');
        $targetLunarYear = (int) $targetLunar['year'];

        $celebrants = self::milestonesForLunarYear($targetLunarYear, $persons, $settings);
        $matches    = [];
        foreach ($celebrants as $c) {
            if ($c['estimated'] || $c['birth_lunar_month'] === null || $c['birth_lunar_day'] === null) {
                continue;
            }
            // GP-14 C7: Dùng LunarCalendar::lunarAnniversaryInYear để kẹp ngày 30 ở tháng thiếu và xử lý tháng nhuận, khớp TS.
            $annivSolar = LunarCalendar::lunarAnniversaryInYear(
                $targetLunarYear,
                (int) $c['birth_lunar_month'],
                (int) $c['birth_lunar_day'],
                !empty($c['birth_lunar_leap'])
            );
            if ($annivSolar === null) {
                continue;
            }
            $annivIso = sprintf('%04d-%02d-%02d', $annivSolar['year'], $annivSolar['month'], $annivSolar['day']);
            if ($annivIso === $targetSolarIso) {
                $c['celebration_solar_date'] = $targetSolarIso;
                $matches[]                   = $c;
            }
        }
        return $matches;
    }
}
