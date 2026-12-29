<?php
/**
 * Truy vấn bảng wp_gp_persons.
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

final class PersonRepository
{
    private const INT_COLUMNS = [
        'birth_year',
        'birth_month',
        'birth_day',
        'death_year',
        'death_month',
        'death_day',
        'death_lunar_year',
        'death_lunar_month',
        'death_lunar_day',
        'is_deceased',
        'status_confirmed',
        'is_in_law',
        'birth_order',
        'generation',
    ];

    private const ALLOWED_WRITE_COLUMNS = [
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
        'status_confirmed',
        'is_in_law',
        'birth_order',
        'generation',
        'other_names',
        'avatar_path',
        'note',
        'burial_place',
        'grave_area',
        'grave_row',
        'grave_number',
        'grave_lat',
        'grave_lng',
        'grave_photo_path',
        'search_text',
    ];

    /**
     * Lấy toàn bộ dòng thô (1 query). Không kèm URL đã ký hay private details.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findAll(): array
    {
        global $wpdb;
        $table = Schema::personsTable();
        $rows  = $wpdb->get_results("SELECT * FROM {$table} ORDER BY created_at ASC, id ASC", ARRAY_A);
        return is_array($rows) ? $rows : [];
    }

    /**
     * Lấy danh sách người đã mất (chỉ cột công khai cần thiết cho lịch giỗ, 1 query).
     * KHÔNG đọc bảng thông tin riêng tư.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function findDeceasedForCalendar(): array
    {
        global $wpdb;
        $table = Schema::personsTable();
        $rows  = $wpdb->get_results(
            "SELECT id, full_name, gender, generation, is_in_law, death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day
             FROM {$table}
             WHERE is_deceased = 1
             ORDER BY generation ASC, full_name ASC, id ASC",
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
        $table = Schema::personsTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id),
            ARRAY_A
        );
        return is_array($row) ? $row : null;
    }

    public static function exists(string $id): bool
    {
        global $wpdb;
        $table = Schema::personsTable();
        $found = $wpdb->get_var(
            $wpdb->prepare("SELECT 1 FROM {$table} WHERE id = %s LIMIT 1", $id)
        );
        return $found !== null;
    }

    /**
     * Kiểm tra danh sách UUID cùng tồn tại trong 1 query.
     *
     * @param string[] $ids
     */
    public static function existsAll(array $ids): bool
    {
        $unique = array_values(array_unique(array_filter($ids, 'is_string')));
        if (empty($unique)) {
            return true;
        }

        global $wpdb;
        $table        = Schema::personsTable();
        $placeholders = implode(', ', array_fill(0, count($unique), '%s'));
        $sql          = $wpdb->prepare(
            "SELECT COUNT(*) FROM {$table} WHERE id IN ({$placeholders})",
            ...$unique
        );
        return (int) $wpdb->get_var($sql) === count($unique);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function insert(array $data, ?string $forcedId = null)
    {
        global $wpdb;

        $table = Schema::personsTable();
        $now   = current_time('mysql', true);
        $id    = ($forcedId !== null && Validator::isUuid($forcedId))
            ? $forcedId
            : (isset($data['id']) && Validator::isUuid($data['id'])
                ? (string) $data['id']
                : wp_generate_uuid4());

        if (!array_key_exists('search_text', $data)) {
            $data['search_text'] = Validator::normalizeSearchText(
                isset($data['full_name']) ? (string) $data['full_name'] : null,
                isset($data['other_names']) ? (string) $data['other_names'] : null
            );
        }

        $columns      = ['id', 'created_at', 'updated_at'];
        $placeholders = ['%s', '%s', '%s'];
        $values       = [$id, $now, $now];

        foreach (self::ALLOWED_WRITE_COLUMNS as $col) {
            if (!array_key_exists($col, $data)) {
                continue;
            }
            $columns[] = $col;
            if ($data[$col] === null) {
                $placeholders[] = 'NULL';
            } elseif (in_array($col, self::INT_COLUMNS, true)) {
                $placeholders[] = '%d';
                $values[]       = (int) $data[$col];
            } else {
                $placeholders[] = '%s';
                $values[]       = (string) $data[$col];
            }
        }

        $colList = implode(', ', $columns);
        $valList = implode(', ', $placeholders);
        $query   = $wpdb->prepare("INSERT INTO {$table} ({$colList}) VALUES ({$valList})", ...$values);
        $result  = $wpdb->query($query);

        if ($result === false) {
            if (stripos((string) $wpdb->last_error, 'Duplicate') !== false) {
                return new WP_Error('giapha_duplicate', __('Thành viên với mã này đã tồn tại.', 'laca'), ['status' => 409]);
            }
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] PersonRepository::insert error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể lưu thông tin thành viên.', 'laca'), ['status' => 500]);
        }

        $created = self::findById($id);
        return $created ?? new WP_Error('giapha_server', __('Không thể đọc lại thành viên vừa tạo.', 'laca'), ['status' => 500]);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    public static function update(string $id, array $data, ?string $expectedUpdatedAt = null)
    {
        global $wpdb;

        $table  = Schema::personsTable();
        $now    = current_time('mysql', true);
        $sets   = ['updated_at = %s'];
        $values = [$now];

        if ((array_key_exists('full_name', $data) || array_key_exists('other_names', $data)) && !array_key_exists('search_text', $data)) {
            $current = self::findById($id);
            $fn      = array_key_exists('full_name', $data)
                ? (string) ($data['full_name'] ?? '')
                : (string) ($current['full_name'] ?? '');
            $on      = array_key_exists('other_names', $data)
                ? (isset($data['other_names']) ? (string) $data['other_names'] : null)
                : (isset($current['other_names']) ? (string) $current['other_names'] : null);
            $data['search_text'] = Validator::normalizeSearchText($fn, $on);
        }

        foreach (self::ALLOWED_WRITE_COLUMNS as $col) {
            if (!array_key_exists($col, $data)) {
                continue;
            }
            if ($data[$col] === null) {
                $sets[] = "{$col} = NULL";
            } elseif (in_array($col, self::INT_COLUMNS, true)) {
                $sets[]   = "{$col} = %d";
                $values[] = (int) $data[$col];
            } else {
                $sets[]   = "{$col} = %s";
                $values[] = (string) $data[$col];
            }
        }

        $where    = 'id = %s';
        $values[] = $id;

        if ($expectedUpdatedAt !== null) {
            $expectedMysql = Validator::parseIsoToMysqlUtc($expectedUpdatedAt);
            if ($expectedMysql === null) {
                return Validator::invalid('expected_updated_at', __('Mốc thời gian cập nhật không hợp lệ.', 'laca'));
            }
            $where   .= ' AND updated_at = %s';
            $values[] = $expectedMysql;
        }

        $setClause = implode(', ', $sets);
        $query     = $wpdb->prepare("UPDATE {$table} SET {$setClause} WHERE {$where}", ...$values);
        $affected  = $wpdb->query($query);

        if ($affected === false) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] PersonRepository::update error: ' . $wpdb->last_error);
            }
            return new WP_Error('giapha_server', __('Không thể cập nhật thông tin thành viên.', 'laca'), ['status' => 500]);
        }

        if ($affected === 0 && $expectedUpdatedAt !== null) {
            $current = self::findById($id);
            if ($current === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
            }
            if (Validator::formatUtcIso((string) $current['updated_at']) !== Validator::formatUtcIso(Validator::parseIsoToMysqlUtc($expectedUpdatedAt))) {
                return new WP_Error(
                    'giapha_conflict',
                    __('Hồ sơ đã được người khác chỉnh sửa trước đó. Vui lòng tải lại.', 'laca'),
                    ['status' => 409]
                );
            }
        }

        $updated = self::findById($id);
        return $updated ?? new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
    }

    public static function delete(string $id): bool
    {
        global $wpdb;
        $table   = Schema::personsTable();
        $deleted = $wpdb->delete($table, ['id' => $id], ['%s']);
        return $deleted !== false && $deleted > 0;
    }

    public static function deleteGalleryTagsByPersonId(string $personId): void
    {
        global $wpdb;
        $table = Schema::galleryPersonsTable();
        $wpdb->delete($table, ['person_id' => $personId], ['%s']);
    }

    /**
     * @return string[]
     */
    public static function findGalleryItemIdsByPersonId(string $personId): array
    {
        if (!Validator::isUuid($personId)) {
            return [];
        }
        global $wpdb;
        $table = Schema::galleryPersonsTable();
        $cols  = $wpdb->get_col(
            $wpdb->prepare("SELECT gallery_item_id FROM {$table} WHERE person_id = %s", $personId)
        );
        return is_array($cols) ? array_values(array_map('strval', $cols)) : [];
    }

    /**
     * Khôi phục thẻ ảnh đã gắn với thành viên (bỏ qua ảnh đã bị xoá).
     *
     * @param string[] $galleryItemIds
     */
    public static function restoreGalleryItemIds(string $personId, array $galleryItemIds): void
    {
        if (!Validator::isUuid($personId) || $galleryItemIds === []) {
            return;
        }
        $clean = array_values(array_unique(array_filter(
            $galleryItemIds,
            static fn($id): bool => is_string($id) && Validator::isUuid($id)
        )));
        if ($clean === []) {
            return;
        }
        global $wpdb;
        $galleryTable = Schema::galleryTable();
        $tagsTable    = Schema::galleryPersonsTable();
        $placeholders = implode(', ', array_fill(0, count($clean), '%s'));
        $existingIds  = $wpdb->get_col(
            $wpdb->prepare("SELECT id FROM {$galleryTable} WHERE id IN ({$placeholders})", ...$clean)
        );
        if (!is_array($existingIds)) {
            return;
        }
        foreach ($existingIds as $gid) {
            $wpdb->query(
                $wpdb->prepare(
                    "INSERT IGNORE INTO {$tagsTable} (gallery_item_id, person_id) VALUES (%s, %s)",
                    (string) $gid,
                    $personId
                )
            );
        }
    }

    /**
     * Cập nhật lại cột search_text cho toàn bộ thành viên hiện có (phục vụ `wp giapha reindex`).
     */
    public static function reindexAllSearchText(): int
    {
        global $wpdb;
        $table = Schema::personsTable();
        $rows  = $wpdb->get_results("SELECT id, full_name, other_names FROM {$table}", ARRAY_A);
        if (!is_array($rows)) {
            return 0;
        }
        $count = 0;
        foreach ($rows as $row) {
            $st = Validator::normalizeSearchText(
                isset($row['full_name']) ? (string) $row['full_name'] : null,
                isset($row['other_names']) ? (string) $row['other_names'] : null
            );
            $ok = $wpdb->update($table, ['search_text' => $st], ['id' => (string) $row['id']], ['%s'], ['%s']);
            if ($ok !== false) {
                $count++;
            }
        }
        return $count;
    }

    /**
     * Chuẩn hoá 1 dòng DB thành object Person khớp types/index.ts của upstream.
     * Private fields CHỈ được gộp vào khi $private !== null (tức đã kiểm cap giapha_manage).
     *
     * @param array<string, mixed>      $row
     * @param array<string, mixed>|null $private
     * @return array<string, mixed>
     */
    public static function formatForApi(
        array $row,
        ?array $private = null,
        ?string $avatarUrl = null,
        ?string $gravePhotoUrl = null,
        ?int $gravePhotoCount = null
    ): array {
        $resolvedGraveCount = $gravePhotoCount !== null
            ? max(0, $gravePhotoCount)
            : ($gravePhotoUrl !== null ? 1 : 0);
        $person = [
            'id'                => (string) $row['id'],
            'full_name'         => (string) $row['full_name'],
            'gender'            => (string) $row['gender'],
            'birth_year'        => self::toNullableInt($row['birth_year'] ?? null),
            'birth_month'       => self::toNullableInt($row['birth_month'] ?? null),
            'birth_day'         => self::toNullableInt($row['birth_day'] ?? null),
            'birth_time'        => Validator::formatTimeShort(isset($row['birth_time']) ? (string) $row['birth_time'] : null),
            'death_year'        => self::toNullableInt($row['death_year'] ?? null),
            'death_month'       => self::toNullableInt($row['death_month'] ?? null),
            'death_day'         => self::toNullableInt($row['death_day'] ?? null),
            'death_time'        => Validator::formatTimeShort(isset($row['death_time']) ? (string) $row['death_time'] : null),
            'death_lunar_year'  => self::toNullableInt($row['death_lunar_year'] ?? null),
            'death_lunar_month' => self::toNullableInt($row['death_lunar_month'] ?? null),
            'death_lunar_day'   => self::toNullableInt($row['death_lunar_day'] ?? null),
            'is_deceased'       => (bool) ($row['is_deceased'] ?? false),
            'status_confirmed'  => (bool) ($row['status_confirmed'] ?? false),
            'is_in_law'         => (bool) ($row['is_in_law'] ?? false),
            'birth_order'       => self::toNullableInt($row['birth_order'] ?? null),
            'generation'        => self::toNullableInt($row['generation'] ?? null),
            'other_names'       => self::toNullableString($row['other_names'] ?? null),
            'avatar_url'        => $avatarUrl,
            'note'              => self::toNullableString($row['note'] ?? null),
            'burial_place'      => self::toNullableString($row['burial_place'] ?? null),
            'grave_area'        => self::toNullableString($row['grave_area'] ?? null),
            'grave_row'         => self::toNullableString($row['grave_row'] ?? null),
            'grave_number'      => self::toNullableString($row['grave_number'] ?? null),
            'grave_lat'         => self::toNullableFloat($row['grave_lat'] ?? null),
            'grave_lng'         => self::toNullableFloat($row['grave_lng'] ?? null),
            'grave_photo_url'   => $gravePhotoUrl,
            'grave_photo_count' => $resolvedGraveCount,
            'created_at'        => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
            'updated_at'        => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
        ];

        if ($private !== null) {
            $person['phone_number']            = self::toNullableString($private['phone_number'] ?? null);
            $person['occupation']              = self::toNullableString($private['occupation'] ?? null);
            $person['current_residence']       = self::toNullableString($private['current_residence'] ?? null);
            $person['residence_street']        = self::toNullableString($private['residence_street'] ?? null);
            $person['residence_old_ward_code'] = self::toNullableString($private['residence_old_ward_code'] ?? null);
            $person['residence_new_ward_code'] = self::toNullableString($private['residence_new_ward_code'] ?? null);
        }

        return $person;
    }

    /**
     * @param mixed $value
     */
    private static function toNullableFloat($value): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }
        return (float) $value;
    }

    /**
     * @param mixed $value
     */
    private static function toNullableInt($value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }
        return (int) $value;
    }

    /**
     * @param mixed $value
     */
    private static function toNullableString($value): ?string
    {
        if ($value === null) {
            return null;
        }
        return (string) $value;
    }
}
