<?php
/**
 * Nhập dữ liệu gia phả từ tệp JSON cố định theo UUID (idempotent) qua WP-CLI `wp giapha import-json <file>` (GP-09).
 *
 * - Đi qua Validator (validatePersonPayload, isUuid, chặn vòng lặp / tự nối).
 * - Chạy trong 1 Transaction InnoDB, tự bỏ qua bản ghi đã tồn tại theo UUID / cặp quan hệ.
 * - Đồng bộ lại số đời theo `generation_start`, cập nhật `search_text`, ghi AuditLog và làm mới cache.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\SettingsRepository;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class JsonImporter
{
    /**
     * @return array{persons_added: int, persons_skipped: int, relationships_added: int, relationships_skipped: int, generation_start: int}|WP_Error
     */
    public static function importFile(string $filePath)
    {
        if (!is_readable($filePath)) {
            return new WP_Error('giapha_file_not_found', __('Không đọc được tệp JSON cần nhập.', 'laca'), ['status' => 404]);
        }

        $raw = file_get_contents($filePath);
        if (!is_string($raw) || trim($raw) === '') {
            return Validator::invalid('file', __('Tệp JSON trống.', 'laca'));
        }

        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return Validator::invalid('file', __('Nội dung tệp JSON không hợp lệ.', 'laca'));
        }

        $rawPersons = isset($data['persons']) && is_array($data['persons']) ? $data['persons'] : null;
        $rawRels    = isset($data['relationships']) && is_array($data['relationships']) ? $data['relationships'] : [];
        if ($rawPersons === null || $rawPersons === []) {
            return Validator::invalid('persons', __('Danh sách thành viên trong tệp JSON không hợp lệ.', 'laca'));
        }

        $cleanPersons = [];
        $personIds    = [];
        foreach ($rawPersons as $idx => $rp) {
            if (!is_array($rp)) {
                return Validator::invalid("persons.{$idx}", __('Dữ liệu thành viên không hợp lệ.', 'laca'));
            }
            $id = (string) ($rp['id'] ?? '');
            if (!Validator::isUuid($id)) {
                return Validator::invalid("persons.{$idx}.id", __('UUID thành viên không hợp lệ.', 'laca'));
            }
            if (isset($personIds[$id])) {
                return Validator::invalid("persons.{$idx}.id", __('Trùng UUID thành viên trong tệp JSON.', 'laca'));
            }
            $validated = Validator::validatePersonPayload($rp, false, false);
            if ($validated instanceof WP_Error) {
                return $validated;
            }
            $personRow               = $validated['person'];
            $personRow['id']         = $id;
            $personIds[$id]          = true;
            $cleanPersons[]          = $personRow;
        }

        $cleanRels = [];
        foreach ($rawRels as $idx => $rr) {
            if (!is_array($rr)) {
                return Validator::invalid("relationships.{$idx}", __('Dữ liệu quan hệ không hợp lệ.', 'laca'));
            }
            $validatedRel = Validator::validateRelationshipPayload($rr);
            if ($validatedRel instanceof WP_Error) {
                return $validatedRel;
            }
            $pa   = $validatedRel['person_a'];
            $pb   = $validatedRel['person_b'];
            $type = $validatedRel['type'];
            if (!isset($personIds[$pa]) || !isset($personIds[$pb])) {
                return Validator::invalid("relationships.{$idx}", __('Quan hệ trỏ tới thành viên không có trong tệp.', 'laca'));
            }
            $cleanRels[] = [
                'type'       => $type,
                'person_a'   => $pa,
                'person_b'   => $pb,
                'note'       => $validatedRel['note'],
                'status'     => $validatedRel['status'],
                'ended_year' => $validatedRel['ended_year'],
            ];
        }

        $genStart = isset($data['generation_start']) && is_numeric($data['generation_start'])
            ? max(1, min(99, (int) $data['generation_start']))
            : (int) (SettingsRepository::get()['generation_start'] ?? 1);

        $fileLabel = basename($filePath);

        return Transaction::run(static function () use ($cleanPersons, $cleanRels, $genStart, $fileLabel) {
            global $wpdb;
            $pTable = Schema::personsTable();
            $rTable = Schema::relationshipsTable();
            $now    = gmdate('Y-m-d H:i:s');

            if ($genStart !== (int) (SettingsRepository::get()['generation_start'] ?? 1)) {
                SettingsRepository::saveOptions(['generation_start' => $genStart]);
            }

            $personsAdded   = 0;
            $personsSkipped = 0;

            foreach ($cleanPersons as $p) {
                $id = (string) $p['id'];
                if (PersonRepository::findById($id) !== null) {
                    $personsSkipped++;
                    continue;
                }

                $cols = [
                    'id'                => ['%s', $id],
                    'full_name'         => ['%s', (string) $p['full_name']],
                    'gender'            => ['%s', (string) $p['gender']],
                    'birth_year'        => ['%d', $p['birth_year'] ?? null],
                    'birth_month'       => ['%d', $p['birth_month'] ?? null],
                    'birth_day'         => ['%d', $p['birth_day'] ?? null],
                    'birth_time'        => ['%s', $p['birth_time'] ?? null],
                    'death_year'        => ['%d', $p['death_year'] ?? null],
                    'death_month'       => ['%d', $p['death_month'] ?? null],
                    'death_day'         => ['%d', $p['death_day'] ?? null],
                    'death_time'        => ['%s', $p['death_time'] ?? null],
                    'death_lunar_year'  => ['%d', $p['death_lunar_year'] ?? null],
                    'death_lunar_month' => ['%d', $p['death_lunar_month'] ?? null],
                    'death_lunar_day'   => ['%d', $p['death_lunar_day'] ?? null],
                    'is_deceased'       => ['%d', !empty($p['is_deceased']) ? 1 : 0],
                    'is_in_law'         => ['%d', !empty($p['is_in_law']) ? 1 : 0],
                    'birth_order'       => ['%d', $p['birth_order'] ?? null],
                    'generation'        => ['%d', $p['generation'] ?? null],
                    'other_names'       => ['%s', $p['other_names'] ?? null],
                    'note'              => ['%s', $p['note'] ?? null],
                    'burial_place'      => ['%s', $p['burial_place'] ?? null],
                    'search_text'       => ['%s', Validator::normalizeSearchText((string) $p['full_name'], $p['other_names'] ?? null)],
                    'created_at'        => ['%s', $now],
                    'updated_at'        => ['%s', $now],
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
                $sql = sprintf('INSERT INTO %s (%s) VALUES (%s)', $pTable, implode(', ', $colNames), implode(', ', $ph));
                if ($wpdb->query($wpdb->prepare($sql, ...$vals)) === false) {
                    return new WP_Error('giapha_server', __('Không thể chèn thành viên khi nhập JSON.', 'laca'), ['status' => 500]);
                }
                $personsAdded++;
            }

            $relsAdded   = 0;
            $relsSkipped = 0;

            foreach ($cleanRels as $r) {
                $pa   = $r['person_a'];
                $pb   = $r['person_b'];
                $type = $r['type'];

                if ($type === 'marriage') {
                    $exists = (int) $wpdb->get_var(
                        $wpdb->prepare(
                            "SELECT COUNT(*) FROM {$rTable} WHERE type = 'marriage' AND ((person_a = %s AND person_b = %s) OR (person_a = %s AND person_b = %s))",
                            $pa,
                            $pb,
                            $pb,
                            $pa
                        )
                    );
                } else {
                    $exists = (int) $wpdb->get_var(
                        $wpdb->prepare(
                            "SELECT COUNT(*) FROM {$rTable} WHERE type = %s AND person_a = %s AND person_b = %s",
                            $type,
                            $pa,
                            $pb
                        )
                    );
                }

                if ($exists > 0) {
                    $relsSkipped++;
                    continue;
                }

                $rid  = wp_generate_uuid4();
                $cols = [
                    'id'         => ['%s', $rid],
                    'type'       => ['%s', $type],
                    'person_a'   => ['%s', $pa],
                    'person_b'   => ['%s', $pb],
                    'note'       => ['%s', $r['note']],
                    'status'     => ['%s', (string) ($r['status'] ?? 'active')],
                    'ended_year' => ['%d', $r['ended_year'] ?? null],
                    'created_at' => ['%s', $now],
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
                $ok = $wpdb->query(
                    $wpdb->prepare(
                        sprintf('INSERT INTO %s (%s) VALUES (%s)', $rTable, implode(', ', $colNames), implode(', ', $ph)),
                        ...$vals
                    )
                );
                if ($ok === false) {
                    return new WP_Error('giapha_server', __('Không thể chèn quan hệ khi nhập JSON.', 'laca'), ['status' => 500]);
                }
                $relsAdded++;
            }

            GenerationService::syncAll($genStart);
            AuditLog::record(
                'system',
                '00000000-0000-0000-0000-000000000000',
                'import',
                null,
                [
                    'file'                  => $fileLabel,
                    'persons_added'         => $personsAdded,
                    'persons_skipped'       => $personsSkipped,
                    'relationships_added'   => $relsAdded,
                    'relationships_skipped' => $relsSkipped,
                    'generation_start'      => $genStart,
                ],
                'cli'
            );
            PublicShortcodes::flushCache();
            DataVersion::bump();

            return [
                'persons_added'         => $personsAdded,
                'persons_skipped'       => $personsSkipped,
                'relationships_added'   => $relsAdded,
                'relationships_skipped' => $relsSkipped,
                'generation_start'      => $genStart,
            ];
        });
    }
}
