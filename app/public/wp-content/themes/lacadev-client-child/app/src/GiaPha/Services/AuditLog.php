<?php
/**
 * Nhật ký lịch sử thay đổi (wp_gp_audit_log) và khôi phục bản ghi (GP-08 P2).
 *
 * Quy tắc bảo mật:
 * - Chỉ tài khoản có quyền `giapha_manage` mới đọc/khôi phục được log.
 * - Không lưu giá trị thô của trường riêng tư trong bản ghi person chung (log entity_type='private'
 *   chỉ ghi tên trường đã thay đổi để không bao giờ lộ SĐT/nơi ở trong lịch sử).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Models\SettingsRepository;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class AuditLog
{
    public const DEFAULT_PAGE_SIZE = 50;
    public const MAX_PAGE_SIZE     = 100;

    private const PRIVATE_FIELDS = [
        'phone_number',
        'occupation',
        'current_residence',
    ];

    /** Các cột person được phép khôi phục từ before_json */
    private const RESTORABLE_PERSON_COLS = [
        'full_name',
        'gender',
        'birth_year',
        'birth_month',
        'birth_day',
        'birth_time',
        'death_year',
        'death_month',
        'death_day',
        'death_time',
        'death_lunar_year',
        'death_lunar_month',
        'death_lunar_day',
        'is_deceased',
        'is_in_law',
        'birth_order',
        'generation',
        'other_names',
        'note',
        'burial_place',
        'grave_area',
        'grave_row',
        'grave_number',
        'grave_lat',
        'grave_lng',
    ];

    /**
     * Ghi 1 dòng nhật ký thay đổi.
     *
     * @param array<string, mixed>|null $before
     * @param array<string, mixed>|null $after
     */
    public static function record(
        string $entityType,
        string $entityId,
        string $action,
        ?array $before = null,
        ?array $after = null,
        string $source = 'app',
        ?int $userId = null
    ): int {
        global $wpdb;

        $table = Schema::auditLogTable();
        $uid   = $userId ?? (function_exists('get_current_user_id') ? (int) get_current_user_id() : 0);

        $safeBefore = self::sanitizeSnapshot($entityType, $before);
        $safeAfter  = self::sanitizeSnapshot($entityType, $after);

        $beforeJson = $safeBefore !== null ? wp_json_encode($safeBefore, JSON_UNESCAPED_UNICODE) : null;
        $afterJson  = $safeAfter !== null ? wp_json_encode($safeAfter, JSON_UNESCAPED_UNICODE) : null;
        $now        = gmdate('Y-m-d H:i:s');

        $cols   = ['entity_type', 'entity_id', 'action', 'before_json', 'after_json', 'user_id', 'source', 'created_at'];
        $ph     = ['%s', '%s', '%s', $beforeJson === null ? 'NULL' : '%s', $afterJson === null ? 'NULL' : '%s', $uid > 0 ? '%d' : 'NULL', '%s', '%s'];
        $values = [
            substr($entityType, 0, 20),
            substr($entityId, 0, 36),
            substr($action, 0, 20),
        ];
        if ($beforeJson !== null) {
            $values[] = $beforeJson;
        }
        if ($afterJson !== null) {
            $values[] = $afterJson;
        }
        if ($uid > 0) {
            $values[] = $uid;
        }
        $values[] = substr($source, 0, 20);
        $values[] = $now;

        $sql = sprintf(
            'INSERT INTO %s (%s) VALUES (%s)',
            $table,
            implode(', ', $cols),
            implode(', ', $ph)
        );
        $ok = $wpdb->query($wpdb->prepare($sql, ...$values));
        return $ok !== false ? (int) $wpdb->insert_id : 0;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(int $id): ?array
    {
        global $wpdb;
        $table = Schema::auditLogTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %d LIMIT 1", $id),
            ARRAY_A
        );
        return is_array($row) ? $row : null;
    }

    /**
     * Phân trang nhật ký (tối đa 100/trang, mặc định 50), resolve tên user theo lô (không N+1).
     *
     * @param array<string, mixed> $filters entity_type, entity_id, action
     * @return array{items: array<int, array<string, mixed>>, page: int, pageCount: int, total: int}
     */
    public static function paginate(array $filters = [], int $page = 1, int $perPage = self::DEFAULT_PAGE_SIZE): array
    {
        global $wpdb;
        $table = Schema::auditLogTable();

        $perPage = max(1, min(self::MAX_PAGE_SIZE, $perPage));
        $page    = max(1, $page);

        $where  = [];
        $params = [];

        if (!empty($filters['entity_type']) && is_string($filters['entity_type'])) {
            $where[]  = 'entity_type = %s';
            $params[] = sanitize_key($filters['entity_type']);
        }
        if (!empty($filters['entity_id']) && is_string($filters['entity_id'])) {
            $where[]  = 'entity_id = %s';
            $params[] = trim($filters['entity_id']);
        }
        if (!empty($filters['action']) && is_string($filters['action'])) {
            $where[]  = 'action = %s';
            $params[] = sanitize_key($filters['action']);
        }

        $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';
        $countSql = "SELECT COUNT(*) FROM {$table} {$whereSql}";
        $total    = (int) ($params !== [] ? $wpdb->get_var($wpdb->prepare($countSql, ...$params)) : $wpdb->get_var($countSql));

        $pageCount = max(1, (int) ceil($total / $perPage));
        $page      = min($page, $pageCount);
        $offset    = ($page - 1) * $perPage;

        $listSql    = "SELECT * FROM {$table} {$whereSql} ORDER BY id DESC LIMIT %d OFFSET %d";
        $listParams = array_merge($params, [$perPage, $offset]);
        $rows       = $wpdb->get_results($wpdb->prepare($listSql, ...$listParams), ARRAY_A);

        if (!is_array($rows) || $rows === []) {
            return [
                'items'     => [],
                'page'      => $page,
                'pageCount' => $pageCount,
                'total'     => $total,
            ];
        }

        $userIds = array_values(array_unique(array_filter(array_map(
            static fn(array $r): int => isset($r['user_id']) ? (int) $r['user_id'] : 0,
            $rows
        ))));
        $userMap = [];
        if ($userIds !== []) {
            $users = get_users(['include' => $userIds, 'fields' => ['ID', 'display_name', 'user_login']]);
            foreach ($users as $u) {
                $userMap[(int) $u->ID] = $u->display_name !== '' ? (string) $u->display_name : (string) $u->user_login;
            }
        }

        $items = [];
        foreach ($rows as $row) {
            $uid     = isset($row['user_id']) && $row['user_id'] !== null ? (int) $row['user_id'] : null;
            $before  = isset($row['before_json']) && is_string($row['before_json']) ? json_decode($row['before_json'], true) : null;
            $after   = isset($row['after_json']) && is_string($row['after_json']) ? json_decode($row['after_json'], true) : null;
            $items[] = [
                'id'          => (int) $row['id'],
                'entity_type' => (string) $row['entity_type'],
                'entity_id'   => (string) $row['entity_id'],
                'action'      => (string) $row['action'],
                'before'      => is_array($before) ? $before : null,
                'after'       => is_array($after) ? $after : null,
                'user_id'     => $uid,
                'user_name'   => ($uid !== null && isset($userMap[$uid])) ? $userMap[$uid] : null,
                'source'      => (string) $row['source'],
                'created_at'  => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null) ?? '',
            ];
        }

        return [
            'items'     => $items,
            'page'      => $page,
            'pageCount' => $pageCount,
            'total'     => $total,
        ];
    }

    /**
     * Khôi phục 1 bản ghi `person` từ `before_json` của 1 mục `update` hoặc `delete`.
     * Chạy trong Transaction, đồng bộ lại đời, ghi mục AuditLog action='restore'.
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function restore(int $auditId)
    {
        $entry = self::findById($auditId);
        if ($entry === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mục lịch sử cần khôi phục.', 'laca'), ['status' => 404]);
        }

        $entityType = (string) $entry['entity_type'];
        $entityId   = (string) $entry['entity_id'];
        $action     = (string) $entry['action'];

        if ($entityType !== 'person' || !in_array($action, ['update', 'delete'], true)) {
            return new WP_Error(
                'giapha_invalid',
                __('Chỉ hỗ trợ khôi phục bản ghi thành viên từ thao tác sửa hoặc xoá.', 'laca'),
                ['status' => 400]
            );
        }

        $before = isset($entry['before_json']) && is_string($entry['before_json'])
            ? json_decode($entry['before_json'], true)
            : null;
        if (!is_array($before) || empty($before['full_name'])) {
            return new WP_Error(
                'giapha_invalid',
                __('Bản lưu lịch sử không đủ dữ liệu để khôi phục.', 'laca'),
                ['status' => 400]
            );
        }

        $restoreFields = [];
        foreach (self::RESTORABLE_PERSON_COLS as $col) {
            if (array_key_exists($col, $before)) {
                $restoreFields[$col] = $before[$col];
            }
        }

        $savedRelationships = isset($before['relationships']) && is_array($before['relationships'])
            ? $before['relationships']
            : [];

        return Transaction::run(static function () use ($entityId, $action, $restoreFields, $savedRelationships, $auditId) {
            $currentBefore = PersonRepository::findById($entityId);
            $restoredRels  = 0;

            if ($action === 'update') {
                if ($currentBefore === null) {
                    return new WP_Error(
                        'giapha_not_found',
                        __('Thành viên đã bị xoá; hãy khôi phục từ bản ghi xoá trước.', 'laca'),
                        ['status' => 404]
                    );
                }
                $restoredRow = PersonRepository::update($entityId, $restoreFields);
                if ($restoredRow instanceof WP_Error) {
                    return $restoredRow;
                }
            } else {
                // action === 'delete': dựng lại người đã xoá + quan hệ cũ nếu đối tác còn tồn tại.
                if ($currentBefore !== null) {
                    $restoredRow = PersonRepository::update($entityId, $restoreFields);
                } else {
                    $restoredRow = PersonRepository::insert($restoreFields, $entityId);
                }
                if ($restoredRow instanceof WP_Error) {
                    return $restoredRow;
                }

                foreach ($savedRelationships as $rel) {
                    if (!is_array($rel)) {
                        continue;
                    }
                    $rType = (string) ($rel['type'] ?? '');
                    $pa    = (string) ($rel['person_a'] ?? '');
                    $pb    = (string) ($rel['person_b'] ?? '');
                    if (!in_array($rType, Validator::RELATIONSHIP_TYPES, true) || !Validator::isUuid($pa) || !Validator::isUuid($pb)) {
                        continue;
                    }
                    if (!PersonRepository::existsAll([$pa, $pb])) {
                        continue;
                    }
                    if (RelationshipRepository::existsDuplicate($rType, $pa, $pb)) {
                        continue;
                    }
                    $insRel = RelationshipRepository::insert([
                        'type'       => $rType,
                        'person_a'   => $pa,
                        'person_b'   => $pb,
                        'note'       => isset($rel['note']) && is_string($rel['note']) ? $rel['note'] : null,
                        'status'     => isset($rel['status']) && is_string($rel['status']) ? $rel['status'] : 'active',
                        'ended_year' => isset($rel['ended_year']) && is_numeric($rel['ended_year']) ? (int) $rel['ended_year'] : null,
                    ]);
                    if (!($insRel instanceof WP_Error)) {
                        $restoredRels++;
                    }
                }
            }

            GenerationService::syncAll();
            DataVersion::bump();

            $fresh = PersonRepository::findById($entityId) ?? $restoredRow;
            self::record(
                'person',
                $entityId,
                'restore',
                $currentBefore,
                array_merge($fresh, ['restored_from_audit_id' => $auditId, 'relationships_restored' => $restoredRels]),
                'app'
            );

            $uid = get_current_user_id();
            return [
                'restored'               => true,
                'person'                 => PersonRepository::formatForApi(
                    $fresh,
                    null,
                    MediaStorage::signUrl(isset($fresh['avatar_path']) ? (string) $fresh['avatar_path'] : null, $uid),
                    MediaStorage::signUrl(isset($fresh['grave_photo_path']) ? (string) $fresh['grave_photo_path'] : null, $uid)
                ),
                'relationships_restored' => $restoredRels,
            ];
        });
    }

    /**
     * Dọn log cũ hơn số ngày cấu hình theo lô <= 200 (cron).
     */
    public static function pruneExpired(?int $retentionDays = null, int $batchSize = 200): int
    {
        global $wpdb;
        $days   = $retentionDays ?? (int) (SettingsRepository::get()['audit_retention_days'] ?? 730);
        $cutoff = gmdate('Y-m-d H:i:s', time() - max(30, $days) * DAY_IN_SECONDS);
        $table  = Schema::auditLogTable();
        $limit  = max(1, min(200, $batchSize));

        $deleted = $wpdb->query(
            $wpdb->prepare(
                "DELETE FROM {$table} WHERE created_at < %s ORDER BY id ASC LIMIT %d",
                $cutoff,
                $limit
            )
        );

        return $deleted !== false ? (int) $deleted : 0;
    }

    /**
     * Loại bỏ giá trị riêng tư thô trước khi lưu log.
     *
     * @param array<string, mixed>|null $data
     * @return array<string, mixed>|null
     */
    private static function sanitizeSnapshot(string $entityType, ?array $data): ?array
    {
        if ($data === null) {
            return null;
        }
        $out = $data;
        if ($entityType === 'private') {
            $changed = [];
            foreach (self::PRIVATE_FIELDS as $field) {
                if (array_key_exists($field, $out)) {
                    $changed[$field] = ($out[$field] !== null && $out[$field] !== '') ? __('[đã cập nhật]', 'laca') : null;
                }
            }
            return $changed;
        }
        foreach (self::PRIVATE_FIELDS as $field) {
            unset($out[$field]);
        }
        unset($out['search_text']);
        return $out;
    }
}
