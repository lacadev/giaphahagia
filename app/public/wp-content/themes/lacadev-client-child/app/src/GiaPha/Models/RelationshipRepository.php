<?php
/**
 * Truy vấn bảng wp_gp_relationships.
 *
 * Ported from giapha-os schema (Copyright (c) 2026 HomieLab, MIT License).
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

final class RelationshipRepository
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public static function findAll(): array
    {
        global $wpdb;
        $table = Schema::relationshipsTable();
        $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY created_at ASC, id ASC", ARRAY_A);
        return is_array($rows) ? $rows : [];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        global $wpdb;
        $table = Schema::relationshipsTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id),
            ARRAY_A
        );
        return is_array($row) ? $row : null;
    }

    public static function countByPersonId(string $personId): int
    {
        global $wpdb;
        $table = Schema::relationshipsTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT COUNT(*) FROM {$table} WHERE person_a = %s OR person_b = %s",
                $personId,
                $personId
            )
        );
    }

    /**
     * Lấy mọi mối quan hệ liên quan đến 1 thành viên (phục vụ AuditLog khi xoá để khôi phục được).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findByPersonId(string $personId): array
    {
        global $wpdb;
        $table = Schema::relationshipsTable();
        $rows  = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE person_a = %s OR person_b = %s ORDER BY created_at ASC, id ASC",
                $personId,
                $personId
            ),
            ARRAY_A
        );
        return is_array($rows) ? $rows : [];
    }

    /**
     * Kiểm tra quan hệ trùng. Với 'marriage', kiểm tra cả 2 chiều (A-B và B-A) như upstream.
     */
    public static function existsDuplicate(string $type, string $personA, string $personB): bool
    {
        global $wpdb;
        $table = Schema::relationshipsTable();

        if ($type === 'marriage') {
            $found = $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT 1 FROM {$table}
                     WHERE type = %s
                       AND ((person_a = %s AND person_b = %s) OR (person_a = %s AND person_b = %s))
                     LIMIT 1",
                    $type,
                    $personA,
                    $personB,
                    $personB,
                    $personA
                )
            );
            return $found !== null;
        }

        $found = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT 1 FROM {$table}
                 WHERE type = %s AND person_a = %s AND person_b = %s
                 LIMIT 1",
                $type,
                $personA,
                $personB
            )
        );

        return $found !== null;
    }

    /**
     * @param array{id?: string, type: string, person_a: string, person_b: string, note?: ?string, status?: ?string, ended_year?: ?int, created_at?: ?string} $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data)
    {
        global $wpdb;

        $table     = Schema::relationshipsTable();
        $now       = current_time('mysql', true);
        $createdAt = isset($data['created_at']) && is_string($data['created_at']) && $data['created_at'] !== ''
            ? (Validator::parseIsoToMysqlUtc($data['created_at']) ?? $data['created_at'])
            : $now;
        $id        = isset($data['id']) && Validator::isUuid($data['id'])
            ? (string) $data['id']
            : wp_generate_uuid4();

        $type      = (string) $data['type'];
        $note      = $data['note'] ?? null;
        $status    = $type === 'marriage' && isset($data['status']) && in_array((string) $data['status'], Validator::MARRIAGE_STATUSES, true)
            ? (string) $data['status']
            : 'active';
        $endedYear = ($type === 'marriage' && $status !== 'active' && isset($data['ended_year']) && is_numeric($data['ended_year']))
            ? (int) $data['ended_year']
            : null;

        $cols = [
            'id'         => ['%s', $id],
            'type'       => ['%s', $type],
            'person_a'   => ['%s', (string) $data['person_a']],
            'person_b'   => ['%s', (string) $data['person_b']],
            'note'       => ['%s', $note !== null ? (string) $note : null],
            'status'     => ['%s', $status],
            'ended_year' => ['%d', $endedYear],
            'created_at' => ['%s', $createdAt],
            'updated_at' => ['%s', $now],
        ];

        $colNames = [];
        $ph       = [];
        $vals     = [];
        foreach ($cols as $col => [$fmt, $val]) {
            $colNames[] = $col;
            if ($val === null) {
                $ph[] = 'NULL';
            } else {
                $ph[]   = $fmt;
                $vals[] = $val;
            }
        }

        $sql = $wpdb->prepare(
            sprintf('INSERT INTO %s (%s) VALUES (%s)', $table, implode(', ', $colNames), implode(', ', $ph)),
            ...$vals
        );

        $res = $wpdb->query($sql);
        if ($res === false) {
            $err = (string) $wpdb->last_error;
            if (stripos($err, 'Duplicate') !== false) {
                return new WP_Error('giapha_duplicate', __('Mối quan hệ này đã tồn tại.', 'laca'), ['status' => 409]);
            }
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] RelationshipRepository::insert error: ' . $err);
            }
            return new WP_Error('giapha_server', __('Không thể lưu mối quan hệ.', 'laca'), ['status' => 500]);
        }

        $created = self::findById($id);
        return $created ?? new WP_Error('giapha_server', __('Không thể đọc lại mối quan hệ vừa tạo.', 'laca'), ['status' => 500]);
    }

    /**
     * Cập nhật note và/hoặc created_at (dùng khi đổi thứ tự vợ/chồng).
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data)
    {
        global $wpdb;

        $table  = Schema::relationshipsTable();
        $now    = current_time('mysql', true);
        $sets   = ['updated_at = %s'];
        $values = [$now];

        if (array_key_exists('note', $data)) {
            if ($data['note'] === null) {
                $sets[] = 'note = NULL';
            } else {
                $sets[]   = 'note = %s';
                $values[] = (string) $data['note'];
            }
        }

        if (array_key_exists('created_at', $data) && is_string($data['created_at'])) {
            $sets[]   = 'created_at = %s';
            $values[] = $data['created_at'];
        }

        if (array_key_exists('status', $data) && is_string($data['status'])) {
            $sets[]   = 'status = %s';
            $values[] = $data['status'];
        }

        if (array_key_exists('ended_year', $data)) {
            if ($data['ended_year'] === null) {
                $sets[] = 'ended_year = NULL';
            } else {
                $sets[]   = 'ended_year = %d';
                $values[] = (int) $data['ended_year'];
            }
        }

        $values[]  = $id;
        $setClause = implode(', ', $sets);
        $sql       = $wpdb->prepare("UPDATE {$table} SET {$setClause} WHERE id = %s", ...$values);
        $res       = $wpdb->query($sql);

        if ($res === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] RelationshipRepository::update error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể cập nhật mối quan hệ.', 'laca'), ['status' => 500]);
        }

        $updated = self::findById($id);
        return $updated ?? new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
    }

    public static function delete(string $id): bool
    {
        global $wpdb;
        $table   = Schema::relationshipsTable();
        $deleted = $wpdb->delete($table, ['id' => $id], ['%s']);
        return $deleted !== false && $deleted > 0;
    }

    public static function deleteByPersonId(string $personId): void
    {
        global $wpdb;
        $table = Schema::relationshipsTable();
        $wpdb->query(
            $wpdb->prepare(
                "DELETE FROM {$table} WHERE person_a = %s OR person_b = %s",
                $personId,
                $personId
            )
        );
    }

    /**
     * Định dạng quan hệ trả về REST API.
     * Với khách chưa đăng nhập ($isGuest = true): hôn nhân `divorced` đổi sang `former`,
     * không trả `ended_year`, và ẩn `note` nếu chứa chữ ly hôn/ly dị (lọc ngay ở server).
     *
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    public static function formatForApi(array $row, bool $isGuest = false): array
    {
        $type      = (string) $row['type'];
        $note      = isset($row['note']) ? (string) $row['note'] : null;
        $status    = null;
        $endedYear = null;

        if ($type === 'marriage') {
            $rawStatus = isset($row['status']) && is_string($row['status']) && $row['status'] !== ''
                ? $row['status']
                : 'active';
            if ($isGuest) {
                $status    = $rawStatus === 'divorced' ? 'former' : $rawStatus;
                $endedYear = null;
                if ($note !== null && Validator::noteMentionsDivorce($note)) {
                    $note = null;
                }
            } else {
                $status    = $rawStatus;
                $endedYear = isset($row['ended_year']) && $row['ended_year'] !== null && $row['ended_year'] !== ''
                    ? (int) $row['ended_year']
                    : null;
            }
        }

        return [
            'id'         => (string) $row['id'],
            'type'       => $type,
            'person_a'   => (string) $row['person_a'],
            'person_b'   => (string) $row['person_b'],
            'note'       => $note,
            'status'     => $status,
            'ended_year' => $endedYear,
            'created_at' => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
            'updated_at' => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
        ];
    }
}
