<?php
/**
 * Bộ đổi lịch âm dương Việt Nam (múi giờ UTC+7).
 *
 * Thuật toán thiên văn: Hồ Ngọc Đức (https://www.informatik.uni-leipzig.de/~duc/amlich/).
 * Port 1:1 từ resources/scripts/giapha/src/utils/lunar-vn.ts và utils/lunarCalendar.ts
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

if (!defined('ABSPATH')) {
    exit;
}

final class LunarCalendar
{
    public const VN_TIME_ZONE   = 7;
    private const NEW_MOON_EPOCH = 2415021.076998695;
    private const SYNODIC_MONTH  = 29.530588853;

    private const THIEN_CAN = [
        'Giáp',
        'Ất',
        'Bính',
        'Đinh',
        'Mậu',
        'Kỷ',
        'Canh',
        'Tân',
        'Nhâm',
        'Quý',
    ];

    private const DIA_CHI = [
        'Tý',
        'Sửu',
        'Dần',
        'Mão',
        'Thìn',
        'Tỵ',
        'Ngọ',
        'Mùi',
        'Thân',
        'Dậu',
        'Tuất',
        'Hợi',
    ];

    /**
     * Số ngày Julius của ngày Dương lịch (Gregorian, hoặc Julian trước 1582-10-15).
     */
    public static function jdFromDate(int $dd, int $mm, int $yy): int
    {
        $a  = (int) floor((14 - $mm) / 12);
        $y  = $yy + 4800 - $a;
        $m  = $mm + 12 * $a - 3;
        $jd = $dd
            + (int) floor((153 * $m + 2) / 5)
            + 365 * $y
            + (int) floor($y / 4)
            - (int) floor($y / 100)
            + (int) floor($y / 400)
            - 32045;

        if ($jd < 2299161) {
            $jd = $dd
                + (int) floor((153 * $m + 2) / 5)
                + 365 * $y
                + (int) floor($y / 4)
                - 32083;
        }

        return $jd;
    }

    /**
     * Đổi số ngày Julius sang [day, month, year].
     *
     * @return array{0: int, 1: int, 2: int}
     */
    public static function jdToDate(int $jd): array
    {
        if ($jd > 2299160) {
            $a = $jd + 32044;
            $b = (int) floor((4 * $a + 3) / 146097);
            $c = $a - (int) floor(($b * 146097) / 4);
        } else {
            $b = 0;
            $c = $jd + 32082;
        }

        $d     = (int) floor((4 * $c + 3) / 1461);
        $e     = $c - (int) floor((1461 * $d) / 4);
        $m     = (int) floor((5 * $e + 2) / 153);
        $day   = $e - (int) floor((153 * $m + 2) / 5) + 1;
        $month = $m + 3 - 12 * (int) floor($m / 10);
        $year  = $b * 100 + $d - 4800 + (int) floor($m / 10);

        return [$day, $month, $year];
    }

    /**
     * Số ngày Julius (thực, UTC) của điểm sóc thứ k kể từ 1900-01-01.
     */
    private static function newMoon(int $k): float
    {
        $dr  = M_PI / 180.0;
        $t   = $k / 1236.85;
        $t2  = $t * $t;
        $t3  = $t2 * $t;
        $jd1 = 2415020.75933 + 29.53058868 * $k + 0.0001178 * $t2 - 0.000000155 * $t3;
        $jd1 += 0.00033 * sin((166.56 + 132.87 * $t - 0.009173 * $t2) * $dr);

        $m   = 359.2242 + 29.10535608 * $k - 0.0000333 * $t2 - 0.00000347 * $t3;
        $mpr = 306.0253 + 385.81691806 * $k + 0.0107306 * $t2 + 0.00001236 * $t3;
        $f   = 21.2964 + 390.67050646 * $k - 0.0016528 * $t2 - 0.00000239 * $t3;

        $c1 = (0.1734 - 0.000393 * $t) * sin($m * $dr) + 0.0021 * sin(2 * $dr * $m);
        $c1 = $c1 - 0.4068 * sin($mpr * $dr) + 0.0161 * sin($dr * 2 * $mpr);
        $c1 = $c1 - 0.0004 * sin($dr * 3 * $mpr);
        $c1 = $c1 + 0.0104 * sin($dr * 2 * $f) - 0.0051 * sin($dr * ($m + $mpr));
        $c1 = $c1 - 0.0074 * sin($dr * ($m - $mpr)) + 0.0004 * sin($dr * (2 * $f + $m));
        $c1 = $c1 - 0.0004 * sin($dr * (2 * $f - $m)) - 0.0006 * sin($dr * (2 * $f + $mpr));
        $c1 = $c1 + 0.001 * sin($dr * (2 * $f - $mpr)) + 0.0005 * sin($dr * (2 * $mpr + $m));

        $deltaT = $t < -11
            ? 0.001 + 0.000839 * $t + 0.0002261 * $t2 - 0.00000845 * $t3 - 0.000000081 * $t * $t3
            : -0.000278 + 0.000265 * $t + 0.000262 * $t2;

        return $jd1 + $c1 - $deltaT;
    }

    /**
     * Số ngày Julius địa phương chứa điểm sóc thứ k.
     */
    public static function getNewMoonDay(int $k, int $timeZone = self::VN_TIME_ZONE): int
    {
        return (int) floor(self::newMoon($k) + 0.5 + $timeZone / 24.0);
    }

    /**
     * Kinh độ Mặt Trời (radian trong [0, 2π)) tại thời điểm Julius UTC.
     */
    private static function sunLongitude(float $jdn): float
    {
        $dr = M_PI / 180.0;
        $t  = ($jdn - 2451545.0) / 36525.0;
        $t2 = $t * $t;
        $m  = 357.5291 + 35999.0503 * $t - 0.0001559 * $t2 - 0.00000048 * $t * $t2;
        $l0 = 280.46645 + 36000.76983 * $t + 0.0003032 * $t2;
        $dl = (1.9146 - 0.004817 * $t - 0.000014 * $t2) * sin($dr * $m);
        $dl += (0.019993 - 0.000101 * $t) * sin($dr * 2 * $m) + 0.00029 * sin($dr * 3 * $m);
        $l  = ($l0 + $dl) * $dr;
        $l  = $l - M_PI * 2.0 * floor($l / (M_PI * 2.0));

        return $l;
    }

    /**
     * Cung trung khí (0–11, mỗi cung 30°) tại 00:00 giờ địa phương của ngày $dayNumber.
     */
    public static function getSunLongitude(int $dayNumber, int $timeZone = self::VN_TIME_ZONE): int
    {
        return (int) floor((self::sunLongitude($dayNumber - 0.5 - $timeZone / 24.0) / M_PI) * 6.0);
    }

    /**
     * Ngày đầu tháng 11 Âm lịch của năm $yy.
     */
    public static function getLunarMonth11(int $yy, int $timeZone = self::VN_TIME_ZONE): int
    {
        $off = self::jdFromDate(31, 12, $yy) - 2415021;
        $k   = (int) floor($off / self::SYNODIC_MONTH);
        $nm  = self::getNewMoonDay($k, $timeZone);
        if (self::getSunLongitude($nm, $timeZone) >= 9) {
            $nm = self::getNewMoonDay($k - 1, $timeZone);
        }
        return $nm;
    }

    /**
     * Độ lệch tháng nhuận sau tháng 11 bắt đầu tại $a11.
     */
    public static function getLeapMonthOffset(int $a11, int $timeZone = self::VN_TIME_ZONE): int
    {
        $k   = (int) floor(($a11 - self::NEW_MOON_EPOCH) / self::SYNODIC_MONTH + 0.5);
        $i   = 1;
        $arc = self::getSunLongitude(self::getNewMoonDay($k + $i, $timeZone), $timeZone);
        do {
            $last = $arc;
            $i++;
            $arc = self::getSunLongitude(self::getNewMoonDay($k + $i, $timeZone), $timeZone);
        } while ($arc !== $last && $i < 14);

        return $i - 1;
    }

    /**
     * Đổi ngày Dương lịch sang Âm lịch (khớp convertSolar2Lunar trong lunar-vn.ts).
     *
     * @return array{day: int, month: int, year: int, leap: bool}
     */
    public static function convertSolar2Lunar(int $dd, int $mm, int $yy, int $timeZone = self::VN_TIME_ZONE): array
    {
        $dayNumber  = self::jdFromDate($dd, $mm, $yy);
        $k          = (int) floor(($dayNumber - self::NEW_MOON_EPOCH) / self::SYNODIC_MONTH);
        $monthStart = self::getNewMoonDay($k + 1, $timeZone);
        for ($i = $k; $monthStart > $dayNumber; $i--) {
            $monthStart = self::getNewMoonDay($i, $timeZone);
        }

        $a11 = self::getLunarMonth11($yy, $timeZone);
        $b11 = $a11;
        if ($a11 >= $monthStart) {
            $lunarYear = $yy;
            $a11       = self::getLunarMonth11($yy - 1, $timeZone);
        } else {
            $lunarYear = $yy + 1;
            $b11       = self::getLunarMonth11($yy + 1, $timeZone);
        }

        $lunarDay   = $dayNumber - $monthStart + 1;
        $diff       = (int) floor(($monthStart - $a11) / 29);
        $leap       = false;
        $lunarMonth = $diff + 11;

        if ($b11 - $a11 > 365) {
            $leapMonthDiff = self::getLeapMonthOffset($a11, $timeZone);
            if ($diff >= $leapMonthDiff) {
                $lunarMonth = $diff + 10;
                if ($diff === $leapMonthDiff) {
                    $leap = true;
                }
            }
        }

        if ($lunarMonth > 12) {
            $lunarMonth -= 12;
        }
        if ($lunarMonth >= 11 && $diff < 4) {
            $lunarYear -= 1;
        }

        return [
            'day'   => $lunarDay,
            'month' => $lunarMonth,
            'year'  => $lunarYear,
            'leap'  => $leap,
        ];
    }

    /**
     * Ngày Julius đầu tháng Âm lịch và độ dài tháng (29 hoặc 30 ngày), hoặc null nếu tháng không tồn tại.
     *
     * @return array{start: int, length: int}|null
     */
    public static function lunarMonthStart(
        int $lunarMonth,
        int $lunarYear,
        bool $leap,
        int $timeZone = self::VN_TIME_ZONE
    ): ?array {
        if ($lunarMonth < 1 || $lunarMonth > 12) {
            return null;
        }

        if ($lunarMonth < 11) {
            $a11 = self::getLunarMonth11($lunarYear - 1, $timeZone);
            $b11 = self::getLunarMonth11($lunarYear, $timeZone);
        } else {
            $a11 = self::getLunarMonth11($lunarYear, $timeZone);
            $b11 = self::getLunarMonth11($lunarYear + 1, $timeZone);
        }

        $k   = (int) floor(0.5 + ($a11 - self::NEW_MOON_EPOCH) / self::SYNODIC_MONTH);
        $off = $lunarMonth - 11;
        if ($off < 0) {
            $off += 12;
        }

        if ($b11 - $a11 > 365) {
            $leapOff   = self::getLeapMonthOffset($a11, $timeZone);
            $leapMonth = $leapOff - 2;
            if ($leapMonth <= 0) {
                $leapMonth += 12;
            }
            if ($leap && $lunarMonth !== $leapMonth) {
                return null;
            }
            if ($leap || $off >= $leapOff) {
                $off += 1;
            }
        } elseif ($leap) {
            return null;
        }

        $start = self::getNewMoonDay($k + $off, $timeZone);
        $next  = self::getNewMoonDay($k + $off + 1, $timeZone);

        return [
            'start'  => $start,
            'length' => $next - $start,
        ];
    }

    /**
     * Tháng nhuận (1–12) của năm Âm lịch, hoặc 0 nếu năm không nhuận.
     */
    public static function getLeapMonth(int $lunarYear, int $timeZone = self::VN_TIME_ZONE): int
    {
        $leapIn = static function (int $a11, int $b11) use ($timeZone): int {
            if ($b11 - $a11 <= 365) {
                return 0;
            }
            $month = self::getLeapMonthOffset($a11, $timeZone) - 2;
            return $month <= 0 ? $month + 12 : $month;
        };

        $before = $leapIn(
            self::getLunarMonth11($lunarYear - 1, $timeZone),
            self::getLunarMonth11($lunarYear, $timeZone)
        );
        if ($before >= 1 && $before <= 10) {
            return $before;
        }

        $after = $leapIn(
            self::getLunarMonth11($lunarYear, $timeZone),
            self::getLunarMonth11($lunarYear + 1, $timeZone)
        );

        return ($after === 11 || $after === 12) ? $after : 0;
    }

    /**
     * Đổi ngày Âm lịch sang [day, month, year] Dương lịch, hoặc null nếu ngày không tồn tại.
     *
     * @return array{0: int, 1: int, 2: int}|null
     */
    public static function convertLunar2Solar(
        int $lunarDay,
        int $lunarMonth,
        int $lunarYear,
        bool $leap,
        int $timeZone = self::VN_TIME_ZONE
    ): ?array {
        $month = self::lunarMonthStart($lunarMonth, $lunarYear, $leap, $timeZone);
        if ($month === null || $lunarDay < 1 || $lunarDay > $month['length']) {
            return null;
        }

        return self::jdToDate($month['start'] + $lunarDay - 1);
    }

    public static function isValidSolarDate(int $year, int $month, int $day): bool
    {
        if ($month < 1 || $month > 12 || $day < 1) {
            return false;
        }
        return checkdate($month, $day, $year);
    }

    /**
     * Đổi Dương lịch → Âm lịch (khớp solarToLunar trong utils/lunarCalendar.ts).
     *
     * @return array{day: int, month: int, year: int, leap: bool}|null
     */
    public static function solarToLunar(int $year, int $month, int $day): ?array
    {
        if (!self::isValidSolarDate($year, $month, $day)) {
            return null;
        }
        return self::convertSolar2Lunar($day, $month, $year);
    }

    /**
     * Đổi Âm lịch → Dương lịch (khớp lunarToSolar trong utils/lunarCalendar.ts).
     *
     * @return array{day: int, month: int, year: int}|null
     */
    public static function lunarToSolar(int $year, int $month, int $day, bool $leap = false): ?array
    {
        $solar = self::convertLunar2Solar($day, $month, $year, $leap);
        if ($solar === null) {
            return null;
        }
        return [
            'day'   => $solar[0],
            'month' => $solar[1],
            'year'  => $solar[2],
        ];
    }

    /**
     * Tháng nhuận (1–12) của năm Âm lịch, hoặc 0 nếu không nhuận.
     */
    public static function leapMonthOf(int $lunarYear): int
    {
        return self::getLeapMonth($lunarYear);
    }

    /**
     * Tên Can Chi của năm Âm lịch (vd 2026 → "Bính Ngọ").
     */
    public static function lunarYearName(int $lunarYear): string
    {
        $can = self::THIEN_CAN[((($lunarYear + 6) % 10) + 10) % 10];
        $chi = self::DIA_CHI[((($lunarYear + 8) % 12) + 12) % 12];
        return $can . ' ' . $chi;
    }

    /**
     * Ngày Dương lịch mà một ngày giỗ Âm lịch rơi vào trong năm Âm lịch cho trước:
     * - Ngày 30 gặp tháng thiếu (29 ngày) lùi về ngày 29 (cuối tháng).
     * - Ngày mất trong tháng nhuận giữ tháng nhuận nếu năm đó cùng tháng nhuận,
     *   ngược lại giỗ vào tháng thường cùng số.
     *
     * @return array{day: int, month: int, year: int}|null
     */
    public static function lunarAnniversaryInYear(
        int $lunarYear,
        int $month,
        int $day,
        bool $leap = false
    ): ?array {
        if ($day < 1) {
            return null;
        }
        $useLeap   = $leap && self::leapMonthOf($lunarYear) === $month;
        $monthInfo = self::lunarMonthStart($month, $lunarYear, $useLeap);
        if ($monthInfo === null) {
            return null;
        }
        $observedDay = min($day, $monthInfo['length']);
        return self::lunarToSolar($lunarYear, $month, $observedDay, $useLeap);
    }
}
