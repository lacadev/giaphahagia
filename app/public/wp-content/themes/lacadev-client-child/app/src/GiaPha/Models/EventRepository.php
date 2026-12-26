<?php
/**
 * Repository truy vấn bảng wp_gp_events (sự kiện tuỳ chỉnh).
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

final class EventRepository
{
    private const COLUMN_FORMATS = [
        'id'         => '%s',
        'name'       => '%s',
        'content'    => '%s',
        'event_date' => '%s',
        'location'   => '%s',
        'recurrence' => '%s',
        'created_by' => '%d',
        'created_at' => '%s',
        'updated_at' => '%s',
    ];

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findAll(): array
    {
        global $wpdb;
        $table = Schema::eventsTable();
        $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY id ASC", ARRAY_A);
        if (!is_array($rows)) {
            return [];
        }

        return array_map([self::class, 'formatForApi'], $rows);
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        global $wpdb;
        $table = Schema::eventsTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data, ?int $createdBy = null)
    {
        global $wpdb;
        $table = Schema::eventsTable();
        $now   = gmdate('Y-m-d H:i:s');
        $id    = isset($data['id']) && is_string($data['id']) && Validator::isUuid($data['id'])
            ? $data['id']
            : wp_generate_uuid4();

        $row = [
            'id'         => $id,
            'name'       => (string) $data['name'],
            'content'    => $data['content'] ?? null,
            'event_date' => (string) $data['event_date'],
            'location'   => $data['location'] ?? null,
            'recurrence' => (string) ($data['recurrence'] ?? 'none'),
            'created_by' => ($createdBy !== null && $createdBy > 0) ? $createdBy : null,
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $formats = [];
        foreach (array_keys($row) as $col) {
            $formats[] = self::COLUMN_FORMATS[$col] ?? '%s';
        }

        $ok = $wpdb->insert($table, $row, $formats);
        if ($ok === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] EventRepository::insert error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể tạo sự kiện.', 'laca'), ['status' => 500]);
        }

        $created = self::findById($id) ?? $row;
        \App\GiaPha\Services\AuditLog::record('event', $id, 'create', null, $created, 'app');
        return $created;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;
        $table = Schema::eventsTable();

        $allowed = ['name', 'content', 'event_date', 'location', 'recurrence'];
        $update  = [];
        $formats = [];

        foreach ($allowed as $col) {
            if (array_key_exists($col, $data)) {
                $update[$col] = $data[$col];
                $formats[]    = self::COLUMN_FORMATS[$col];
            }
        }

        $before = self::findById($id);
        if ($update === []) {
            return $before ?? new WP_Error('giapha_not_found', __('Không tìm thấy sự kiện.', 'laca'), ['status' => 404]);
        }

        $update['updated_at'] = gmdate('Y-m-d H:i:s');
        $formats[]            = '%s';

        $ok = $wpdb->update($table, $update, ['id' => $id], $formats, ['%s']);
        if ($ok === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] EventRepository::update error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể cập nhật sự kiện.', 'laca'), ['status' => 500]);
        }

        $row = self::findById($id);
        if ($row !== null) {
            \App\GiaPha\Services\AuditLog::record('event', $id, 'update', $before, $row, 'app');
        }
        return $row ?? new WP_Error('giapha_not_found', __('Không tìm thấy sự kiện.', 'laca'), ['status' => 404]);
    }

    /**
     * @return bool|WP_Error
     */
    public static function delete(string $id)
    {
        global $wpdb;
        $table = Schema::eventsTable();

        $before  = self::findById($id);
        $deleted = $wpdb->delete($table, ['id' => $id], ['%s']);
        if ($deleted === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] EventRepository::delete error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể xoá sự kiện.', 'laca'), ['status' => 500]);
        }

        if ($deleted > 0) {
            \App\GiaPha\Services\AuditLog::record('event', $id, 'delete', $before, null, 'app');
        }

        return $deleted > 0;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function formatForApi(array $row): array
    {
        $createdBy = isset($row['created_by']) && $row['created_by'] !== null && (int) $row['created_by'] > 0
            ? (string) (int) $row['created_by']
            : null;

        return [
            'id'         => (string) $row['id'],
            'name'       => (string) $row['name'],
            'content'    => isset($row['content']) && $row['content'] !== null ? (string) $row['content'] : null,
            'event_date' => (string) $row['event_date'],
            'location'   => isset($row['location']) && $row['location'] !== null ? (string) $row['location'] : null,
            'recurrence' => isset($row['recurrence']) && is_string($row['recurrence']) ? $row['recurrence'] : 'none',
            'created_by' => $createdBy,
            'created_at' => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
            'updated_at' => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
        ];
    }
}
