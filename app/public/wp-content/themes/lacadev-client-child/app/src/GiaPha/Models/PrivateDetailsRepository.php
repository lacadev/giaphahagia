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
    /**
     * Lấy toàn bộ dữ liệu riêng tư thành map theo person_id (1 query).
     *
     * @return array<string, array{phone_number: ?string, occupation: ?string, current_residence: ?string}>
     */
    public static function findAllMap(): array
    {
        global $wpdb;
        $table = Schema::privateTable();
        $rows  = $wpdb->get_results(
            "SELECT person_id, phone_number, occupation, current_residence FROM {$table}",
            ARRAY_A
        );

        if (!is_array($rows)) {
            return [];
        }

        $map = [];
        foreach ($rows as $row) {
            $pid       = (string) $row['person_id'];
            $map[$pid] = [
                'phone_number'      => isset($row['phone_number']) ? (string) $row['phone_number'] : null,
                'occupation'        => isset($row['occupation']) ? (string) $row['occupation'] : null,
                'current_residence' => isset($row['current_residence']) ? (string) $row['current_residence'] : null,
            ];
        }

        return $map;
    }

    /**
     * @return array{phone_number: ?string, occupation: ?string, current_residence: ?string}
     */
    public static function findByPersonId(string $personId): array
    {
        global $wpdb;
        $table = Schema::privateTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT phone_number, occupation, current_residence FROM {$table} WHERE person_id = %s LIMIT 1",
                $personId
            ),
            ARRAY_A
        );

        if (!is_array($row)) {
            return [
                'phone_number'      => null,
                'occupation'        => null,
                'current_residence' => null,
            ];
        }

        return [
            'phone_number'      => isset($row['phone_number']) ? (string) $row['phone_number'] : null,
            'occupation'        => isset($row['occupation']) ? (string) $row['occupation'] : null,
            'current_residence' => isset($row['current_residence']) ? (string) $row['current_residence'] : null,
        ];
    }

    /**
     * Ghi đè hoặc tạo mới bản ghi thông tin riêng tư; xoá dòng nếu cả 3 ô đều trống.
     *
     * @param array<string, ?string> $data
     */
    public static function upsert(string $personId, array $data): bool
    {
        global $wpdb;

        $existing = self::findByPersonId($personId);
        $merged   = [
            'phone_number'      => array_key_exists('phone_number', $data) ? $data['phone_number'] : $existing['phone_number'],
            'occupation'        => array_key_exists('occupation', $data) ? $data['occupation'] : $existing['occupation'],
            'current_residence' => array_key_exists('current_residence', $data) ? $data['current_residence'] : $existing['current_residence'],
        ];

        $hasAny = $merged['phone_number'] !== null
            || $merged['occupation'] !== null
            || $merged['current_residence'] !== null;

        if (!$hasAny) {
            self::deleteByPersonId($personId);
            return true;
        }

        $table = Schema::privateTable();
        $now   = current_time('mysql', true);

        $fields       = ['person_id', 'phone_number', 'occupation', 'current_residence', 'created_at', 'updated_at'];
        $placeholders = ['%s'];
        $values       = [$personId];

        foreach (['phone_number', 'occupation', 'current_residence'] as $col) {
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
        foreach (['phone_number', 'occupation', 'current_residence'] as $col) {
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
