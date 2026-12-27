<?php
/**
 * Cập nhật thế hệ, thứ tự sinh và dâu/rể hàng loạt trong 1 transaction InnoDB.
 *
 * Ported from giapha-os docs/migrations/20261026120000_add_update_generations.sql
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class GenerationService
{
    public const MAX_UPDATES = 5000;

    /**
     * Mỗi phần tử chỉ cập nhật cột nào có mặt trong mảng (generation / birth_order / is_in_law).
     *
     * @param array<int, mixed> $updates
     * @return array{updated: int}|WP_Error
     */
    public static function updateBatch(array $updates)
    {
        if (empty($updates)) {
            return ['updated' => 0];
        }

        if (count($updates) > self::MAX_UPDATES) {
            return new WP_Error(
                'giapha_too_large',
                __('Số lượng cập nhật thế hệ vượt quá giới hạn cho phép.', 'laca'),
                ['status' => 413]
            );
        }

        $clean = [];
        foreach ($updates as $idx => $item) {
            if (!is_array($item)) {
                return Validator::invalid("updates.{$idx}", __('Dữ liệu cập nhật thế hệ không hợp lệ.', 'laca'));
            }

            $id = $item['id'] ?? null;
            if (!Validator::isUuid($id)) {
                return Validator::invalid("updates.{$idx}.id", __('Mã thành viên không hợp lệ.', 'laca'));
            }

            $row = ['id' => (string) $id];

            if (array_key_exists('generation', $item)) {
                $gen = Validator::validateOptionalInt($item['generation'], "updates.{$idx}.generation", -1000, 1000);
                if ($gen instanceof WP_Error) {
                    return $gen;
                }
                $row['generation'] = $gen;
            }

            if (array_key_exists('birth_order', $item)) {
                $bo = Validator::validateOptionalInt($item['birth_order'], "updates.{$idx}.birth_order", 1, 999);
                if ($bo instanceof WP_Error) {
                    return $bo;
                }
                $row['birth_order'] = $bo;
            }

            if (array_key_exists('is_in_law', $item)) {
                $row['is_in_law'] = (bool) $item['is_in_law'] ? 1 : 0;
            }

            if (count($row) > 1) {
                $clean[] = $row;
            }
        }

        if (empty($clean)) {
            return ['updated' => 0];
        }

        return Transaction::run(static function () use ($clean) {
            global $wpdb;
            $table   = Schema::personsTable();
            $now     = current_time('mysql', true);
            $updated = 0;

            foreach ($clean as $row) {
                $sets   = ['updated_at = %s'];
                $params = [$now];

                if (array_key_exists('generation', $row)) {
                    if ($row['generation'] === null) {
                        $sets[] = 'generation = NULL';
                    } else {
                        $sets[]   = 'generation = %d';
                        $params[] = (int) $row['generation'];
                    }
                }

                if (array_key_exists('birth_order', $row)) {
                    if ($row['birth_order'] === null) {
                        $sets[] = 'birth_order = NULL';
                    } else {
                        $sets[]   = 'birth_order = %d';
                        $params[] = (int) $row['birth_order'];
                    }
                }

                if (array_key_exists('is_in_law', $row)) {
                    $sets[]   = 'is_in_law = %d';
                    $params[] = (int) $row['is_in_law'];
                }

                $params[] = $row['id'];
                $setSql   = implode(', ', $sets);
                $sql      = $wpdb->prepare("UPDATE {$table} SET {$setSql} WHERE id = %s", ...$params);

                $res = $wpdb->query($sql);
                if ($res === false) {
                    if (defined('WP_DEBUG') && WP_DEBUG) {
                        error_log('[giapha] GenerationService::updateBatch error: ' . $wpdb->last_error);
                    }
                    return new WP_Error('giapha_server', __('Không thể cập nhật thế hệ thành viên.', 'laca'), ['status' => 500]);
                }
                if ($res > 0) {
                    $updated++;
                }
            }

            DataVersion::bump();
            return ['updated' => $updated];
        });
    }

    /**
     * Tự tính và đồng bộ lại số đời (`generation`) cho toàn bộ thành viên từ quan hệ cha-con & hôn nhân,
     * bắt đầu từ `generation_start` trong cài đặt dòng họ (mặc định 1; GP-09 hỗ trợ bắt đầu từ đời 11...).
     * Gọi nội bộ sau khi duyệt thành viên mới, khôi phục từ lịch sử, nhập gia phả hoặc đổi `generation_start`.
     */
    public static function syncAll(?int $generationStart = null): int
    {
        global $wpdb;
        $personsTable = Schema::personsTable();
        $relsTable    = Schema::relationshipsTable();

        $persons = $wpdb->get_results("SELECT id, generation, is_in_law FROM {$personsTable}", ARRAY_A);
        $rels    = $wpdb->get_results("SELECT type, person_a, person_b FROM {$relsTable}", ARRAY_A);
        if (!is_array($persons) || $persons === []) {
            return 0;
        }

        $startGen = $generationStart !== null
            ? max(1, min(99, $generationStart))
            : max(1, min(99, (int) (\App\GiaPha\Models\SettingsRepository::get()['generation_start'] ?? 1)));

        $currentGen = [];
        $isInLaw    = [];
        foreach ($persons as $p) {
            $pid              = (string) $p['id'];
            $currentGen[$pid] = $p['generation'] !== null ? (int) $p['generation'] : null;
            $isInLaw[$pid]    = (int) ($p['is_in_law'] ?? 0) === 1;
        }

        $childrenOf = [];
        $parentsOf  = [];
        $spousesOf  = [];
        foreach (is_array($rels) ? $rels : [] as $r) {
            $t  = (string) $r['type'];
            $pa = (string) $r['person_a'];
            $pb = (string) $r['person_b'];
            if (!array_key_exists($pa, $currentGen) || !array_key_exists($pb, $currentGen)) {
                continue;
            }
            if ($t === 'biological_child' || $t === 'adopted_child') {
                $childrenOf[$pa][] = $pb;
                $parentsOf[$pb][]  = $pa;
            } elseif ($t === 'marriage') {
                $spousesOf[$pa][] = $pb;
                $spousesOf[$pb][] = $pa;
            }
        }

        // Tìm gốc:
        // 1) Người không cha mẹ và không có vợ/chồng.
        // 2) Cặp/cụm vợ chồng không ai có cha mẹ: ưu tiên người không phải dâu/rể làm gốc; vợ/chồng sẽ nhận cùng đời qua BFS.
        $computed  = [];
        $queue     = [];
        $rootSeeds = [];

        foreach (array_keys($currentGen) as $pid) {
            if (!empty($parentsOf[$pid])) {
                continue;
            }
            if (empty($spousesOf[$pid])) {
                $rootSeeds[$pid] = true;
                $computed[$pid]  = $startGen;
                $queue[]         = $pid;
            }
        }

        foreach (array_keys($currentGen) as $pid) {
            if (isset($rootSeeds[$pid]) || !empty($parentsOf[$pid]) || empty($spousesOf[$pid])) {
                continue;
            }
            $anySpouseHasParent = false;
            $anySpouseSeeded    = false;
            foreach ($spousesOf[$pid] as $sp) {
                if (!empty($parentsOf[$sp])) {
                    $anySpouseHasParent = true;
                    break;
                }
                if (isset($rootSeeds[$sp])) {
                    $anySpouseSeeded = true;
                }
            }
            if ($anySpouseHasParent || $anySpouseSeeded) {
                continue;
            }
            // Nếu bản thân là dâu/rể nhưng còn có vợ/chồng không phải dâu/rể cũng chưa có cha mẹ -> để người kia làm gốc.
            if ($isInLaw[$pid]) {
                $hasBloodSpouse = false;
                foreach ($spousesOf[$pid] as $sp) {
                    if (!$isInLaw[$sp] && empty($parentsOf[$sp])) {
                        $hasBloodSpouse = true;
                        break;
                    }
                }
                if ($hasBloodSpouse) {
                    continue;
                }
            }
            $rootSeeds[$pid] = true;
            $computed[$pid]  = $startGen;
            $queue[]         = $pid;
        }

        $head      = 0;
        $maxSteps  = count($currentGen) * 10 + 100;
        $maxGenCap = $startGen + count($currentGen) - 1;
        while ($head < count($queue) && $head < $maxSteps) {
            $curr = $queue[$head++];
            $g    = $computed[$curr];

            foreach ($spousesOf[$curr] ?? [] as $sp) {
                if (!isset($computed[$sp]) || $g > $computed[$sp]) {
                    $computed[$sp] = $g;
                    $queue[]       = $sp;
                }
            }
            foreach ($childrenOf[$curr] ?? [] as $child) {
                $nextGen = $g + 1;
                if ($nextGen > $maxGenCap) {
                    continue;
                }
                if (!isset($computed[$child]) || $nextGen > $computed[$child]) {
                    $computed[$child] = $nextGen;
                    $queue[]          = $child;
                }
            }
        }

        // Lan truyền fallback cho vợ/chồng nếu chưa được gán
        $changed = true;
        while ($changed) {
            $changed = false;
            foreach (array_keys($currentGen) as $pid) {
                if (isset($computed[$pid])) {
                    continue;
                }
                foreach ($spousesOf[$pid] ?? [] as $sp) {
                    if (isset($computed[$sp])) {
                        $computed[$pid] = $computed[$sp];
                        $changed        = true;
                        break;
                    }
                }
            }
        }

        $updated = 0;
        $now     = current_time('mysql', true);
        foreach ($computed as $pid => $newGen) {
            if ($currentGen[$pid] !== $newGen) {
                $res = $wpdb->update(
                    $personsTable,
                    ['generation' => $newGen, 'updated_at' => $now],
                    ['id' => $pid],
                    ['%d', '%s'],
                    ['%s']
                );
                if ($res !== false && $res > 0) {
                    $updated++;
                }
            }
        }

        return $updated;
    }
}
