<?php
/**
 * Truy vấn CRUD & phân trang cho bảng wp_gp_gallery_albums (GP-08 R21, DB 1.2.0).
 *
 * - Một album gom 1 hoặc nhiều ảnh trong `wp_gp_gallery` (liên kết qua `album_id` + `sort_order`).
 * - API công khai chỉ trả album `approved` và ảnh `approved` bên trong, không lộ `submitter_*`/`storage_path` (R2).
 * - Không query N+1: nạp toàn bộ ảnh của các album trong 1 trang bằng 1 câu SQL IN (...).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Schema;
use App\GiaPha\Services\AuditLog;
use App\GiaPha\Services\MediaStorage;
use App\GiaPha\Services\Validator;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class GalleryAlbumRepository
{
    public const DEFAULT_PAGE_SIZE = 24;
    public const MAX_PAGE_SIZE     = 48;

    public const STATUS_APPROVED = 'approved';
    public const STATUS_PENDING  = 'pending';
    public const STATUS_REJECTED = 'rejected';

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        if (!Validator::isUuid($id)) {
            return null;
        }
        global $wpdb;
        $table = Schema::galleryAlbumsTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findAllRaw(): array
    {
        global $wpdb;
        $table = Schema::galleryAlbumsTable();
        $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY created_at DESC", ARRAY_A);
        return is_array($rows) ? $rows : [];
    }

    /**
     * Phân trang album kèm danh sách ảnh trong từng album (batch query, 0 N+1).
     *
     * @param array<string, mixed> $filters status, category, year, month
     * @return array{items: array<int, array<string, mixed>>, page: int, pageCount: int, total: int, years: int[]}
     */
    public static function paginateAlbums(
        int $page,
        int $perPage,
        ?string $memberId,
        int $signingUserId,
        array $filters = [],
        ?bool $includeAdminMeta = null
    ): array {
        global $wpdb;

        $albumsTable = Schema::galleryAlbumsTable();
        $galTable    = Schema::galleryTable();
        $tagsTable   = Schema::galleryPersonsTable();

        $page     = max(1, $page);
        $perPage  = max(1, min(self::MAX_PAGE_SIZE, $perPage));
        $offset   = ($page - 1) * $perPage;
        $isAdmin  = $includeAdminMeta ?? Capabilities::can(Capabilities::CAP_MANAGE);

        $status   = isset($filters['status']) && is_string($filters['status']) && $filters['status'] !== ''
            ? $filters['status']
            : self::STATUS_APPROVED;
        $category = isset($filters['category']) && is_string($filters['category']) ? trim($filters['category']) : '';
        $year     = isset($filters['year']) ? (int) $filters['year'] : 0;
        $month    = isset($filters['month']) ? (int) $filters['month'] : 0;

        $where  = ['a.status = %s'];
        $params = [$status];

        // Chỉ hiển thị album có ít nhất 1 ảnh cùng trạng thái (tránh album rỗng ngoài giao diện công khai)
        if ($status === self::STATUS_APPROVED) {
            $where[]  = "EXISTS (SELECT 1 FROM {$galTable} g WHERE g.album_id = a.id AND g.status = %s)";
            $params[] = self::STATUS_APPROVED;
        } elseif ($status === self::STATUS_PENDING) {
            $where[]  = "EXISTS (SELECT 1 FROM {$galTable} g WHERE g.album_id = a.id AND g.status = %s)";
            $params[] = self::STATUS_PENDING;
        }

        if ($category !== '') {
            $where[]  = 'a.category = %s';
            $params[] = $category;
        }
        if ($year >= 1900 && $year <= 2100) {
            $where[]  = 'YEAR(COALESCE(a.event_date, DATE(a.created_at))) = %d';
            $params[] = $year;
            if ($month >= 1 && $month <= 12) {
                $where[]  = 'MONTH(COALESCE(a.event_date, DATE(a.created_at))) = %d';
                $params[] = $month;
            }
        }
        if ($memberId !== null && Validator::isUuid($memberId)) {
            $where[]  = "EXISTS (SELECT 1 FROM {$galTable} gm INNER JOIN {$tagsTable} t ON t.gallery_item_id = gm.id WHERE gm.album_id = a.id AND gm.status = %s AND t.person_id = %s)";
            $params[] = $status;
            $params[] = $memberId;
        }

        $whereSql = implode(' AND ', $where);

        $total = (int) $wpdb->get_var(
            $wpdb->prepare("SELECT COUNT(*) FROM {$albumsTable} a WHERE {$whereSql}", ...$params)
        );

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT a.* FROM {$albumsTable} a WHERE {$whereSql}
                 ORDER BY COALESCE(a.event_date, DATE(a.created_at)) DESC, a.created_at DESC
                 LIMIT %d OFFSET %d",
                ...array_merge($params, [$perPage, $offset])
            ),
            ARRAY_A
        );
        if (!is_array($rows)) {
            $rows = [];
        }

        $albumIds  = array_map(static fn(array $r): string => (string) $r['id'], $rows);
        $imagesMap = self::findImagesByAlbumIds($albumIds, $status === self::STATUS_APPROVED ? self::STATUS_APPROVED : $status);

        $allPhotoIds = [];
        foreach ($imagesMap as $imgs) {
            foreach ($imgs as $im) {
                $allPhotoIds[] = (string) $im['id'];
            }
        }
        $tagsMap = GalleryRepository::findTagsByItemIds($allPhotoIds);

        $items = [];
        foreach ($rows as $row) {
            $aid   = (string) $row['id'];
            $imgs  = $imagesMap[$aid] ?? [];
            $items[] = self::formatAlbumForApi($row, $imgs, $tagsMap, $signingUserId, $isAdmin);
        }

        $years = self::listAvailableYears($status);

        return [
            'items'     => $items,
            'page'      => $page,
            'pageCount' => max(1, (int) ceil($total / $perPage)),
            'total'     => $total,
            'years'     => $years,
        ];
    }

    /**
     * Lấy chi tiết 1 album kèm toàn bộ ảnh.
     *
     * @return array<string, mixed>|null
     */
    public static function findAlbumForApi(
        string $albumId,
        int $signingUserId,
        bool $approvedOnly = true,
        ?bool $includeAdminMeta = null
    ): ?array {
        $row = self::findById($albumId);
        if ($row === null) {
            return null;
        }
        if ($approvedOnly && (string) ($row['status'] ?? '') !== self::STATUS_APPROVED) {
            return null;
        }
        $isAdmin = $includeAdminMeta ?? Capabilities::can(Capabilities::CAP_MANAGE);
        $imgsMap = self::findImagesByAlbumIds([$albumId], $approvedOnly ? self::STATUS_APPROVED : null);
        $imgs    = $imgsMap[$albumId] ?? [];
        if ($approvedOnly && $imgs === []) {
            return null;
        }
        $photoIds = array_map(static fn(array $im): string => (string) $im['id'], $imgs);
        $tagsMap  = GalleryRepository::findTagsByItemIds($photoIds);

        return self::formatAlbumForApi($row, $imgs, $tagsMap, $signingUserId, $isAdmin);
    }

    /**
     * @param string[] $albumIds
     * @return array<string, array<int, array<string, mixed>>>
     */
    public static function findImagesByAlbumIds(array $albumIds, ?string $statusFilter = self::STATUS_APPROVED): array
    {
        if ($albumIds === []) {
            return [];
        }
        global $wpdb;
        $table = Schema::galleryTable();
        $in    = implode(',', array_fill(0, count($albumIds), '%s'));
        $args  = $albumIds;
        $extra = '';
        if ($statusFilter !== null && $statusFilter !== '') {
            $extra  = ' AND status = %s';
            $args[] = $statusFilter;
        }
        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE album_id IN ({$in}){$extra} ORDER BY sort_order ASC, created_at ASC",
                ...$args
            ),
            ARRAY_A
        );
        if (!is_array($rows)) {
            return [];
        }

        $map = [];
        foreach ($rows as $row) {
            $aid         = (string) $row['album_id'];
            $map[$aid][] = $row;
        }
        return $map;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data, int $userId = 0)
    {
        global $wpdb;
        $table = Schema::galleryAlbumsTable();
        $id    = isset($data['id']) && is_string($data['id']) && Validator::isUuid($data['id'])
            ? $data['id']
            : wp_generate_uuid4();
        $now = gmdate('Y-m-d H:i:s');

        $row = [
            'id'                => $id,
            'title'             => (string) ($data['title'] ?? __('Album ảnh dòng họ', 'laca')),
            'description'       => $data['description'] ?? null,
            'category'          => $data['category'] ?? null,
            'event_date'        => $data['event_date'] ?? null,
            'status'            => (string) ($data['status'] ?? self::STATUS_APPROVED),
            'cover_id'          => $data['cover_id'] ?? null,
            'submitter_name'    => $data['submitter_name'] ?? null,
            'submitter_contact' => $data['submitter_contact'] ?? null,
            'submitter_ip_hash' => $data['submitter_ip_hash'] ?? null,
            'submission_id'     => $data['submission_id'] ?? null,
            'created_by'        => $userId > 0 ? $userId : null,
            'reviewed_by'       => $data['reviewed_by'] ?? (($data['status'] ?? self::STATUS_APPROVED) === self::STATUS_APPROVED && $userId > 0 ? $userId : null),
            'reviewed_at'       => $data['reviewed_at'] ?? (($data['status'] ?? self::STATUS_APPROVED) === self::STATUS_APPROVED ? $now : null),
            'created_at'        => $data['created_at'] ?? $now,
            'updated_at'        => $now,
        ];

        $ok = $wpdb->insert($table, $row);
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể tạo album ảnh.', 'laca'), ['status' => 500]);
        }

        $created = self::findById($id);
        if ($created !== null) {
            AuditLog::record('gallery_album', $id, 'create', null, $created, 'app', $userId);
        }
        return $created ?? new WP_Error('giapha_server', __('Không đọc lại được album vừa tạo.', 'laca'), ['status' => 500]);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table  = Schema::galleryAlbumsTable();
        $before = self::findById($id);
        if ($before === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
        }

        $allowed = [
            'title', 'description', 'category', 'event_date',
            'status', 'cover_id', 'reviewed_by', 'reviewed_at',
        ];
        $sets   = ['updated_at = %s'];
        $values = [gmdate('Y-m-d H:i:s')];

        foreach ($allowed as $col) {
            if (!array_key_exists($col, $data)) {
                continue;
            }
            if ($data[$col] === null) {
                $sets[] = "{$col} = NULL";
            } elseif ($col === 'reviewed_by') {
                $sets[]   = "{$col} = %d";
                $values[] = (int) $data[$col];
            } else {
                $sets[]   = "{$col} = %s";
                $values[] = (string) $data[$col];
            }
        }

        $values[] = $id;
        $ok       = $wpdb->query($wpdb->prepare("UPDATE {$table} SET " . implode(', ', $sets) . ' WHERE id = %s', ...$values));
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể cập nhật album ảnh.', 'laca'), ['status' => 500]);
        }

        $after = self::findById($id);
        if ($after !== null) {
            AuditLog::record('gallery_album', $id, 'update', $before, $after, 'app');
        }
        return $after ?? $before;
    }

    public static function delete(string $id): bool
    {
        global $wpdb;
        $table  = Schema::galleryAlbumsTable();
        $before = self::findById($id);
        $del    = $wpdb->delete($table, ['id' => $id], ['%s']);
        if ($del !== false && $del > 0) {
            AuditLog::record('gallery_album', $id, 'delete', $before, null, 'app');
            return true;
        }
        return false;
    }

    /**
     * Sắp xếp lại thứ tự ảnh trong album theo danh sách ID.
     *
     * @param string[] $orderedIds
     */
    public static function reorderImages(string $albumId, array $orderedIds): void
    {
        global $wpdb;
        $galTable = Schema::galleryTable();
        $pos      = 0;
        foreach ($orderedIds as $imgId) {
            if (!is_string($imgId) || !Validator::isUuid($imgId)) {
                continue;
            }
            $wpdb->update(
                $galTable,
                ['sort_order' => $pos],
                ['id' => $imgId, 'album_id' => $albumId],
                ['%d'],
                ['%s', '%s']
            );
            $pos++;
        }
    }

    public static function countPendingAlbums(): int
    {
        global $wpdb;
        $albums = Schema::galleryAlbumsTable();
        $gal    = Schema::galleryTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT COUNT(*) FROM {$albums} a
                 WHERE a.status = %s
                   AND EXISTS (SELECT 1 FROM {$gal} g WHERE g.album_id = a.id AND g.status = %s)",
                self::STATUS_PENDING,
                self::STATUS_PENDING
            )
        );
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findExpiredPendingAlbums(int $ttlDays, int $limit = 200): array
    {
        global $wpdb;
        $table  = Schema::galleryAlbumsTable();
        $cutoff = gmdate('Y-m-d H:i:s', time() - (max(1, $ttlDays) * DAY_IN_SECONDS));
        $rows   = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE status = %s AND created_at < %s ORDER BY created_at ASC LIMIT %d",
                self::STATUS_PENDING,
                $cutoff,
                max(1, min(500, $limit))
            ),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * @return int[]
     */
    public static function listAvailableYears(string $status = self::STATUS_APPROVED): array
    {
        global $wpdb;
        $albums = Schema::galleryAlbumsTable();
        $gal    = Schema::galleryTable();
        $cols   = $wpdb->get_col(
            $wpdb->prepare(
                "SELECT DISTINCT YEAR(COALESCE(a.event_date, DATE(a.created_at))) AS yr
                 FROM {$albums} a
                 WHERE a.status = %s
                   AND EXISTS (SELECT 1 FROM {$gal} g WHERE g.album_id = a.id AND g.status = %s)
                 ORDER BY yr DESC",
                $status,
                $status
            )
        );
        if (!is_array($cols)) {
            return [];
        }
        return array_values(array_filter(array_map('intval', $cols), static fn(int $y): bool => $y >= 1900 && $y <= 2100));
    }

    /**
     * Chuẩn hoá album + danh sách ảnh cho REST API (áp R2: chỉ trả submitter_* cho quản trị).
     *
     * @param array<string, mixed>               $albumRow
     * @param array<int, array<string, mixed>>   $imageRows
     * @param array<string, string[]>            $tagsMap
     * @return array<string, mixed>
     */
    public static function formatAlbumForApi(
        array $albumRow,
        array $imageRows,
        array $tagsMap,
        int $signingUserId,
        bool $includeAdminMeta = false
    ): array {
        // Sắp xếp ảnh bìa lên đầu nếu cover_id có trong danh sách
        $coverId = isset($albumRow['cover_id']) && is_string($albumRow['cover_id']) ? $albumRow['cover_id'] : null;
        if ($coverId !== null && $coverId !== '') {
            usort($imageRows, static function (array $a, array $b) use ($coverId): int {
                $aCover = ((string) $a['id'] === $coverId) ? 0 : 1;
                $bCover = ((string) $b['id'] === $coverId) ? 0 : 1;
                if ($aCover !== $bCover) {
                    return $aCover <=> $bCover;
                }
                return ((int) ($a['sort_order'] ?? 0)) <=> ((int) ($b['sort_order'] ?? 0));
            });
        }

        $images = [];
        foreach ($imageRows as $img) {
            $imgId    = (string) $img['id'];
            $images[] = GalleryRepository::formatForApi($img, $tagsMap[$imgId] ?? [], $signingUserId, $includeAdminMeta);
        }

        $out = [
            'id'          => (string) $albumRow['id'],
            'title'       => (string) $albumRow['title'],
            'description' => isset($albumRow['description']) && $albumRow['description'] !== null ? (string) $albumRow['description'] : null,
            'category'    => isset($albumRow['category']) && $albumRow['category'] !== null ? (string) $albumRow['category'] : null,
            'event_date'  => isset($albumRow['event_date']) && $albumRow['event_date'] !== null ? (string) $albumRow['event_date'] : null,
            'cover_id'    => $coverId,
            'image_count' => count($images),
            'images'      => $images,
            'created_at'  => Validator::formatUtcIso(isset($albumRow['created_at']) ? (string) $albumRow['created_at'] : null) ?? '',
            'updated_at'  => Validator::formatUtcIso(isset($albumRow['updated_at']) ? (string) $albumRow['updated_at'] : null) ?? '',
        ];

        if ($includeAdminMeta) {
            $out['status']            = (string) ($albumRow['status'] ?? self::STATUS_APPROVED);
            $out['submitter_name']    = isset($albumRow['submitter_name']) && $albumRow['submitter_name'] !== null ? (string) $albumRow['submitter_name'] : null;
            $out['submitter_contact'] = isset($albumRow['submitter_contact']) && $albumRow['submitter_contact'] !== null ? (string) $albumRow['submitter_contact'] : null;
            $out['submission_id']     = isset($albumRow['submission_id']) && $albumRow['submission_id'] !== null ? (string) $albumRow['submission_id'] : null;
            $out['created_by']        = isset($albumRow['created_by']) && $albumRow['created_by'] !== null ? (string) (int) $albumRow['created_by'] : null;
        }

        return $out;
    }
}
