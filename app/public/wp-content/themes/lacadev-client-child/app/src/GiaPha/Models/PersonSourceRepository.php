<?php
/**
 * Truy vấn CRUD bảng wp_gp_person_sources (nguồn tư liệu gắn với thành viên, GP-11 A).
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

final class PersonSourceRepository
{
    public const FIELDS = ['all', 'name', 'birth', 'death', 'relations', 'note'];

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        if (!Validator::isUuid($id)) {
            return null;
        }
        global $wpdb;
        $table = Schema::personSourcesTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * Danh sách nguồn tư liệu của 1 thành viên (đúng 1 query JOIN documents + pages).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findByPersonId(string $personId, bool $includeMembers): array
    {
        if (!Validator::isUuid($personId)) {
            return [];
        }
        global $wpdb;
        $srcTable  = Schema::personSourcesTable();
        $docTable  = Schema::documentsTable();
        $pageTable = Schema::documentPagesTable();

        $visClause = $includeMembers ? '' : "AND d.visibility = 'public'";
        $sql       = $wpdb->prepare(
            "SELECT s.*, d.title AS document_title, d.kind AS document_kind, d.date_text AS document_date_text,
                    d.visibility AS document_visibility, p.page_label AS page_label
             FROM {$srcTable} s
             INNER JOIN {$docTable} d ON d.id = s.document_id
             LEFT JOIN {$pageTable} p ON p.id = s.page_id
             WHERE s.person_id = %s {$visClause}
             ORDER BY d.sort_order ASC, p.sort_order ASC, s.created_at ASC",
            $personId
        );
        $rows = $wpdb->get_results($sql, ARRAY_A);
        if (!is_array($rows)) {
            return [];
        }

        return array_map([self::class, 'formatJoinedRow'], $rows);
    }

    /**
     * Toàn bộ người được gắn trong 1 tài liệu, nhóm theo page_id (đúng 1 query JOIN persons, không N+1).
     *
     * @return array<string, array<int, array<string, mixed>>>
     */
    public static function findAttachedPersonsByDocument(string $documentId): array
    {
        global $wpdb;
        $srcTable     = Schema::personSourcesTable();
        $personsTable = Schema::personsTable();

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT s.id AS source_id, s.page_id, s.person_id, s.field, s.quote,
                        per.full_name, per.generation, per.gender
                 FROM {$srcTable} s
                 INNER JOIN {$personsTable} per ON per.id = s.person_id
                 WHERE s.document_id = %s
                 ORDER BY per.generation ASC, per.full_name ASC, s.created_at ASC",
                $documentId
            ),
            ARRAY_A
        );

        $byPage = [];
        if (!is_array($rows)) {
            return $byPage;
        }
        foreach ($rows as $r) {
            $key = !empty($r['page_id']) ? (string) $r['page_id'] : '__document__';
            $byPage[$key][] = [
                'source_id'  => (string) $r['source_id'],
                'person_id'  => (string) $r['person_id'],
                'full_name'  => (string) $r['full_name'],
                'generation' => $r['generation'] !== null ? (int) $r['generation'] : null,
                'gender'     => (string) $r['gender'],
                'field'      => (string) $r['field'],
                'quote'      => isset($r['quote']) && $r['quote'] !== '' ? (string) $r['quote'] : null,
            ];
        }
        return $byPage;
    }

    /**
     * Tóm tắt nguồn đầu tiên của từng thành viên cho snapshot (đúng 1 query — không N+1).
     *
     * @return array<string, array{document_id: string, document_title: string, page_label: ?string, count: int}>
     */
    public static function findSummaryMap(bool $includeMembers): array
    {
        global $wpdb;
        $srcTable  = Schema::personSourcesTable();
        $docTable  = Schema::documentsTable();
        $pageTable = Schema::documentPagesTable();

        $visClause = $includeMembers ? '' : "WHERE d.visibility = 'public'";
        $rows      = $wpdb->get_results(
            "SELECT s.person_id, s.document_id, d.title AS document_title, p.page_label AS page_label
             FROM {$srcTable} s
             INNER JOIN {$docTable} d ON d.id = s.document_id
             LEFT JOIN {$pageTable} p ON p.id = s.page_id
             {$visClause}
             ORDER BY d.sort_order ASC, p.sort_order ASC, s.created_at ASC",
            ARRAY_A
        );

        $map = [];
        if (!is_array($rows)) {
            return $map;
        }
        foreach ($rows as $r) {
            $pid = (string) ($r['person_id'] ?? '');
            if ($pid === '') {
                continue;
            }
            if (!isset($map[$pid])) {
                $map[$pid] = [
                    'document_id'    => (string) $r['document_id'],
                    'document_title' => (string) $r['document_title'],
                    'page_label'     => isset($r['page_label']) && $r['page_label'] !== '' ? (string) $r['page_label'] : null,
                    'count'          => 1,
                ];
            } else {
                $map[$pid]['count']++;
            }
        }
        return $map;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data)
    {
        global $wpdb;
        $table = Schema::personSourcesTable();
        $id    = wp_generate_uuid4();
        $now   = current_time('mysql', true);

        $ok = $wpdb->insert(
            $table,
            [
                'id'          => $id,
                'person_id'   => (string) $data['person_id'],
                'document_id' => (string) $data['document_id'],
                'page_id'     => !empty($data['page_id']) ? (string) $data['page_id'] : null,
                'field'       => (string) ($data['field'] ?? 'all'),
                'quote'       => isset($data['quote']) && $data['quote'] !== '' ? (string) $data['quote'] : null,
                'created_at'  => $now,
                'updated_at'  => $now,
            ],
            ['%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s']
        );

        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể lưu nguồn tư liệu.', 'laca'), ['status' => 500]);
        }
        return self::findJoinedById($id) ?? (self::findById($id) ?? []);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table   = Schema::personSourcesTable();
        $fields  = ['updated_at' => current_time('mysql', true)];
        $formats = ['%s'];

        foreach (['page_id', 'field', 'quote'] as $col) {
            if (array_key_exists($col, $data)) {
                $fields[$col] = $data[$col];
                $formats[]    = '%s';
            }
        }

        $ok = $wpdb->update($table, $fields, ['id' => $id], $formats, ['%s']);
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể cập nhật nguồn tư liệu.', 'laca'), ['status' => 500]);
        }
        return self::findJoinedById($id) ?? (self::findById($id) ?? []);
    }

    public static function delete(string $id): bool
    {
        global $wpdb;
        $deleted = $wpdb->delete(Schema::personSourcesTable(), ['id' => $id], ['%s']);
        return $deleted !== false && $deleted > 0;
    }

    public static function deleteByPersonId(string $personId): void
    {
        global $wpdb;
        $wpdb->delete(Schema::personSourcesTable(), ['person_id' => $personId], ['%s']);
    }

    /**
     * Đọc các dòng thô wp_gp_person_sources để đóng gói khôi phục khi xoá thành viên (GP-12 E.3).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findRawByPersonId(string $personId): array
    {
        if (!Validator::isUuid($personId)) {
            return [];
        }
        global $wpdb;
        $table = Schema::personSourcesTable();
        $rows  = $wpdb->get_results(
            $wpdb->prepare("SELECT * FROM {$table} WHERE person_id = %s ORDER BY created_at ASC, id ASC", $personId),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * Khôi phục các dòng nguồn tư liệu cho thành viên (chỉ khôi phục tài liệu còn tồn tại).
     *
     * @param array<int, array<string, mixed>> $rows
     */
    public static function restoreRawRows(string $personId, array $rows): void
    {
        if (!Validator::isUuid($personId) || $rows === []) {
            return;
        }
        global $wpdb;
        $srcTable  = Schema::personSourcesTable();
        $docTable  = Schema::documentsTable();
        $pageTable = Schema::documentPagesTable();
        $now       = current_time('mysql', true);

        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $docId = isset($row['document_id']) && is_string($row['document_id']) ? trim($row['document_id']) : '';
            if (!Validator::isUuid($docId)) {
                continue;
            }
            $docExists = $wpdb->get_var($wpdb->prepare("SELECT 1 FROM {$docTable} WHERE id = %s LIMIT 1", $docId));
            if ($docExists === null) {
                continue;
            }
            $pageId = isset($row['page_id']) && is_string($row['page_id']) && Validator::isUuid(trim($row['page_id']))
                ? trim($row['page_id'])
                : null;
            if ($pageId !== null) {
                $pageExists = $wpdb->get_var(
                    $wpdb->prepare("SELECT 1 FROM {$pageTable} WHERE id = %s AND document_id = %s LIMIT 1", $pageId, $docId)
                );
                if ($pageExists === null) {
                    $pageId = null;
                }
            }
            $field = isset($row['field']) && is_string($row['field']) && in_array($row['field'], self::FIELDS, true)
                ? $row['field']
                : 'all';
            $quote = isset($row['quote']) && is_string($row['quote']) && trim($row['quote']) !== ''
                ? mb_substr(trim($row['quote']), 0, 1000)
                : null;
            $id = isset($row['id']) && is_string($row['id']) && Validator::isUuid(trim($row['id']))
                ? trim($row['id'])
                : wp_generate_uuid4();

            $wpdb->query(
                $wpdb->prepare(
                    "INSERT IGNORE INTO {$srcTable} (id, person_id, document_id, page_id, field, quote, created_at, updated_at)
                     VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                    $id,
                    $personId,
                    $docId,
                    $pageId,
                    $field,
                    $quote,
                    $now,
                    $now
                )
            );
        }
    }

    /**
     * Gắn nhiều thành viên vào 1 trang tư liệu cùng lúc (bỏ qua cặp đã trùng person+page+field).
     *
     * @param string[] $personIds
     * @return array<int, array<string, mixed>>
     */
    public static function attachPersonsToPage(
        string $documentId,
        string $pageId,
        array $personIds,
        string $field = 'all',
        ?string $quote = null
    ): array {
        global $wpdb;
        $table   = Schema::personSourcesTable();
        $created = [];

        $uniqueIds = array_values(array_unique(array_filter($personIds, static fn($id): bool => is_string($id) && Validator::isUuid($id))));
        foreach ($uniqueIds as $pid) {
            $exists = $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT id FROM {$table} WHERE person_id = %s AND document_id = %s AND page_id = %s AND field = %s LIMIT 1",
                    $pid,
                    $documentId,
                    $pageId,
                    $field
                )
            );
            if ($exists !== null) {
                continue;
            }
            $row = self::insert([
                'person_id'   => $pid,
                'document_id' => $documentId,
                'page_id'     => $pageId,
                'field'       => $field,
                'quote'       => $quote,
            ]);
            if (!($row instanceof WP_Error)) {
                $created[] = $row;
            }
        }
        return $created;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function findJoinedById(string $id): ?array
    {
        global $wpdb;
        $srcTable  = Schema::personSourcesTable();
        $docTable  = Schema::documentsTable();
        $pageTable = Schema::documentPagesTable();

        $row = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT s.*, d.title AS document_title, d.kind AS document_kind, d.date_text AS document_date_text,
                        d.visibility AS document_visibility, p.page_label AS page_label
                 FROM {$srcTable} s
                 INNER JOIN {$docTable} d ON d.id = s.document_id
                 LEFT JOIN {$pageTable} p ON p.id = s.page_id
                 WHERE s.id = %s LIMIT 1",
                $id
            ),
            ARRAY_A
        );
        return is_array($row) ? self::formatJoinedRow($row) : null;
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, mixed>
     */
    private static function formatJoinedRow(array $r): array
    {
        return [
            'id'                  => (string) ($r['id'] ?? ''),
            'person_id'           => (string) ($r['person_id'] ?? ''),
            'document_id'         => (string) ($r['document_id'] ?? ''),
            'document_title'      => (string) ($r['document_title'] ?? ''),
            'document_kind'       => (string) ($r['document_kind'] ?? 'gia_pha'),
            'document_date_text'  => isset($r['document_date_text']) && $r['document_date_text'] !== '' ? (string) $r['document_date_text'] : null,
            'document_visibility' => (string) ($r['document_visibility'] ?? 'public'),
            'page_id'             => !empty($r['page_id']) ? (string) $r['page_id'] : null,
            'page_label'          => isset($r['page_label']) && $r['page_label'] !== '' ? (string) $r['page_label'] : null,
            'field'               => (string) ($r['field'] ?? 'all'),
            'quote'               => isset($r['quote']) && $r['quote'] !== '' ? (string) $r['quote'] : null,
            'created_at'          => Validator::formatUtcIso(isset($r['created_at']) ? (string) $r['created_at'] : null),
            'updated_at'          => Validator::formatUtcIso(isset($r['updated_at']) ? (string) $r['updated_at'] : null),
        ];
    }
}
