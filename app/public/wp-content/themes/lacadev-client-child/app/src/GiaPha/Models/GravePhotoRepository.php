<?php
/**
 * CRUD cho bảng wp_gp_grave_photos (nhiều ảnh mộ phần, tối đa 10 ảnh/người — GP-17 K3).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Database\Schema;
use App\GiaPha\Services\MediaStorage;
use App\GiaPha\Services\Validator;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class GravePhotoRepository
{
    public const MAX_PHOTOS_PER_PERSON = 10;

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findByPersonId(string $personId): array
    {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        $rows  = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE person_id = %s ORDER BY sort_order ASC, created_at ASC, id ASC",
                $personId
            ),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id),
            ARRAY_A
        );
        return is_array($row) ? $row : null;
    }

    public static function countByPersonId(string $personId): int
    {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare("SELECT COUNT(*) FROM {$table} WHERE person_id = %s", $personId)
        );
    }

    /**
     * Đếm số ảnh mộ theo từng thành viên bằng 1 câu truy vấn (phục vụ snapshot).
     *
     * @return array<string, int>
     */
    public static function countMapAll(): array
    {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        $rows  = $wpdb->get_results(
            "SELECT person_id, COUNT(*) AS cnt FROM {$table} GROUP BY person_id",
            ARRAY_A
        );
        $map = [];
        if (is_array($rows)) {
            foreach ($rows as $row) {
                $pid = (string) ($row['person_id'] ?? '');
                if ($pid !== '') {
                    $map[$pid] = (int) ($row['cnt'] ?? 0);
                }
            }
        }
        return $map;
    }

    /**
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(
        string $personId,
        string $path,
        int $sortOrder,
        ?int $createdBy = null,
        ?string $id = null,
        ?string $createdAt = null
    ) {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        $rowId = ($id !== null && Validator::isUuid($id)) ? $id : wp_generate_uuid4();
        $now   = $createdAt ?: current_time('mysql', true);

        $ok = $wpdb->insert(
            $table,
            [
                'id'         => $rowId,
                'person_id'  => $personId,
                'path'       => $path,
                'sort_order' => $sortOrder,
                'created_by' => $createdBy,
                'created_at' => $now,
            ],
            ['%s', '%s', '%s', '%d', $createdBy === null ? '%s' : '%d', '%s']
        );

        if ($ok === false) {
            return new WP_Error(
                'giapha_db_error',
                __('Không thể lưu ảnh mộ phần vào cơ sở dữ liệu.', 'laca'),
                ['status' => 500]
            );
        }

        return [
            'id'         => $rowId,
            'person_id'  => $personId,
            'path'       => $path,
            'sort_order' => $sortOrder,
            'created_by' => $createdBy,
            'created_at' => $now,
        ];
    }

    public static function delete(string $id): bool
    {
        global $wpdb;
        $table   = Schema::gravePhotosTable();
        $deleted = $wpdb->delete($table, ['id' => $id], ['%s']);
        return $deleted !== false && $deleted > 0;
    }

    public static function deleteByPersonId(string $personId): int
    {
        global $wpdb;
        $table   = Schema::gravePhotosTable();
        $deleted = $wpdb->delete($table, ['person_id' => $personId], ['%s']);
        return $deleted !== false ? (int) $deleted : 0;
    }

    /**
     * Cập nhật lại `sort_order` 0..N-1 theo mảng `$orderedIds` của thành viên.
     *
     * @param array<int, string> $orderedIds
     */
    public static function updateSortOrders(string $personId, array $orderedIds): void
    {
        global $wpdb;
        $table = Schema::gravePhotosTable();
        foreach (array_values($orderedIds) as $index => $photoId) {
            $wpdb->update(
                $table,
                ['sort_order' => $index],
                ['id' => $photoId, 'person_id' => $personId],
                ['%d'],
                ['%s', '%s']
            );
        }
    }

    /**
     * Đồng bộ cột `grave_photo_path` trên `wp_gp_persons` = ảnh đầu tiên theo `sort_order` (hoặc null nếu hết ảnh).
     */
    public static function syncPersonCoverPath(string $personId): ?string
    {
        global $wpdb;
        $photos    = self::findByPersonId($personId);
        $coverPath = $photos !== [] && isset($photos[0]['path']) && is_string($photos[0]['path']) && $photos[0]['path'] !== ''
            ? $photos[0]['path']
            : null;

        $personsTable = Schema::personsTable();
        if ($coverPath === null) {
            $wpdb->query(
                $wpdb->prepare(
                    "UPDATE {$personsTable} SET grave_photo_path = NULL, updated_at = %s WHERE id = %s",
                    current_time('mysql', true),
                    $personId
                )
            );
        } else {
            $wpdb->update(
                $personsTable,
                [
                    'grave_photo_path' => $coverPath,
                    'updated_at'       => current_time('mysql', true),
                ],
                ['id' => $personId],
                ['%s', '%s'],
                ['%s']
            );
        }

        return $coverPath;
    }

    /**
     * @param array<string, mixed> $row
     * @return array{id: string, url: ?string, sort_order: int, created_at: ?string}
     */
    public static function formatForApi(array $row, int $signingUserId): array
    {
        $path = isset($row['path']) && is_string($row['path']) ? $row['path'] : null;
        return [
            'id'         => (string) $row['id'],
            'url'        => MediaStorage::signUrl($path, $signingUserId),
            'sort_order' => (int) ($row['sort_order'] ?? 0),
            'created_at' => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
        ];
    }
}
