<?php
/**
 * Sinh & gỡ dữ liệu thử tải lớn (2.000 người, 10–12 đời) vào manifest riêng `giapha_scale_manifest` (GP-08 P12).
 *
 * Tuyệt đối tách biệt với `giapha_demo_manifest` để khi chạy `wp giapha demo remove-scale --yes`
 * chỉ xoá đúng dữ liệu thử tải và trả 6 bảng chính về nguyên trạng baseline.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Demo;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\Validator;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class ScaleSeeder
{
    public const MANIFEST_OPTION = 'giapha_scale_manifest';

    private const MIDDLE_MALE   = ['Văn', 'Duy', 'Minh', 'Quang', 'Đức', 'Thành', 'Hữu', 'Xuân', 'Công', 'Tuấn'];
    private const GIVEN_MALE    = ['An', 'Bình', 'Cường', 'Dũng', 'Hải', 'Hùng', 'Khang', 'Long', 'Nam', 'Phong', 'Sơn', 'Thắng', 'Trung', 'Việt'];
    private const MIDDLE_FEMALE = ['Thị', 'Ngọc', 'Thanh', 'Thu', 'Minh', 'Phương', 'Lan', 'Hồng'];
    private const GIVEN_FEMALE  = ['Anh', 'Chi', 'Dung', 'Hà', 'Hạnh', 'Hoa', 'Hương', 'Lan', 'Linh', 'Mai', 'Nga', 'Thảo', 'Trang', 'Yến'];
    private const SURNAMES_LAW  = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];

    /**
     * Sinh $count người giả + quan hệ hợp lệ (10–12 đời), ghi vào `giapha_scale_manifest`.
     *
     * @return array{persons: int, relationships: int, generations: int, elapsed_ms: int}|WP_Error
     */
    public static function seed(int $count = 2000)
    {
        $existing = get_option(self::MANIFEST_OPTION, null);
        if (is_array($existing) && !empty($existing['persons'])) {
            return new WP_Error(
                'giapha_scale_exists',
                __('Đã có dữ liệu thử tải (giapha_scale_manifest). Hãy chạy `wp giapha demo remove-scale --yes` trước khi sinh lại.', 'laca')
            );
        }

        $target    = max(20, min(5000, $count));
        $startedAt = microtime(true);

        // Phân bổ 11 đời thành một cây cân đối gồm cả dâu/rể
        $persons       = [];
        $relationships = [];
        $byGen         = [];
        $now           = gmdate('Y-m-d H:i:s');
        $seq           = 0;

        $makePerson = static function (int $gen, string $gender, bool $isInLaw, ?int $birthOrder) use (&$seq, $now): array {
            $seq++;
            $id     = wp_generate_uuid4();
            $isMale = $gender === 'male';
            $family = $isInLaw ? self::SURNAMES_LAW[$seq % count(self::SURNAMES_LAW)] : 'Hà';
            $mid    = $isMale
                ? self::MIDDLE_MALE[$seq % count(self::MIDDLE_MALE)]
                : self::MIDDLE_FEMALE[$seq % count(self::MIDDLE_FEMALE)];
            $given  = $isMale
                ? self::GIVEN_MALE[$seq % count(self::GIVEN_MALE)]
                : self::GIVEN_FEMALE[$seq % count(self::GIVEN_FEMALE)];
            $name       = "{$family} {$mid} {$given} #{$seq}";
            $birthYear  = 1740 + ($gen - 1) * 25 + ($seq % 12);
            $isDeceased = $birthYear < 1945 ? 1 : 0;
            $deathYear  = $isDeceased ? min(2025, $birthYear + 65 + ($seq % 20)) : null;

            return [
                'id'                => $id,
                'full_name'         => $name,
                'gender'            => $gender,
                'birth_year'        => $birthYear,
                'birth_month'       => ($seq % 12) + 1,
                'birth_day'         => ($seq % 27) + 1,
                'death_year'        => $deathYear,
                'death_month'       => $isDeceased ? (($seq % 12) + 1) : null,
                'death_day'         => $isDeceased ? (($seq % 27) + 1) : null,
                'death_lunar_year'  => $deathYear,
                'death_lunar_month' => $isDeceased ? (($seq % 12) + 1) : null,
                'death_lunar_day'   => $isDeceased ? (($seq % 27) + 1) : null,
                'is_deceased'       => $isDeceased,
                'is_in_law'         => $isInLaw ? 1 : 0,
                'birth_order'       => $birthOrder,
                'generation'        => $gen,
                'search_text'       => Validator::normalizeSearchText($name, null),
                'created_at'        => $now,
                'updated_at'        => $now,
            ];
        };

        $startGen = max(1, min(99, (int) (\App\GiaPha\Models\SettingsRepository::get()['generation_start'] ?? 1)));
        // Gốc đời đầu ($startGen, 2 vợ chồng)
        $rootA                = $makePerson($startGen, 'male', false, 1);
        $rootB                = $makePerson($startGen, 'female', true, null);
        $persons[]            = $rootA;
        $persons[]            = $rootB;
        $byGen[$startGen][]   = [$rootA['id'], $rootB['id']];
        $relationships[]      = [
            'id'         => wp_generate_uuid4(),
            'type'       => 'marriage',
            'person_a'   => $rootA['id'],
            'person_b'   => $rootB['id'],
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $maxGen = $startGen + 10;
        $gen    = $startGen + 1;
        while (count($persons) < $target && $gen <= $maxGen) {
            $parentPairs = $byGen[$gen - 1] ?? [];
            if ($parentPairs === []) {
                break;
            }
            $remaining     = $target - count($persons);
            $gensLeft      = $maxGen - $gen + 1;
            $budgetThisGen = $gensLeft <= 1 ? $remaining : (int) ceil($remaining / max(1, $gensLeft - 0.5));
            $addedThisGen  = 0;

            foreach ($parentPairs as [$pA, $pB]) {
                if (count($persons) >= $target || $addedThisGen >= $budgetThisGen) {
                    break;
                }
                $numChildren = ($gen <= 4) ? 3 : 2;
                for ($c = 1; $c <= $numChildren; $c++) {
                    if (count($persons) >= $target) {
                        break;
                    }
                    $gender = ($c % 2 === 1) ? 'male' : 'female';
                    $child  = $makePerson($gen, $gender, false, $c);
                    $persons[] = $child;
                    $addedThisGen++;

                    $relationships[] = [
                        'id'         => wp_generate_uuid4(),
                        'type'       => 'biological_child',
                        'person_a'   => $pA,
                        'person_b'   => $child['id'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                    if ($pB !== null) {
                        $relationships[] = [
                            'id'         => wp_generate_uuid4(),
                            'type'       => 'biological_child',
                            'person_a'   => $pB,
                            'person_b'   => $child['id'],
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }

                    // Thêm vợ/chồng cho phần lớn con ở đời < maxGen để mở nhánh xuống đời sau
                    $spouseId = null;
                    if ($gen < $maxGen && count($persons) < $target && ($c <= 2 || $gen <= 5)) {
                        $spouse    = $makePerson($gen, $gender === 'male' ? 'female' : 'male', true, null);
                        $persons[] = $spouse;
                        $addedThisGen++;
                        $spouseId  = $spouse['id'];
                        $relationships[] = [
                            'id'         => wp_generate_uuid4(),
                            'type'       => 'marriage',
                            'person_a'   => $child['id'],
                            'person_b'   => $spouseId,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                    $byGen[$gen][] = [$child['id'], $spouseId];
                }
            }
            $gen++;
        }

        $personIds = array_column($persons, 'id');
        $relIds    = array_column($relationships, 'id');

        // Chèn theo lô 200 dòng trong 1 transaction InnoDB (không query từng dòng trong vòng lặp)
        $tx = Transaction::run(static function () use ($persons, $relationships) {
            global $wpdb;
            $pTable = Schema::personsTable();
            $rTable = Schema::relationshipsTable();

            foreach (array_chunk($persons, 200) as $chunk) {
                $rowsSql = [];
                $vals    = [];
                foreach ($chunk as $p) {
                    $rowsSql[] = '(%s,%s,%s,%d,%d,%d,' . ($p['death_year'] === null ? 'NULL' : '%d') . ',' . ($p['death_month'] === null ? 'NULL' : '%d') . ',' . ($p['death_day'] === null ? 'NULL' : '%d') . ',' . ($p['death_lunar_year'] === null ? 'NULL' : '%d') . ',' . ($p['death_lunar_month'] === null ? 'NULL' : '%d') . ',' . ($p['death_lunar_day'] === null ? 'NULL' : '%d') . ',%d,%d,' . ($p['birth_order'] === null ? 'NULL' : '%d') . ',%d,%s,%s,%s)';
                    $vals[]    = $p['id'];
                    $vals[]    = $p['full_name'];
                    $vals[]    = $p['gender'];
                    $vals[]    = $p['birth_year'];
                    $vals[]    = $p['birth_month'];
                    $vals[]    = $p['birth_day'];
                    if ($p['death_year'] !== null) {
                        $vals[] = $p['death_year'];
                    }
                    if ($p['death_month'] !== null) {
                        $vals[] = $p['death_month'];
                    }
                    if ($p['death_day'] !== null) {
                        $vals[] = $p['death_day'];
                    }
                    if ($p['death_lunar_year'] !== null) {
                        $vals[] = $p['death_lunar_year'];
                    }
                    if ($p['death_lunar_month'] !== null) {
                        $vals[] = $p['death_lunar_month'];
                    }
                    if ($p['death_lunar_day'] !== null) {
                        $vals[] = $p['death_lunar_day'];
                    }
                    $vals[] = $p['is_deceased'];
                    $vals[] = $p['is_in_law'];
                    if ($p['birth_order'] !== null) {
                        $vals[] = $p['birth_order'];
                    }
                    $vals[] = $p['generation'];
                    $vals[] = $p['search_text'];
                    $vals[] = $p['created_at'];
                    $vals[] = $p['updated_at'];
                }
                $sql = "INSERT INTO {$pTable} (id,full_name,gender,birth_year,birth_month,birth_day,death_year,death_month,death_day,death_lunar_year,death_lunar_month,death_lunar_day,is_deceased,is_in_law,birth_order,generation,search_text,created_at,updated_at) VALUES " . implode(',', $rowsSql);
                if ($wpdb->query($wpdb->prepare($sql, ...$vals)) === false) {
                    return new WP_Error('giapha_scale_insert', $wpdb->last_error ?: 'Insert persons failed');
                }
            }

            foreach (array_chunk($relationships, 200) as $chunk) {
                $rowsSql = [];
                $vals    = [];
                foreach ($chunk as $r) {
                    $rowsSql[] = '(%s,%s,%s,%s,%s,%s)';
                    $vals[]    = $r['id'];
                    $vals[]    = $r['type'];
                    $vals[]    = $r['person_a'];
                    $vals[]    = $r['person_b'];
                    $vals[]    = $r['created_at'];
                    $vals[]    = $r['updated_at'];
                }
                $sql = "INSERT INTO {$rTable} (id,type,person_a,person_b,created_at,updated_at) VALUES " . implode(',', $rowsSql);
                if ($wpdb->query($wpdb->prepare($sql, ...$vals)) === false) {
                    return new WP_Error('giapha_scale_insert', $wpdb->last_error ?: 'Insert relationships failed');
                }
            }

            DataVersion::bump();
            return true;
        });

        if ($tx instanceof WP_Error) {
            return $tx;
        }

        update_option(self::MANIFEST_OPTION, [
            'seeded_at'     => gmdate('c'),
            'persons'       => $personIds,
            'relationships' => $relIds,
        ], false);

        return [
            'persons'       => count($personIds),
            'relationships' => count($relIds),
            'generations'   => max(1, $gen - $startGen),
            'elapsed_ms'    => (int) round((microtime(true) - $startedAt) * 1000),
        ];
    }

    /**
     * Xoá đúng dữ liệu thử tải trong `giapha_scale_manifest`.
     *
     * @return array{persons: int, relationships: int}|WP_Error
     */
    public static function remove()
    {
        $manifest = get_option(self::MANIFEST_OPTION, null);
        if (!is_array($manifest) || empty($manifest['persons'])) {
            return new WP_Error('giapha_scale_empty', __('Không có dữ liệu thử tải nào trong giapha_scale_manifest.', 'laca'));
        }

        $personIds = array_values(array_filter((array) ($manifest['persons'] ?? []), 'is_string'));
        $relIds    = array_values(array_filter((array) ($manifest['relationships'] ?? []), 'is_string'));

        $res = Transaction::run(static function () use ($personIds, $relIds) {
            global $wpdb;
            $pTable = Schema::personsTable();
            $rTable = Schema::relationshipsTable();
            $delR   = 0;
            $delP   = 0;

            foreach (array_chunk($relIds, 200) as $chunk) {
                $ph   = implode(',', array_fill(0, count($chunk), '%s'));
                $delR += max(0, (int) $wpdb->query($wpdb->prepare("DELETE FROM {$rTable} WHERE id IN ({$ph})", ...$chunk)));
            }
            foreach (array_chunk($personIds, 200) as $chunk) {
                $ph   = implode(',', array_fill(0, count($chunk), '%s'));
                $delR += max(0, (int) $wpdb->query($wpdb->prepare("DELETE FROM {$rTable} WHERE person_a IN ({$ph}) OR person_b IN ({$ph})", ...array_merge($chunk, $chunk))));
                $delP += max(0, (int) $wpdb->query($wpdb->prepare("DELETE FROM {$pTable} WHERE id IN ({$ph})", ...$chunk)));
            }

            DataVersion::bump();
            return ['persons' => $delP, 'relationships' => $delR];
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        delete_option(self::MANIFEST_OPTION);
        return $res;
    }
}
