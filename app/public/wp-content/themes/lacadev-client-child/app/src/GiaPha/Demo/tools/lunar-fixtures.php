<?php
/**
 * Sinh fixture kiểm khớp thuật toán âm lịch PHP ↔ TypeScript.
 *
 * Chạy bằng WP-CLI:
 *   wp eval-file app/public/wp-content/themes/lacadev-client-child/app/src/GiaPha/Demo/tools/lunar-fixtures.php
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

use App\GiaPha\Services\DeathAnniversaryService;
use App\GiaPha\Services\LunarCalendar;

if (!defined('ABSPATH')) {
    fwrite(STDERR, "Script này phải chạy qua `wp eval-file`.\n");
    exit(1);
}

$solarSamples = [];

// 1. Mùng 1 và 15 của mọi tháng trải đều 1900–2100 (bước 4 năm → 51 * 24 = 1224 mẫu).
for ($y = 1900; $y <= 2100; $y += 4) {
    for ($m = 1; $m <= 12; $m++) {
        foreach ([1, 15] as $d) {
            $lunar = LunarCalendar::solarToLunar($y, $m, $d);
            $solarSamples[] = [
                'solar' => [$y, $m, $d],
                'lunar' => $lunar,
            ];
        }
    }
}

// 2. Toàn bộ các ngày trong 2025, 2026, 2027 (1095 mẫu).
$tz  = new DateTimeZone('UTC');
$cur = new DateTimeImmutable('2025-01-01', $tz);
$end = new DateTimeImmutable('2027-12-31', $tz);
while ($cur <= $end) {
    $y     = (int) $cur->format('Y');
    $m     = (int) $cur->format('n');
    $d     = (int) $cur->format('j');
    $lunar = LunarCalendar::solarToLunar($y, $m, $d);
    $solarSamples[] = [
        'solar' => [$y, $m, $d],
        'lunar' => $lunar,
    ];
    $cur = $cur->add(new DateInterval('P1D'));
}

// 3. ≥ 200 bộ (lunarYear, month, day, leap) → lunarAnniversaryInYear.
$anniversarySamples = [];

// 3a. Các tháng nhuận đặc biệt (2023 nhuận 2, 2025 nhuận 6, 2028 nhuận 5, 2031 nhuận 3, 2033 nhuận 11)
//     kiểm tra cả năm có nhuận lẫn năm không nhuận, cả ngày 1, 15, 29, 30.
$leapCases = [
    [2023, 2, true],
    [2024, 2, true],
    [2025, 6, true],
    [2026, 6, true],
    [2027, 6, true],
    [2028, 5, true],
    [2029, 5, true],
    [2031, 3, true],
    [2032, 3, true],
    [2033, 11, true],
    [2034, 11, true],
];
foreach ($leapCases as [$ly, $lm, $leap]) {
    foreach ([1, 15, 29, 30] as $ld) {
        $anniversarySamples[] = [
            'input' => [$ly, $lm, $ld, $leap],
            'solar' => LunarCalendar::lunarAnniversaryInYear($ly, $lm, $ld, $leap),
        ];
    }
}

// 3b. Ngày 30 ở tất cả 12 tháng trong 2024–2030 (84 mẫu) để kiểm tra tháng thiếu lùi về 29.
for ($ly = 2024; $ly <= 2030; $ly++) {
    for ($lm = 1; $lm <= 12; $lm++) {
        $anniversarySamples[] = [
            'input' => [$ly, $lm, 30, false],
            'solar' => LunarCalendar::lunarAnniversaryInYear($ly, $lm, 30, false),
        ];
    }
}

// 3c. Trải rộng các năm 1950–2050, đủ 12 tháng và các ngày 1, 10, 15, 21, 29 (150 mẫu).
$yearsWide = [1950, 1960, 1972, 1985, 1995, 2000, 2010, 2020, 2025, 2026, 2027, 2035, 2040, 2045, 2050];
$daysWide  = [1, 10, 15, 21, 29];
foreach ($yearsWide as $idx => $ly) {
    foreach ($daysWide as $dIdx => $ld) {
        $lm1 = (($idx + $dIdx) % 12) + 1;
        $lm2 = (($idx + $dIdx + 6) % 12) + 1;
        foreach ([$lm1, $lm2] as $lm) {
            $anniversarySamples[] = [
                'input' => [$ly, $lm, $ld, false],
                'solar' => LunarCalendar::lunarAnniversaryInYear($ly, $lm, $ld, false),
            ];
        }
    }
}

// 4. Can Chi năm 1900–2100.
$yearNameSamples = [];
for ($ly = 1900; $ly <= 2100; $ly++) {
    $yearNameSamples[] = [
        'year' => $ly,
        'name' => LunarCalendar::lunarYearName($ly),
    ];
}

// 5. Ví dụ người dùng: mất 12/10/2025 Dương lịch.
$exampleDeathLunar = LunarCalendar::solarToLunar(2025, 10, 12);
$examplePerson = [
    'id'                => '00000000-0000-4000-8000-000000000999',
    'full_name'         => 'Ông A (ví dụ)',
    'gender'            => 'male',
    'generation'        => 3,
    'is_in_law'         => false,
    'death_year'        => 2025,
    'death_month'       => 10,
    'death_day'         => 12,
    'death_lunar_year'  => $exampleDeathLunar['year'],
    'death_lunar_month' => $exampleDeathLunar['month'],
    'death_lunar_day'   => $exampleDeathLunar['day'],
];
$example2025 = DeathAnniversaryService::computePersonForYear($examplePerson, 2025);
$example2026 = DeathAnniversaryService::computePersonForYear($examplePerson, 2026);

$payload = [
    'generated_at'          => gmdate('Y-m-d\TH:i:s\Z'),
    'counts'                => [
        'solarToLunar'          => count($solarSamples),
        'lunarAnniversaryInYear' => count($anniversarySamples),
        'lunarYearName'         => count($yearNameSamples),
    ],
    'solarToLunar'          => $solarSamples,
    'lunarAnniversaryInYear' => $anniversarySamples,
    'lunarYearName'         => $yearNameSamples,
    'userExample'           => [
        'deathSolar' => [2025, 10, 12],
        'deathLunar' => $exampleDeathLunar,
        'year2025'   => $example2025['items'],
        'year2026'   => $example2026['items'],
    ],
];

$outPath = CHILD_RESOURCES_DIR . 'scripts/giapha/src/utils/__fixtures__/lunar-php.json';
wp_mkdir_p(dirname($outPath));
file_put_contents($outPath, wp_json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\n");

echo wp_json_encode([
    'out'         => $outPath,
    'counts'      => $payload['counts'],
    'userExample' => $payload['userExample'],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . "\n";
