<?php
/**
 * Repository truy vấn bảng wp_gp_gallery và wp_gp_gallery_persons.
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

final class GalleryRepository
{
    public const DEFAULT_PAGE_SIZE = 24;
    public const MAX_PAGE_SIZE     = 60;

    /**
     * Lấy trang thư viện ảnh kèm danh sách person_ids (1 query phụ, không N+1).
     *
     * @return array{items: array<int, array<string, mixed>>, page: int, pageCount: int, total: int}
     */
    public static function paginate(int $page, int $perPage, ?string $memberId, int $signingUserId): array
    {
        global $wpdb;

        $galleryTable = Schema::galleryTable();
        $tagsTable    = Schema::galleryPersonsTable();

        $perPage = max(1, min(self::MAX_PAGE_SIZE, $perPage));
        $page    = max(1, $page);

        if ($memberId !== null && Validator::isUuid($memberId)) {
            $total = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$galleryTable} g INNER JOIN {$tagsTable} t ON t.gallery_item_id = g.id WHERE t.person_id = %s",
                    $memberId
                )
            );
            $pageCount = max(1, (int) ceil($total / $perPage));
            $page      = min($page, $pageCount);
            $offset    = ($page - 1) * $perPage;

            $rows = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT g.* FROM {$galleryTable} g INNER JOIN {$tagsTable} t ON t.gallery_item_id = g.id WHERE t.person_id = %s ORDER BY g.created_at DESC, g.id DESC LIMIT %d OFFSET %d",
                    $memberId,
                    $perPage,
                    $offset
                ),
                ARRAY_A
            );
        } else {
            $total     = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$galleryTable}");
            $pageCount = max(1, (int) ceil($total / $perPage));
            $page      = min($page, $pageCount);
            $offset    = ($page - 1) * $perPage;

            $rows = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT * FROM {$galleryTable} ORDER BY created_at DESC, id DESC LIMIT %d OFFSET %d",
                    $perPage,
                    $offset
                ),
                ARRAY_A
            );
        }

        if (!is_array($rows) || $rows === []) {
            return [
                'items'     => [],
                'page'      => $page,
                'pageCount' => $pageCount,
                'total'     => $total,
            ];
        }

        $itemIds = array_map(static fn(array $r): string => (string) $r['id'], $rows);
        $tagMap  = self::findTagsByItemIds($itemIds);

        $items = [];
        foreach ($rows as $row) {
            $id      = (string) $row['id'];
            $items[] = self::formatForApi($row, $tagMap[$id] ?? [], $signingUserId);
        }

        return [
            'items'     => $items,
            'page'      => $page,
            'pageCount' => $pageCount,
            'total'     => $total,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        global $wpdb;
        $table = Schema::galleryTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @param string[] $itemIds
     * @return array<string, string[]>
     */
    public static function findTagsByItemIds(array $itemIds): array
    {
        if ($itemIds === []) {
            return [];
        }

        global $wpdb;
        $tagsTable    = Schema::galleryPersonsTable();
        $placeholders = implode(',', array_fill(0, count($itemIds), '%s'));
        $rows         = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT gallery_item_id, person_id FROM {$tagsTable} WHERE gallery_item_id IN ({$placeholders}) ORDER BY person_id ASC",
                ...$itemIds
            ),
            ARRAY_A
        );

        $map = [];
        if (is_array($rows)) {
            foreach ($rows as $r) {
                $gid         = (string) $r['gallery_item_id'];
                $map[$gid][] = (string) $r['person_id'];
            }
        }
        return $map;
    }

    /**
     * @return array<int, array{gallery_item_id: string, person_id: string}>
     */
    public static function findAllTags(): array
    {
        global $wpdb;
        $tagsTable = Schema::galleryPersonsTable();
        $rows      = $wpdb->get_results(
            "SELECT gallery_item_id, person_id FROM {$tagsTable} ORDER BY gallery_item_id ASC, person_id ASC",
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data, int $createdBy)
    {
        global $wpdb;
        $table = Schema::galleryTable();
        $id    = wp_generate_uuid4();
        $now   = gmdate('Y-m-d H:i:s');

        $row = [
            'id'           => $id,
            'title'        => (string) $data['title'],
            'description'  => $data['description'] ?? null,
            'storage_path' => (string) $data['storage_path'],
            'event_date'   => $data['event_date'] ?? null,
            'created_by'   => $createdBy > 0 ? $createdBy : null,
            'created_at'   => $now,
        ];

        $ok = $wpdb->insert($table, $row, ['%s', '%s', '%s', '%s', '%s', '%d', '%s']);
        if ($ok === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] GalleryRepository::insert error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể lưu ảnh vào thư viện.', 'laca'), ['status' => 500]);
        }

        return self::findById($id) ?? $row;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table   = Schema::galleryTable();
        $allowed = ['title', 'description', 'event_date'];
        $update  = [];
        $formats = [];

        foreach ($allowed as $col) {
            if (array_key_exists($col, $data)) {
                $update[$col] = $data[$col];
                $formats[]    = '%s';
            }
        }

        if ($update !== []) {
            $ok = $wpdb->update($table, $update, ['id' => $id], $formats, ['%s']);
            if ($ok === false) {
                if (defined('WP_DEBUG') && WP_DEBUG) {
                    error_log('[giapha] GalleryRepository::update error: ' . $wpdb->last_error);
                }
                return new WP_Error('giapha_server', __('Không thể cập nhật thông tin ảnh.', 'laca'), ['status' => 500]);
            }
        }

        $row = self::findById($id);
        return $row ?? new WP_Error('giapha_not_found', __('Không tìm thấy ảnh trong thư viện.', 'laca'), ['status' => 404]);
    }

    /**
     * Thay thế toàn bộ danh sách thành viên được gắn thẻ cho 1 ảnh.
     *
     * @param string[] $personIds
     * @return string[]|WP_Error
     */
    public static function replaceTags(string $itemId, array $personIds)
    {
        global $wpdb;
        $tagsTable = Schema::galleryPersonsTable();

        $unique = array_values(array_unique(array_filter(
            $personIds,
            static fn($v): bool => is_string($v) && Validator::isUuid($v)
        )));

        if ($unique !== [] && !PersonRepository::existsAll($unique)) {
            return Validator::invalid('person_ids', __('Có thành viên được gắn thẻ không tồn tại.', 'laca'));
        }

        $del = $wpdb->delete($tagsTable, ['gallery_item_id' => $itemId], ['%s']);
        if ($del === false) {
            return new WP_Error('giapha_server', __('Không thể cập nhật thẻ thành viên cho ảnh.', 'laca'), ['status' => 500]);
        }

        foreach ($unique as $pid) {
            $ins = $wpdb->insert(
                $tagsTable,
                ['gallery_item_id' => $itemId, 'person_id' => $pid],
                ['%s', '%s']
            );
            if ($ins === false) {
                return new WP_Error('giapha_server', __('Không thể lưu thẻ thành viên cho ảnh.', 'laca'), ['status' => 500]);
            }
        }

        return $unique;
    }

    /**
     * @return bool|WP_Error
     */
    public static function delete(string $id)
    {
        global $wpdb;
        $galleryTable = Schema::galleryTable();
        $tagsTable    = Schema::galleryPersonsTable();

        $wpdb->delete($tagsTable, ['gallery_item_id' => $id], ['%s']);
        $deleted = $wpdb->delete($galleryTable, ['id' => $id], ['%s']);
        if ($deleted === false) {
            return new WP_Error('giapha_server', __('Không thể xoá ảnh khỏi thư viện.', 'laca'), ['status' => 500]);
        }

        return $deleted > 0;
    }

    /**
     * @param array<string, mixed> $row
     * @param string[]             $personIds
     * @return array<string, mixed>
     */
    public static function formatForApi(array $row, array $personIds, int $signingUserId): array
    {
        $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
        $signedUrl   = MediaStorage::signUrl($storagePath, $signingUserId) ?? '';
        $createdBy   = isset($row['created_by']) && $row['created_by'] !== null && (int) $row['created_by'] > 0
            ? (string) (int) $row['created_by']
            : null;

        return [
            'id'           => (string) $row['id'],
            'title'        => (string) $row['title'],
            'description'  => isset($row['description']) && $row['description'] !== null ? (string) $row['description'] : null,
            'image_url'    => $signedUrl,
            'storage_path' => $storagePath,
            'event_date'   => isset($row['event_date']) && $row['event_date'] !== null ? (string) $row['event_date'] : null,
            'created_by'   => $createdBy,
            'created_at'   => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null) ?? '',
            'person_ids'   => array_values($personIds),
        ];
    }
}
