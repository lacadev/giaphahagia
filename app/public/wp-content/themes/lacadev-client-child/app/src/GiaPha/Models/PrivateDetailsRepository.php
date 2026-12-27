<?php
/**
 * Truy vấn bảng wp_gp_person_private (dữ liệu nhạy cảm chỉ dành cho giapha_manage).
 *
 * Ported from giapha-os schema (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Database\Schema;

if (!defined('ABSPATH')) {
    exit;
}

final class PrivateDetailsRepository
{
    private const COLUMNS = [
        'phone_number',
        'occupation',
        'current_residence',
        'residence_street',
        'residence_old_ward_code',
        'residence_new_ward_code',
    ];

    /**
     * Lấy toàn bộ dữ liệu riêng tư thành map theo person_id (1 query).
     *
     * @return array<string, array<string, ?string>>
     */
    public static function findAllMap(): array
    {
        global $wpdb;
        $table = Schema::privateTable();
        $cols  = implode(', ', self::COLUMNS);
        $rows  = $wpdb->get_results(
            "SELECT person_id, {$cols} FROM {$table}",
            ARRAY_A
        );

        if (!is_array($rows)) {
            return [];
        }

        $map = [];
        foreach ($rows as $row) {
            $pid  = (string) $row['person_id'];
            $item = [];
            foreach (self::COLUMNS as $c) {
                $item[$c] = isset($row[$c]) ? (string) $row[$c] : null;
            }
            $map[$pid] = $item;
        }

        return $map;
    }

    /**
     * @return array<string, ?string>
     */
    public static function findByPersonId(string $personId): array
    {
        global $wpdb;
        $table = Schema::privateTable();
        $cols  = implode(', ', self::COLUMNS);
        $row   = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT {$cols} FROM {$table} WHERE person_id = %s LIMIT 1",
                $personId
            ),
            ARRAY_A
        );

        $empty = [];
        foreach (self::COLUMNS as $c) {
            $empty[$c] = null;
        }

        if (!is_array($row)) {
            return $empty;
        }

        $out = [];
        foreach (self::COLUMNS as $c) {
            $out[$c] = isset($row[$c]) ? (string) $row[$c] : null;
        }
        return $out;
    }

    /**
     * Ghi đè hoặc tạo mới bản ghi thông tin riêng tư; xoá dòng nếu mọi ô đều trống.
     *
     * @param array<string, ?string> $data
     */
    public static function upsert(string $personId, array $data): bool
    {
        global $wpdb;

        $existing = self::findByPersonId($personId);
        $merged   = [];
        $hasAny   = false;
        foreach (self::COLUMNS as $col) {
            $merged[$col] = array_key_exists($col, $data) ? $data[$col] : ($existing[$col] ?? null);
            if ($merged[$col] !== null && $merged[$col] !== '') {
                $hasAny = true;
            }
        }

        if (!$hasAny) {
            self::deleteByPersonId($personId);
            return true;
        }

        $table = Schema::privateTable();
        $now   = current_time('mysql', true);

        $fields       = array_merge(['person_id'], self::COLUMNS, ['created_at', 'updated_at']);
        $placeholders = ['%s'];
        $values       = [$personId];

        foreach (self::COLUMNS as $col) {
            if ($merged[$col] === null) {
                $placeholders[] = 'NULL';
            } else {
                $placeholders[] = '%s';
                $values[]       = (string) $merged[$col];
            }
        }

        $placeholders[] = '%s';
        $placeholders[] = '%s';
        $values[]       = $now;
        $values[]       = $now;

        $updates = [];
        foreach (self::COLUMNS as $col) {
            if ($merged[$col] === null) {
                $updates[] = "{$col} = NULL";
            } else {
                $updates[] = "{$col} = %s";
                $values[]  = (string) $merged[$col];
            }
        }
        $updates[] = 'updated_at = %s';
        $values[]  = $now;

        $fieldList = implode(', ', $fields);
        $valList   = implode(', ', $placeholders);
        $updList   = implode(', ', $updates);

        $sql = $wpdb->prepare(
            "INSERT INTO {$table} ({$fieldList}) VALUES ({$valList}) ON DUPLICATE KEY UPDATE {$updList}",
            ...$values
        );

        $res = $wpdb->query($sql);
        if ($res === false && defined('WP_DEBUG') && WP_DEBUG) {
            error_log('[giapha] PrivateDetailsRepository::upsert error: ' . $wpdb->last_error);
        }

        return $res !== false;
    }

    public static function deleteByPersonId(string $personId): void
    {
        global $wpdb;
        $table = Schema::privateTable();
        $wpdb->delete($table, ['person_id' => $personId], ['%s']);
    }
}
