<?php
/**
 * Repository truy vấn bảng wp_gp_gallery và wp_gp_gallery_persons.
 *
 * v1.1.0 (GP-08): hỗ trợ trạng thái duyệt (pending/approved/rejected), phân loại,
 * ngày chụp taken_at, thumbnail thumb_path, kích thước width/height/bytes, người gửi.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Auth\Capabilities;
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

    public const STATUS_PENDING  = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';

    /**
     * Lấy trang thư viện ảnh kèm danh sách person_ids (không N+1).
     * Mặc định chỉ trả ảnh `approved` trừ khi truyền `$filters['status']`.
     *
     * @param array<string, mixed> $filters category, year, month, status
     * @return array{items: array<int, array<string, mixed>>, page: int, pageCount: int, total: int, years: int[]}
     */
    public static function paginate(
        int $page,
        int $perPage,
        ?string $memberId,
        int $signingUserId,
        array $filters = []
    ): array {
        global $wpdb;

        $galleryTable = Schema::galleryTable();
        $tagsTable    = Schema::galleryPersonsTable();

        $perPage = max(1, min(self::MAX_PAGE_SIZE, $perPage));
        $page    = max(1, $page);

        $status   = isset($filters['status']) && is_string($filters['status']) && $filters['status'] !== ''
            ? $filters['status']
            : self::STATUS_APPROVED;
        $category = isset($filters['category']) && is_string($filters['category']) ? trim($filters['category']) : '';
        $year     = isset($filters['year']) && is_numeric($filters['year']) ? (int) $filters['year'] : 0;
        $month    = isset($filters['month']) && is_numeric($filters['month']) ? (int) $filters['month'] : 0;

        $join   = '';
        $where  = [];
        $params = [];

        if ($memberId !== null && Validator::isUuid($memberId)) {
            $join     = "INNER JOIN {$tagsTable} t ON t.gallery_item_id = g.id";
            $where[]  = 't.person_id = %s';
            $params[] = $memberId;
        }

        if ($status !== 'all') {
            $where[]  = 'g.status = %s';
            $params[] = $status;
        }

        if ($category !== '') {
            $where[]  = 'g.category = %s';
            $params[] = $category;
        }

        if ($year >= 1900 && $year <= 2200) {
            $where[]  = 'YEAR(COALESCE(g.taken_at, g.event_date, DATE(g.created_at))) = %d';
            $params[] = $year;
            if ($month >= 1 && $month <= 12) {
                $where[]  = 'MONTH(COALESCE(g.taken_at, g.event_date, DATE(g.created_at))) = %d';
                $params[] = $month;
            }
        }

        $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

        $countSql = "SELECT COUNT(*) FROM {$galleryTable} g {$join} {$whereSql}";
        $total    = (int) ($params !== [] ? $wpdb->get_var($wpdb->prepare($countSql, ...$params)) : $wpdb->get_var($countSql));

        $pageCount = max(1, (int) ceil($total / $perPage));
        $page      = min($page, $pageCount);
        $offset    = ($page - 1) * $perPage;

        $listSql    = "SELECT g.* FROM {$galleryTable} g {$join} {$whereSql} ORDER BY COALESCE(g.taken_at, g.event_date, DATE(g.created_at)) DESC, g.created_at DESC, g.id DESC LIMIT %d OFFSET %d";
        $listParams = array_merge($params, [$perPage, $offset]);
        $rows       = $wpdb->get_results($wpdb->prepare($listSql, ...$listParams), ARRAY_A);

        $yearsSql = $status === 'all'
            ? "SELECT DISTINCT YEAR(COALESCE(taken_at, event_date, DATE(created_at))) AS y FROM {$galleryTable} ORDER BY y DESC"
            : $wpdb->prepare(
                "SELECT DISTINCT YEAR(COALESCE(taken_at, event_date, DATE(created_at))) AS y FROM {$galleryTable} WHERE status = %s ORDER BY y DESC",
                $status
            );
        $rawYears = $wpdb->get_col($yearsSql);
        $years    = array_values(array_filter(array_map('intval', is_array($rawYears) ? $rawYears : []), static fn(int $y): bool => $y > 0));

        if (!is_array($rows) || $rows === []) {
            return [
                'items'     => [],
                'page'      => $page,
                'pageCount' => $pageCount,
                'total'     => $total,
                'years'     => $years,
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
            'years'     => $years,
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
     * Tìm ảnh chờ duyệt quá hạn TTL (dùng cho cron tự xoá, theo lô <= 200).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findExpiredPending(int $ttlDays, int $limit = 200): array
    {
        global $wpdb;
        $table  = Schema::galleryTable();
        $cutoff = gmdate('Y-m-d H:i:s', time() - max(1, $ttlDays) * DAY_IN_SECONDS);
        $rows   = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE status = %s AND created_at < %s ORDER BY created_at ASC LIMIT %d",
                self::STATUS_PENDING,
                $cutoff,
                max(1, min(200, $limit))
            ),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    public static function countPending(): int
    {
        global $wpdb;
        $table = Schema::galleryTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare("SELECT COUNT(*) FROM {$table} WHERE status = %s", self::STATUS_PENDING)
        );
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
        $id    = isset($data['id']) && Validator::isUuid($data['id']) ? (string) $data['id'] : wp_generate_uuid4();
        $now   = gmdate('Y-m-d H:i:s');

        $status = isset($data['status']) && in_array($data['status'], [self::STATUS_PENDING, self::STATUS_APPROVED, self::STATUS_REJECTED], true)
            ? (string) $data['status']
            : self::STATUS_APPROVED;

        $columns = [
            'id'                => ['%s', $id],
            'album_id'          => ['%s', $data['album_id'] ?? null],
            'sort_order'        => ['%d', isset($data['sort_order']) ? (int) $data['sort_order'] : 0],
            'title'             => ['%s', (string) $data['title']],
            'description'       => ['%s', $data['description'] ?? null],
            'storage_path'      => ['%s', (string) $data['storage_path']],
            'event_date'        => ['%s', $data['event_date'] ?? null],
            'status'            => ['%s', $status],
            'category'          => ['%s', $data['category'] ?? null],
            'taken_at'          => ['%s', $data['taken_at'] ?? null],
            'thumb_path'        => ['%s', $data['thumb_path'] ?? null],
            'width'             => ['%d', isset($data['width']) ? (int) $data['width'] : null],
            'height'            => ['%d', isset($data['height']) ? (int) $data['height'] : null],
            'bytes'             => ['%d', isset($data['bytes']) ? (int) $data['bytes'] : null],
            'submitter_name'    => ['%s', $data['submitter_name'] ?? null],
            'submitter_contact' => ['%s', $data['submitter_contact'] ?? null],
            'submission_id'     => ['%s', $data['submission_id'] ?? null],
            'approved_by'       => ['%d', isset($data['approved_by']) && (int) $data['approved_by'] > 0 ? (int) $data['approved_by'] : ($status === self::STATUS_APPROVED && $createdBy > 0 ? $createdBy : null)],
            'approved_at'       => ['%s', $data['approved_at'] ?? ($status === self::STATUS_APPROVED ? $now : null)],
            'created_by'        => ['%d', $createdBy > 0 ? $createdBy : null],
            'created_at'        => ['%s', $now],
        ];

        $colNames     = [];
        $placeholders = [];
        $values       = [];
        foreach ($columns as $col => [$fmt, $val]) {
            $colNames[] = $col;
            if ($val === null) {
                $placeholders[] = 'NULL';
            } else {
                $placeholders[] = $fmt;
                $values[]       = $val;
            }
        }

        $sql = sprintf(
            'INSERT INTO %s (%s) VALUES (%s)',
            $table,
            implode(', ', $colNames),
            implode(', ', $placeholders)
        );
        $ok = $wpdb->query($wpdb->prepare($sql, ...$values));
        if ($ok === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] GalleryRepository::insert error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể lưu ảnh vào thư viện.', 'laca'), ['status' => 500]);
        }

        $created = self::findById($id) ?? ['id' => $id];
        \App\GiaPha\Services\AuditLog::record('gallery', $id, 'create', null, $created, $status === self::STATUS_PENDING ? 'submission' : 'app');
        return $created;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table   = Schema::galleryTable();
        $allowed = [
            'album_id'    => '%s',
            'sort_order'  => '%d',
            'title'       => '%s',
            'description' => '%s',
            'event_date'  => '%s',
            'status'      => '%s',
            'category'    => '%s',
            'taken_at'    => '%s',
            'storage_path'=> '%s',
            'thumb_path'  => '%s',
            'width'       => '%d',
            'height'      => '%d',
            'bytes'       => '%d',
            'approved_by' => '%d',
            'approved_at' => '%s',
        ];
        $sets   = [];
        $values = [];

        foreach ($allowed as $col => $fmt) {
            if (!array_key_exists($col, $data)) {
                continue;
            }
            if ($data[$col] === null) {
                $sets[] = "{$col} = NULL";
            } else {
                $sets[]   = "{$col} = {$fmt}";
                $values[] = $fmt === '%d' ? (int) $data[$col] : (string) $data[$col];
            }
        }

        $before = self::findById($id);
        if ($sets !== []) {
            $values[] = $id;
            $ok       = $wpdb->query(
                $wpdb->prepare("UPDATE {$table} SET " . implode(', ', $sets) . ' WHERE id = %s', ...$values)
            );
            if ($ok === false) {
                if (defined('WP_DEBUG') && WP_DEBUG) {
                    error_log('[giapha] GalleryRepository::update error: ' . $wpdb->last_error);
                }
                return new WP_Error('giapha_server', __('Không thể cập nhật thông tin ảnh.', 'laca'), ['status' => 500]);
            }
        }

        $row = self::findById($id);
        if ($row !== null && $sets !== []) {
            \App\GiaPha\Services\AuditLog::record('gallery', $id, 'update', $before, $row, 'app');
        }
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

        $before  = self::findById($id);
        $wpdb->delete($tagsTable, ['gallery_item_id' => $id], ['%s']);
        $deleted = $wpdb->delete($galleryTable, ['id' => $id], ['%s']);
        if ($deleted === false) {
            return new WP_Error('giapha_server', __('Không thể xoá ảnh khỏi thư viện.', 'laca'), ['status' => 500]);
        }

        if ($deleted > 0) {
            \App\GiaPha\Services\AuditLog::record('gallery', $id, 'delete', $before, null, 'app');
        }

        return $deleted > 0;
    }

    /**
     * @param array<string, mixed> $row
     * @param string[]             $personIds
     * @return array<string, mixed>
     */
    public static function formatForApi(
        array $row,
        array $personIds,
        int $signingUserId,
        ?bool $includeAdminMeta = null
    ): array {
        $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
        $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) && $row['thumb_path'] !== ''
            ? $row['thumb_path']
            : $storagePath;
        $signedUrl   = MediaStorage::signUrl($storagePath, $signingUserId) ?? '';
        $thumbUrl    = MediaStorage::signUrl($thumbPath, $signingUserId) ?? $signedUrl;
        $isAdmin     = $includeAdminMeta ?? Capabilities::can(Capabilities::CAP_MANAGE);

        $out = [
            'id'          => (string) $row['id'],
            'album_id'    => isset($row['album_id']) && $row['album_id'] !== null ? (string) $row['album_id'] : null,
            'sort_order'  => isset($row['sort_order']) ? (int) $row['sort_order'] : 0,
            'title'       => (string) $row['title'],
            'description' => isset($row['description']) && $row['description'] !== null ? (string) $row['description'] : null,
            'image_url'   => $signedUrl,
            'thumb_url'   => $thumbUrl,
            'event_date'  => isset($row['event_date']) && $row['event_date'] !== null ? (string) $row['event_date'] : null,
            'taken_at'    => isset($row['taken_at']) && $row['taken_at'] !== null ? (string) $row['taken_at'] : null,
            'status'      => isset($row['status']) && is_string($row['status']) && $row['status'] !== '' ? $row['status'] : self::STATUS_APPROVED,
            'category'    => isset($row['category']) && $row['category'] !== null ? (string) $row['category'] : null,
            'width'       => isset($row['width']) && $row['width'] !== null ? (int) $row['width'] : null,
            'height'      => isset($row['height']) && $row['height'] !== null ? (int) $row['height'] : null,
            'bytes'       => isset($row['bytes']) && $row['bytes'] !== null ? (int) $row['bytes'] : null,
            'approved_at' => Validator::formatUtcIso(isset($row['approved_at']) ? (string) $row['approved_at'] : null),
            'created_at'  => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null) ?? '',
            'person_ids'  => array_values($personIds),
        ];

        // R2: Chỉ trả thông tin người gửi & đường dẫn nội bộ cho quản trị viên (giapha_manage)
        if ($isAdmin) {
            $createdBy                = isset($row['created_by']) && $row['created_by'] !== null && (int) $row['created_by'] > 0
                ? (string) (int) $row['created_by']
                : null;
            $out['storage_path']      = $storagePath;
            $out['submitter_name']    = isset($row['submitter_name']) && $row['submitter_name'] !== null ? (string) $row['submitter_name'] : null;
            $out['submitter_contact'] = isset($row['submitter_contact']) && $row['submitter_contact'] !== null ? (string) $row['submitter_contact'] : null;
            $out['submission_id']     = isset($row['submission_id']) && $row['submission_id'] !== null ? (string) $row['submission_id'] : null;
            $out['created_by']        = $createdBy;
        }

        return $out;
    }
}
