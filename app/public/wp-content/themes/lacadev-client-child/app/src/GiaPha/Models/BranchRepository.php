<?php
/**
 * Truy vấn CRUD bảng wp_gp_branches & wp_gp_branch_managers (GP-11 C).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Database\Schema;
use App\GiaPha\Services\Validator;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class BranchRepository
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findAll(): array
    {
        global $wpdb;
        $table = Schema::branchesTable();
        $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY sort_order ASC, created_at ASC, id ASC", ARRAY_A);
        return is_array($rows) ? $rows : [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        if (!Validator::isUuid($id)) {
            return null;
        }
        global $wpdb;
        $table = Schema::branchesTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * Trả map branch_id => int[] user_id (đúng 1 query, không N+1).
     *
     * @return array<string, int[]>
     */
    public static function findAllManagersMap(): array
    {
        global $wpdb;
        $table = Schema::branchManagersTable();
        $rows  = $wpdb->get_results("SELECT branch_id, user_id FROM {$table} ORDER BY created_at ASC, user_id ASC", ARRAY_A);
        if (!is_array($rows)) {
            return [];
        }
        $map = [];
        foreach ($rows as $r) {
            $bid = (string) ($r['branch_id'] ?? '');
            $uid = (int) ($r['user_id'] ?? 0);
            if ($bid !== '' && $uid > 0) {
                $map[$bid][] = $uid;
            }
        }
        return $map;
    }

    /**
     * Danh sách branch_id được gán trực tiếp cho 1 user.
     *
     * @return string[]
     */
    public static function findManagedBranchIds(int $userId): array
    {
        if ($userId <= 0) {
            return [];
        }
        global $wpdb;
        $table = Schema::branchManagersTable();
        $ids   = $wpdb->get_col($wpdb->prepare("SELECT branch_id FROM {$table} WHERE user_id = %d", $userId));
        return is_array($ids) ? array_values(array_map('strval', $ids)) : [];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data)
    {
        global $wpdb;
        $table = Schema::branchesTable();
        $id    = wp_generate_uuid4();
        $now   = current_time('mysql', true);

        $ok = $wpdb->insert(
            $table,
            [
                'id'                => $id,
                'name'              => (string) $data['name'],
                'founder_person_id' => (string) $data['founder_person_id'],
                'parent_branch_id'  => !empty($data['parent_branch_id']) ? (string) $data['parent_branch_id'] : null,
                'description'       => isset($data['description']) ? (string) $data['description'] : null,
                'sort_order'        => (int) ($data['sort_order'] ?? 0),
                'created_at'        => $now,
                'updated_at'        => $now,
            ],
            ['%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s']
        );

        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể tạo chi họ.', 'laca'), ['status' => 500]);
        }

        return self::findById($id) ?? [];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table   = Schema::branchesTable();
        $now     = current_time('mysql', true);
        $fields  = ['updated_at' => $now];
        $formats = ['%s'];

        foreach (['name', 'founder_person_id', 'parent_branch_id', 'description'] as $col) {
            if (array_key_exists($col, $data)) {
                $fields[$col] = $data[$col];
                $formats[]    = '%s';
            }
        }
        if (array_key_exists('sort_order', $data)) {
            $fields['sort_order'] = (int) $data['sort_order'];
            $formats[]            = '%d';
        }

        $ok = $wpdb->update($table, $fields, ['id' => $id], $formats, ['%s']);
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể cập nhật chi họ.', 'laca'), ['status' => 500]);
        }

        return self::findById($id) ?? [];
    }

    /**
     * Xoá chi họ (không bao giờ xoá thành viên). Gỡ trưởng chi & xoá liên kết chi cha ở chi con.
     */
    public static function delete(string $id): bool
    {
        global $wpdb;
        $branches = Schema::branchesTable();
        $managers = Schema::branchManagersTable();

        $wpdb->delete($managers, ['branch_id' => $id], ['%s']);
        $wpdb->update($branches, ['parent_branch_id' => null], ['parent_branch_id' => $id], ['%s'], ['%s']);
        $deleted = $wpdb->delete($branches, ['id' => $id], ['%s']);
        return $deleted !== false && $deleted > 0;
    }

    /**
     * Thay toàn bộ danh sách trưởng chi cho 1 chi.
     *
     * @param int[] $userIds
     */
    public static function setManagers(string $branchId, array $userIds): void
    {
        global $wpdb;
        $table = Schema::branchManagersTable();
        $now   = current_time('mysql', true);

        $wpdb->delete($table, ['branch_id' => $branchId], ['%s']);
        $unique = array_values(array_unique(array_filter(array_map('intval', $userIds), static fn(int $u): bool => $u > 0)));
        foreach ($unique as $uid) {
            $wpdb->insert(
                $table,
                [
                    'branch_id'  => $branchId,
                    'user_id'    => $uid,
                    'created_at' => $now,
                ],
                ['%s', '%d', '%s']
            );
        }
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function formatForApi(array $row): array
    {
        return [
            'id'                => (string) ($row['id'] ?? ''),
            'name'              => (string) ($row['name'] ?? ''),
            'founder_person_id' => (string) ($row['founder_person_id'] ?? ''),
            'parent_branch_id'  => !empty($row['parent_branch_id']) ? (string) $row['parent_branch_id'] : null,
            'description'       => isset($row['description']) && $row['description'] !== '' ? (string) $row['description'] : null,
            'sort_order'        => (int) ($row['sort_order'] ?? 0),
            'created_at'        => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
            'updated_at'        => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
        ];
    }
}
