<?php
/**
 * Truy vấn CRUD cho bảng wp_gp_documents và wp_gp_document_pages (GP-11 A).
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

final class DocumentRepository
{
    public const KINDS        = ['gia_pha', 'to_tau', 'sac_phong', 'van_bia', 'khac'];
    public const VISIBILITIES = ['public', 'members'];

    /**
     * Danh sách tài liệu kèm số trang & ảnh bìa (đúng 2 query, không N+1).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findAllWithMeta(bool $includeMembers, int $signingUserId): array
    {
        global $wpdb;
        $docsTable  = Schema::documentsTable();
        $pagesTable = Schema::documentPagesTable();

        $where = $includeMembers ? '' : "WHERE visibility = 'public'";
        $docs  = $wpdb->get_results("SELECT * FROM {$docsTable} {$where} ORDER BY sort_order ASC, created_at DESC, id ASC", ARRAY_A);
        if (!is_array($docs) || $docs === []) {
            return [];
        }

        $docIds       = array_map(static fn(array $d): string => (string) $d['id'], $docs);
        $placeholders = implode(', ', array_fill(0, count($docIds), '%s'));

        $pageRows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, document_id, page_label, sort_order, storage_path, thumb_path
                 FROM {$pagesTable}
                 WHERE document_id IN ({$placeholders})
                 ORDER BY sort_order ASC, created_at ASC",
                ...$docIds
            ),
            ARRAY_A
        );

        $countByDoc = [];
        $firstByDoc = [];
        $pageById   = [];
        if (is_array($pageRows)) {
            foreach ($pageRows as $p) {
                $did = (string) $p['document_id'];
                $pid = (string) $p['id'];
                $countByDoc[$did] = ($countByDoc[$did] ?? 0) + 1;
                if (!isset($firstByDoc[$did])) {
                    $firstByDoc[$did] = $p;
                }
                $pageById[$pid] = $p;
            }
        }

        $items = [];
        foreach ($docs as $doc) {
            $did        = (string) $doc['id'];
            $coverId    = !empty($doc['cover_page_id']) ? (string) $doc['cover_page_id'] : '';
            $coverPage  = ($coverId !== '' && isset($pageById[$coverId])) ? $pageById[$coverId] : ($firstByDoc[$did] ?? null);
            $coverPath  = $coverPage ? ((string) ($coverPage['thumb_path'] ?: $coverPage['storage_path'])) : null;
            $coverUrl   = $coverPath ? MediaStorage::signUrl($coverPath, $signingUserId) : null;

            $items[] = [
                'id'            => $did,
                'title'         => (string) ($doc['title'] ?? ''),
                'kind'          => (string) ($doc['kind'] ?? 'gia_pha'),
                'author'        => isset($doc['author']) && $doc['author'] !== '' ? (string) $doc['author'] : null,
                'date_text'     => isset($doc['date_text']) && $doc['date_text'] !== '' ? (string) $doc['date_text'] : null,
                'description'   => isset($doc['description']) && $doc['description'] !== '' ? (string) $doc['description'] : null,
                'visibility'    => (string) ($doc['visibility'] ?? 'public'),
                'cover_page_id' => $coverId !== '' ? $coverId : null,
                'cover_url'     => $coverUrl,
                'page_count'    => $countByDoc[$did] ?? 0,
                'sort_order'    => (int) ($doc['sort_order'] ?? 0),
                'created_at'    => Validator::formatUtcIso(isset($doc['created_at']) ? (string) $doc['created_at'] : null),
                'updated_at'    => Validator::formatUtcIso(isset($doc['updated_at']) ? (string) $doc['updated_at'] : null),
            ];
        }

        return $items;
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
        $table = Schema::documentsTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findPages(string $documentId): array
    {
        global $wpdb;
        $table = Schema::documentPagesTable();
        $rows  = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE document_id = %s ORDER BY sort_order ASC, created_at ASC, id ASC",
                $documentId
            ),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findPageById(string $pageId): ?array
    {
        if (!Validator::isUuid($pageId)) {
            return null;
        }
        global $wpdb;
        $table = Schema::documentPagesTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $pageId), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insertDocument(array $data)
    {
        global $wpdb;
        $table = Schema::documentsTable();
        $id    = wp_generate_uuid4();
        $now   = current_time('mysql', true);

        $ok = $wpdb->insert(
            $table,
            [
                'id'            => $id,
                'title'         => (string) $data['title'],
                'kind'          => (string) ($data['kind'] ?? 'gia_pha'),
                'author'        => $data['author'] ?? null,
                'date_text'     => $data['date_text'] ?? null,
                'description'   => $data['description'] ?? null,
                'visibility'    => (string) ($data['visibility'] ?? 'public'),
                'cover_page_id' => $data['cover_page_id'] ?? null,
                'sort_order'    => (int) ($data['sort_order'] ?? 0),
                'created_at'    => $now,
                'updated_at'    => $now,
            ],
            ['%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s']
        );

        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể tạo tư liệu.', 'laca'), ['status' => 500]);
        }

        return self::findById($id) ?? [];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function updateDocument(string $id, array $data)
    {
        global $wpdb;
        $table   = Schema::documentsTable();
        $fields  = ['updated_at' => current_time('mysql', true)];
        $formats = ['%s'];

        foreach (['title', 'kind', 'author', 'date_text', 'description', 'visibility', 'cover_page_id'] as $col) {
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
            return new WP_Error('giapha_server', __('Không thể cập nhật tư liệu.', 'laca'), ['status' => 500]);
        }
        return self::findById($id) ?? [];
    }

    /**
     * Xoá tài liệu cùng mọi trang và liên kết nguồn; trả về danh sách đường dẫn file cần xoá.
     *
     * @return string[]
     */
    public static function deleteDocument(string $id): array
    {
        global $wpdb;
        $docsTable    = Schema::documentsTable();
        $pagesTable   = Schema::documentPagesTable();
        $sourcesTable = Schema::personSourcesTable();

        $pages = self::findPages($id);
        $paths = [];
        foreach ($pages as $p) {
            if (!empty($p['storage_path'])) {
                $paths[] = (string) $p['storage_path'];
            }
            if (!empty($p['thumb_path']) && $p['thumb_path'] !== $p['storage_path']) {
                $paths[] = (string) $p['thumb_path'];
            }
        }

        $wpdb->delete($sourcesTable, ['document_id' => $id], ['%s']);
        $wpdb->delete($pagesTable, ['document_id' => $id], ['%s']);
        $wpdb->delete($docsTable, ['id' => $id], ['%s']);

        return $paths;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insertPage(array $data)
    {
        global $wpdb;
        $table = Schema::documentPagesTable();
        $id    = wp_generate_uuid4();
        $now   = current_time('mysql', true);

        $ok = $wpdb->insert(
            $table,
            [
                'id'           => $id,
                'document_id'  => (string) $data['document_id'],
                'page_label'   => (string) $data['page_label'],
                'sort_order'   => (int) ($data['sort_order'] ?? 0),
                'storage_path' => (string) $data['storage_path'],
                'thumb_path'   => $data['thumb_path'] ?? null,
                'width'        => isset($data['width']) ? (int) $data['width'] : null,
                'height'       => isset($data['height']) ? (int) $data['height'] : null,
                'transcript'   => $data['transcript'] ?? null,
                'created_at'   => $now,
                'updated_at'   => $now,
            ],
            ['%s', '%s', '%s', '%d', '%s', '%s', '%d', '%d', '%s', '%s', '%s']
        );

        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể lưu trang tư liệu.', 'laca'), ['status' => 500]);
        }

        return self::findPageById($id) ?? [];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function updatePage(string $pageId, array $data)
    {
        global $wpdb;
        $table   = Schema::documentPagesTable();
        $fields  = ['updated_at' => current_time('mysql', true)];
        $formats = ['%s'];

        foreach (['page_label', 'storage_path', 'thumb_path', 'transcript'] as $col) {
            if (array_key_exists($col, $data)) {
                $fields[$col] = $data[$col];
                $formats[]    = '%s';
            }
        }
        if (array_key_exists('sort_order', $data)) {
            $fields['sort_order'] = (int) $data['sort_order'];
            $formats[]            = '%d';
        }

        $ok = $wpdb->update($table, $fields, ['id' => $pageId], $formats, ['%s']);
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể cập nhật trang tư liệu.', 'laca'), ['status' => 500]);
        }
        return self::findPageById($pageId) ?? [];
    }

    /**
     * Xoá 1 trang tư liệu cùng các nguồn trỏ vào trang đó; trả danh sách đường dẫn file cần xoá.
     *
     * @return string[]
     */
    public static function deletePage(string $pageId): array
    {
        global $wpdb;
        $page = self::findPageById($pageId);
        if ($page === null) {
            return [];
        }

        $paths = [];
        if (!empty($page['storage_path'])) {
            $paths[] = (string) $page['storage_path'];
        }
        if (!empty($page['thumb_path']) && $page['thumb_path'] !== $page['storage_path']) {
            $paths[] = (string) $page['thumb_path'];
        }

        $wpdb->delete(Schema::personSourcesTable(), ['page_id' => $pageId], ['%s']);
        $wpdb->delete(Schema::documentPagesTable(), ['id' => $pageId], ['%s']);

        $docId = (string) $page['document_id'];
        $doc   = self::findById($docId);
        if ($doc !== null && (string) ($doc['cover_page_id'] ?? '') === $pageId) {
            $remaining = self::findPages($docId);
            $nextCover = $remaining !== [] ? (string) $remaining[0]['id'] : null;
            self::updateDocument($docId, ['cover_page_id' => $nextCover]);
        }

        return $paths;
    }

    /**
     * @param string[] $orderedIds
     */
    public static function reorderPages(string $documentId, array $orderedIds): void
    {
        global $wpdb;
        $table = Schema::documentPagesTable();
        $now   = current_time('mysql', true);
        foreach (array_values($orderedIds) as $index => $pid) {
            if (!is_string($pid) || !Validator::isUuid($pid)) {
                continue;
            }
            $wpdb->update(
                $table,
                ['sort_order' => $index, 'updated_at' => $now],
                ['id' => $pid, 'document_id' => $documentId],
                ['%d', '%s'],
                ['%s', '%s']
            );
        }
    }

    /**
     * @param array<string, mixed>              $row
     * @param array<int, array<string, mixed>>  $attachedPersons
     * @return array<string, mixed>
     */
    public static function formatPageForApi(array $row, int $signingUserId, array $attachedPersons = []): array
    {
        $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : null;
        $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) && $row['thumb_path'] !== ''
            ? $row['thumb_path']
            : $storagePath;

        return [
            'id'           => (string) ($row['id'] ?? ''),
            'document_id'  => (string) ($row['document_id'] ?? ''),
            'page_label'   => (string) ($row['page_label'] ?? ''),
            'sort_order'   => (int) ($row['sort_order'] ?? 0),
            'image_url'    => MediaStorage::signUrl($storagePath, $signingUserId),
            'thumb_url'    => MediaStorage::signUrl($thumbPath, $signingUserId),
            'width'        => isset($row['width']) && $row['width'] !== null ? (int) $row['width'] : null,
            'height'       => isset($row['height']) && $row['height'] !== null ? (int) $row['height'] : null,
            'transcript'   => isset($row['transcript']) && $row['transcript'] !== '' ? (string) $row['transcript'] : null,
            'persons'      => $attachedPersons,
            'created_at'   => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
            'updated_at'   => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
        ];
    }
}
