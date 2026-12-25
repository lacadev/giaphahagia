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
}
