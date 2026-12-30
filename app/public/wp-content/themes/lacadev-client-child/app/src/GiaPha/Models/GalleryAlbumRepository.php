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
    public const MAX_ALBUM_PERSONS = 50;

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

        $albumsTable       = Schema::galleryAlbumsTable();
        $galTable          = Schema::galleryTable();
        $tagsTable         = Schema::galleryPersonsTable();
        $albumPersonsTable = Schema::galleryAlbumPersonsTable();

        $page     = max(1, $page);
        $perPage  = max(1, min(self::MAX_PAGE_SIZE, $perPage));
        $offset   = ($page - 1) * $perPage;
        $isAdmin  = $includeAdminMeta ?? Capabilities::can(Capabilities::CAP_MANAGE);

        $status   = isset($filters['status']) && is_string($filters['status']) && $filters['status'] !== ''
            ? $filters['status']
            : self::STATUS_APPROVED;
        $category     = isset($filters['category']) && is_string($filters['category']) ? trim($filters['category']) : '';
        $search       = isset($filters['search']) && is_string($filters['search']) ? trim($filters['search']) : '';
        $year         = isset($filters['year']) ? (int) $filters['year'] : 0;
        $month        = isset($filters['month']) ? (int) $filters['month'] : 0;
        $includeEmpty = $isAdmin && !empty($filters['include_empty']);

        // Người dùng không có quyền quản trị luôn chỉ xem album đã duyệt và có ảnh đã duyệt (R2).
        if (!$isAdmin) {
            $status = self::STATUS_APPROVED;
        }

        $where  = ['1=1'];
        $params = [];

        if ($status !== 'all') {
            $where[]  = 'a.status = %s';
            $params[] = $status;
        }

        // Chỉ hiển thị album có ít nhất 1 ảnh cùng trạng thái ngoài giao diện công khai
        if (!$includeEmpty) {
            if ($status === self::STATUS_APPROVED) {
                $where[]  = "EXISTS (SELECT 1 FROM {$galTable} g WHERE g.album_id = a.id AND g.status = %s)";
                $params[] = self::STATUS_APPROVED;
            } elseif ($status === self::STATUS_PENDING) {
                $where[]  = "EXISTS (SELECT 1 FROM {$galTable} g WHERE g.album_id = a.id AND g.status = %s)";
                $params[] = self::STATUS_PENDING;
            }
        }

        if ($category !== '') {
            $where[]  = 'a.category = %s';
            $params[] = $category;
        }
        if ($search !== '') {
            $like     = '%' . $wpdb->esc_like($search) . '%';
            $where[]  = '(a.title LIKE %s OR a.description LIKE %s)';
            $params[] = $like;
            $params[] = $like;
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
            if ($status === 'all') {
                $where[]  = "(EXISTS (SELECT 1 FROM {$albumPersonsTable} ap WHERE ap.album_id = a.id AND ap.person_id = %s) OR EXISTS (SELECT 1 FROM {$galTable} gm INNER JOIN {$tagsTable} t ON t.gallery_item_id = gm.id WHERE gm.album_id = a.id AND t.person_id = %s))";
                $params[] = $memberId;
                $params[] = $memberId;
            } else {
                $where[]  = "(EXISTS (SELECT 1 FROM {$albumPersonsTable} ap WHERE ap.album_id = a.id AND ap.person_id = %s) OR EXISTS (SELECT 1 FROM {$galTable} gm INNER JOIN {$tagsTable} t ON t.gallery_item_id = gm.id WHERE gm.album_id = a.id AND gm.status = %s AND t.person_id = %s))";
                $params[] = $memberId;
                $params[] = $status;
                $params[] = $memberId;
            }
        }

        $whereSql = implode(' AND ', $where);

        $countSql = "SELECT COUNT(*) FROM {$albumsTable} a WHERE {$whereSql}";
        $total    = (int) ($params !== [] ? $wpdb->get_var($wpdb->prepare($countSql, ...$params)) : $wpdb->get_var($countSql));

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

        $albumIds       = array_map(static fn(array $r): string => (string) $r['id'], $rows);
        $imgStatusFilter = $status === 'all' ? null : ($status === self::STATUS_APPROVED ? self::STATUS_APPROVED : $status);
        $imagesMap      = self::findImagesByAlbumIds($albumIds, $imgStatusFilter);

        $allPhotoIds = [];
        foreach ($imagesMap as $imgs) {
            foreach ($imgs as $im) {
                $allPhotoIds[] = (string) $im['id'];
            }
        }
        $tagsMap         = GalleryRepository::findTagsByItemIds($allPhotoIds);
        $albumPersonsMap = self::findPersonsSummaryByAlbumIds($albumIds);
        $viewCountsMap   = ViewStatsRepository::getTotalsMap('album', $albumIds);

        $items = [];
        foreach ($rows as $row) {
            $aid     = (string) $row['id'];
            $imgs    = $imagesMap[$aid] ?? [];
            $items[] = self::formatAlbumForApi($row, $imgs, $tagsMap, $signingUserId, $isAdmin, $albumPersonsMap[$aid] ?? [], $viewCountsMap);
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
        $photoIds        = array_map(static fn(array $im): string => (string) $im['id'], $imgs);
        $tagsMap         = GalleryRepository::findTagsByItemIds($photoIds);
        $albumPersonsMap = self::findPersonsSummaryByAlbumIds([$albumId]);
        $viewCountsMap   = ViewStatsRepository::getTotalsMap('album', [$albumId]);

        return self::formatAlbumForApi($row, $imgs, $tagsMap, $signingUserId, $isAdmin, $albumPersonsMap[$albumId] ?? [], $viewCountsMap);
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
        self::deleteAlbumPersonsByAlbumId($id);
        $del    = $wpdb->delete($table, ['id' => $id], ['%s']);
        if ($del !== false && $del > 0) {
            ViewStatsRepository::deleteFor('album', $id);
            AuditLog::record('gallery_album', $id, 'delete', $before, null, 'app');
            return true;
        }
        return false;
    }

    /**
     * Thay thế danh sách thành viên gắn với album (kiểm tra tồn tại, tối đa 50 người).
     *
     * @param string[] $personIds
     * @return string[]|WP_Error
     */
    public static function replaceAlbumPersons(string $albumId, array $personIds)
    {
        if (!Validator::isUuid($albumId)) {
            return Validator::invalid('album_id', __('Mã album không hợp lệ.', 'laca'));
        }

        $cleanIds = [];
        foreach ($personIds as $pid) {
            if (!is_string($pid) || !Validator::isUuid($pid)) {
                return Validator::invalid('person_ids', __('Mã thành viên gắn với album không hợp lệ.', 'laca'));
            }
            $cleanIds[] = $pid;
        }
        $cleanIds = array_values(array_unique($cleanIds));

        if (count($cleanIds) > self::MAX_ALBUM_PERSONS) {
            return Validator::invalid(
                'person_ids',
                sprintf(
                    /* translators: %d: số người tối đa gắn vào 1 album */
                    __('Mỗi album chỉ được gắn tối đa %d người.', 'laca'),
                    self::MAX_ALBUM_PERSONS
                )
            );
        }

        global $wpdb;
        if ($cleanIds !== []) {
            $personsTable = Schema::personsTable();
            $in           = implode(',', array_fill(0, count($cleanIds), '%s'));
            $foundIds     = $wpdb->get_col(
                $wpdb->prepare("SELECT id FROM {$personsTable} WHERE id IN ({$in})", ...$cleanIds)
            );
            $foundSet = is_array($foundIds) ? array_flip(array_map('strval', $foundIds)) : [];
            foreach ($cleanIds as $pid) {
                if (!isset($foundSet[$pid])) {
                    return Validator::invalid('person_ids', __('Một hoặc nhiều thành viên gắn với album không tồn tại.', 'laca'));
                }
            }
        }

        $table = Schema::galleryAlbumPersonsTable();
        $wpdb->delete($table, ['album_id' => $albumId], ['%s']);

        foreach ($cleanIds as $pid) {
            $ok = $wpdb->insert(
                $table,
                ['album_id' => $albumId, 'person_id' => $pid],
                ['%s', '%s']
            );
            if ($ok === false) {
                return new WP_Error('giapha_server', __('Không thể lưu danh sách người liên quan của album.', 'laca'), ['status' => 500]);
            }
        }

        return $cleanIds;
    }

    public static function deleteAlbumPersonsByAlbumId(string $albumId): void
    {
        if (!Validator::isUuid($albumId)) {
            return;
        }
        global $wpdb;
        $table = Schema::galleryAlbumPersonsTable();
        $wpdb->delete($table, ['album_id' => $albumId], ['%s']);
    }

    public static function deleteAlbumPersonsByPersonId(string $personId): void
    {
        if (!Validator::isUuid($personId)) {
            return;
        }
        global $wpdb;
        $table = Schema::galleryAlbumPersonsTable();
        $wpdb->delete($table, ['person_id' => $personId], ['%s']);
    }

    /**
     * @return string[]
     */
    public static function findAlbumIdsByPersonId(string $personId): array
    {
        if (!Validator::isUuid($personId)) {
            return [];
        }
        global $wpdb;
        $table = Schema::galleryAlbumPersonsTable();
        $cols  = $wpdb->get_col(
            $wpdb->prepare("SELECT album_id FROM {$table} WHERE person_id = %s", $personId)
        );
        return is_array($cols) ? array_values(array_map('strval', $cols)) : [];
    }

    /**
     * Khôi phục liên kết album ảnh của thành viên (chỉ gắn các album còn tồn tại).
     *
     * @param string[] $albumIds
     */
    public static function restoreAlbumPersons(string $personId, array $albumIds): void
    {
        if (!Validator::isUuid($personId) || $albumIds === []) {
            return;
        }
        $clean = array_values(array_unique(array_filter(
            $albumIds,
            static fn($id): bool => is_string($id) && Validator::isUuid($id)
        )));
        if ($clean === []) {
            return;
        }
        global $wpdb;
        $albumsTable  = Schema::galleryAlbumsTable();
        $linkTable    = Schema::galleryAlbumPersonsTable();
        $placeholders = implode(', ', array_fill(0, count($clean), '%s'));
        $existingIds  = $wpdb->get_col(
            $wpdb->prepare("SELECT id FROM {$albumsTable} WHERE id IN ({$placeholders})", ...$clean)
        );
        if (!is_array($existingIds)) {
            return;
        }
        foreach ($existingIds as $aid) {
            $wpdb->query(
                $wpdb->prepare(
                    "INSERT IGNORE INTO {$linkTable} (album_id, person_id) VALUES (%s, %s)",
                    (string) $aid,
                    $personId
                )
            );
        }
    }

    /**
     * Nạp danh sách người gắn với nhiều album bằng 1 truy vấn (0 N+1).
     *
     * @param string[] $albumIds
     * @return array<string, array<int, array{id: string, full_name: string, generation: ?int}>>
     */
    public static function findPersonsSummaryByAlbumIds(array $albumIds): array
    {
        if ($albumIds === []) {
            return [];
        }
        global $wpdb;
        $linkTable    = Schema::galleryAlbumPersonsTable();
        $personsTable = Schema::personsTable();
        $in           = implode(',', array_fill(0, count($albumIds), '%s'));

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT ap.album_id, p.id, p.full_name, p.generation
                 FROM {$linkTable} ap
                 INNER JOIN {$personsTable} p ON p.id = ap.person_id
                 WHERE ap.album_id IN ({$in})
                 ORDER BY p.generation ASC, p.full_name ASC",
                ...$albumIds
            ),
            ARRAY_A
        );
        if (!is_array($rows)) {
            return [];
        }

        $map = [];
        foreach ($rows as $row) {
            $aid         = (string) $row['album_id'];
            $map[$aid][] = [
                'id'         => (string) $row['id'],
                'full_name'  => (string) $row['full_name'],
                'generation' => $row['generation'] !== null ? (int) $row['generation'] : null,
            ];
        }
        return $map;
    }

    /**
     * Nạp bản tóm tắt album đã duyệt gắn với từng thành viên cho /snapshot (2 truy vấn, 0 N+1).
     * Chỉ gồm album `approved` có ít nhất 1 ảnh `approved`. Tối đa 3 album mới nhất mỗi người.
     *
     * @return array<string, array{count: int, albums: array<int, array<string, mixed>>}>
     */
    public static function findSnapshotSummaryMap(int $signingUserId): array
    {
        global $wpdb;
        $linkTable   = Schema::galleryAlbumPersonsTable();
        $albumsTable = Schema::galleryAlbumsTable();
        $galTable    = Schema::galleryTable();

        $links = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT ap.person_id, a.id AS album_id, a.title, a.event_date, a.cover_id, a.created_at
                 FROM {$linkTable} ap
                 INNER JOIN {$albumsTable} a ON a.id = ap.album_id
                 WHERE a.status = %s
                 ORDER BY COALESCE(a.event_date, DATE(a.created_at)) DESC, a.created_at DESC",
                self::STATUS_APPROVED
            ),
            ARRAY_A
        );
        if (!is_array($links) || $links === []) {
            return [];
        }

        $albumIds = [];
        foreach ($links as $row) {
            $albumIds[(string) $row['album_id']] = true;
        }
        $uniqueAlbumIds = array_keys($albumIds);
        $in             = implode(',', array_fill(0, count($uniqueAlbumIds), '%s'));

        $imgRows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, album_id, storage_path, thumb_path, sort_order, created_at
                 FROM {$galTable}
                 WHERE album_id IN ({$in}) AND status = %s
                 ORDER BY sort_order ASC, created_at ASC",
                ...array_merge($uniqueAlbumIds, [self::STATUS_APPROVED])
            ),
            ARRAY_A
        );
        if (!is_array($imgRows) || $imgRows === []) {
            return [];
        }

        $imagesByAlbum = [];
        foreach ($imgRows as $im) {
            $aid                   = (string) $im['album_id'];
            $imagesByAlbum[$aid][] = $im;
        }

        $albumMeta = [];
        foreach ($uniqueAlbumIds as $aid) {
            $imgs = $imagesByAlbum[$aid] ?? [];
            if ($imgs === []) {
                continue;
            }
            $albumMeta[$aid] = [
                'count' => count($imgs),
                'imgs'  => $imgs,
            ];
        }

        $signedCoverCache = [];
        $resolveCover     = static function (string $aid, ?string $coverId) use (&$albumMeta, &$signedCoverCache, $signingUserId): ?string {
            if (array_key_exists($aid, $signedCoverCache)) {
                return $signedCoverCache[$aid];
            }
            $imgs = $albumMeta[$aid]['imgs'] ?? [];
            if ($imgs === []) {
                $signedCoverCache[$aid] = null;
                return null;
            }
            $chosen = $imgs[0];
            if ($coverId !== null && $coverId !== '') {
                foreach ($imgs as $im) {
                    if ((string) $im['id'] === $coverId) {
                        $chosen = $im;
                        break;
                    }
                }
            }
            $thumbPath              = isset($chosen['thumb_path']) && is_string($chosen['thumb_path']) && $chosen['thumb_path'] !== ''
                ? $chosen['thumb_path']
                : (isset($chosen['storage_path']) && is_string($chosen['storage_path']) ? $chosen['storage_path'] : null);
            $signedCoverCache[$aid] = MediaStorage::signUrl($thumbPath, $signingUserId);
            return $signedCoverCache[$aid];
        };

        $out = [];
        foreach ($links as $row) {
            $aid = (string) $row['album_id'];
            if (!isset($albumMeta[$aid])) {
                continue;
            }
            $pid = (string) $row['person_id'];
            if (!isset($out[$pid])) {
                $out[$pid] = [
                    'count'  => 0,
                    'albums' => [],
                ];
            }
            $out[$pid]['count']++;
            if (count($out[$pid]['albums']) < 3) {
                $coverId                = isset($row['cover_id']) && is_string($row['cover_id']) ? $row['cover_id'] : null;
                $out[$pid]['albums'][] = [
                    'id'              => $aid,
                    'title'           => (string) $row['title'],
                    'event_date'      => isset($row['event_date']) && $row['event_date'] !== null ? (string) $row['event_date'] : null,
                    'image_count'     => $albumMeta[$aid]['count'],
                    'cover_thumb_url' => $resolveCover($aid, $coverId),
                ];
            }
        }

        return $out;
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
     * Đếm số album đã duyệt nhưng đang có ảnh bổ sung chờ duyệt (GP-22).
     */
    public static function countPendingAdditionGroups(): int
    {
        global $wpdb;
        $albums = Schema::galleryAlbumsTable();
        $gal    = Schema::galleryTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT COUNT(*) FROM {$albums} a
                 WHERE a.status = %s
                   AND EXISTS (SELECT 1 FROM {$gal} g WHERE g.album_id = a.id AND g.status = %s)",
                self::STATUS_APPROVED,
                self::STATUS_PENDING
            )
        );
    }

    /**
     * Tổng số nhóm ảnh cần duyệt (album mới chờ duyệt + album đã duyệt có ảnh bổ sung chờ duyệt).
     */
    public static function countAllPendingGroups(): int
    {
        return self::countPendingAlbums() + self::countPendingAdditionGroups();
    }

    /**
     * Lấy danh sách ảnh bổ sung chờ duyệt gom theo từng album đã duyệt (batch query, 0 N+1 — GP-22).
     *
     * @return array<int, array{album: array<string, mixed>, images: array<int, array<string, mixed>>}>
     */
    public static function findPendingAdditions(int $signingUserId, int $ttlDays): array
    {
        global $wpdb;
        $albumsTable = Schema::galleryAlbumsTable();
        $galTable    = Schema::galleryTable();

        $pendingRows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT g.* FROM {$galTable} g
                 INNER JOIN {$albumsTable} a ON a.id = g.album_id
                 WHERE a.status = %s AND g.status = %s
                 ORDER BY g.created_at DESC",
                self::STATUS_APPROVED,
                self::STATUS_PENDING
            ),
            ARRAY_A
        );

        if (!is_array($pendingRows) || $pendingRows === []) {
            return [];
        }

        $groupedImages = [];
        $photoIds      = [];
        foreach ($pendingRows as $row) {
            $aid = (string) ($row['album_id'] ?? '');
            if ($aid === '') {
                continue;
            }
            $groupedImages[$aid][] = $row;
            $photoIds[]            = (string) $row['id'];
        }

        $albumIds = array_keys($groupedImages);
        if ($albumIds === []) {
            return [];
        }

        $in        = implode(',', array_fill(0, count($albumIds), '%s'));
        $albumRows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT a.*,
                        (SELECT COUNT(*) FROM {$galTable} ga WHERE ga.album_id = a.id AND ga.status = %s) AS approved_count
                 FROM {$albumsTable} a
                 WHERE a.id IN ({$in})",
                self::STATUS_APPROVED,
                ...$albumIds
            ),
            ARRAY_A
        );

        $albumsById = [];
        if (is_array($albumRows)) {
            foreach ($albumRows as $aRow) {
                $albumsById[(string) $aRow['id']] = $aRow;
            }
        }

        $approvedImagesMap = self::findImagesByAlbumIds($albumIds, self::STATUS_APPROVED);
        $tagsMap           = GalleryRepository::findTagsByItemIds($photoIds);
        $now               = time();
        $out               = [];

        foreach ($albumIds as $aid) {
            $albumRow = $albumsById[$aid] ?? null;
            if ($albumRow === null) {
                continue;
            }

            $coverUrl     = '';
            $approvedImgs = $approvedImagesMap[$aid] ?? [];
            $coverId      = (string) ($albumRow['cover_id'] ?? '');
            $coverRow     = null;
            if ($coverId !== '') {
                foreach ($approvedImgs as $ai) {
                    if ((string) $ai['id'] === $coverId) {
                        $coverRow = $ai;
                        break;
                    }
                }
            }
            if ($coverRow === null && $approvedImgs !== []) {
                $coverRow = $approvedImgs[0];
            }
            if ($coverRow !== null) {
                $cPath = (string) (($coverRow['thumb_path'] ?? '') ?: ($coverRow['storage_path'] ?? ''));
                if ($cPath !== '') {
                    $coverUrl = MediaStorage::signUrl($cPath, $signingUserId);
                }
            }

            $formattedImgs = [];
            foreach ($groupedImages[$aid] as $imgRow) {
                $iid       = (string) $imgRow['id'];
                $formatted = GalleryRepository::formatForApi($imgRow, $tagsMap[$iid] ?? [], $signingUserId, true);
                $createdTs = !empty($imgRow['created_at']) ? strtotime((string) $imgRow['created_at']) : $now;
                $elapsed   = max(0, (int) floor(($now - ($createdTs ?: $now)) / DAY_IN_SECONDS));
                $formatted['days_left'] = max(0, $ttlDays - $elapsed);
                $formattedImgs[]        = $formatted;
            }

            $out[] = [
                'album'  => [
                    'id'             => $aid,
                    'title'          => (string) ($albumRow['title'] ?? ''),
                    'category'       => $albumRow['category'] !== null ? (string) $albumRow['category'] : null,
                    'event_date'     => $albumRow['event_date'] !== null ? (string) $albumRow['event_date'] : null,
                    'cover_url'      => $coverUrl,
                    'approved_count' => (int) ($albumRow['approved_count'] ?? count($approvedImgs)),
                ],
                'images' => $formattedImgs,
            ];
        }

        return $out;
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
        if ($status === 'all' || $status === '') {
            $cols = $wpdb->get_col(
                "SELECT DISTINCT YEAR(COALESCE(a.event_date, DATE(a.created_at))) AS yr
                 FROM {$albums} a
                 ORDER BY yr DESC"
            );
        } else {
            $cols = $wpdb->get_col(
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
        }
        if (!is_array($cols)) {
            return [];
        }
        return array_values(array_filter(array_map('intval', $cols), static fn(int $y): bool => $y >= 1900 && $y <= 2100));
    }

    /**
     * Chuẩn hoá album + danh sách ảnh cho REST API (áp R2: chỉ trả submitter_* cho quản trị).
     *
     * @param array<string, mixed>                                                      $albumRow
     * @param array<int, array<string, mixed>>                                          $imageRows
     * @param array<string, string[]>                                                   $tagsMap
     * @param array<int, array{id: string, full_name: string, generation: ?int}>        $albumPersons
     * @param array<string, int>|null                                                   $viewCountsMap
     * @return array<string, mixed>
     */
    public static function formatAlbumForApi(
        array $albumRow,
        array $imageRows,
        array $tagsMap,
        int $signingUserId,
        bool $includeAdminMeta = false,
        array $albumPersons = [],
        ?array $viewCountsMap = null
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

        $albumId   = (string) $albumRow['id'];
        $personIds = array_map(static fn(array $p): string => (string) $p['id'], $albumPersons);

        $out = [
            'id'          => $albumId,
            'title'       => (string) $albumRow['title'],
            'description' => isset($albumRow['description']) && $albumRow['description'] !== null ? (string) $albumRow['description'] : null,
            'category'    => isset($albumRow['category']) && $albumRow['category'] !== null ? (string) $albumRow['category'] : null,
            'event_date'  => isset($albumRow['event_date']) && $albumRow['event_date'] !== null ? (string) $albumRow['event_date'] : null,
            'cover_id'    => $coverId,
            'person_ids'  => $personIds,
            'persons'     => $albumPersons,
            'image_count' => count($images),
            'view_count'  => $viewCountsMap !== null ? (int) ($viewCountsMap[$albumId] ?? 0) : 0,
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
