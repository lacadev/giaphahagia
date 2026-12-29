<?php
/**
 * Dịch vụ sao lưu, phục hồi, nhập nhánh, gộp người trùng và cập nhật ngày giỗ âm lịch.
 *
 * Ported from giapha-os docs/migrations/
 *   - 20261030120000_restore_relationship_created_at.sql (restore_backup)
 *   - 20261030180000_add_append_import.sql (append_import)
 *   - 20261027120000_add_merge_persons.sql (merge_persons)
 *   - utils/branchExport.ts & app/actions/lunarRecompute.ts
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Models\EventRepository;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\GravePhotoRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\PrivateDetailsRepository;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Models\ViewStatsRepository;
use App\GiaPha\Rest\ViewsController;
use WP_Error;
use WP_User;

if (!defined('ABSPATH')) {
    exit;
}

final class DataTransferService
{
    public const BACKUP_VERSION       = 6;
    public const MAX_PERSONS          = 10000;
    public const MAX_RELATIONSHIPS    = 30000;
    public const MAX_PRIVATE_DETAILS  = 10000;
    public const MAX_CUSTOM_EVENTS    = 10000;
    public const MAX_GALLERY_TAGS     = 100000;
    public const MAX_LUNAR_UPDATES    = 10000;

    /**
     * Xuất toàn bộ dữ liệu (hoặc 1 nhánh từ $rootId) theo định dạng BackupPayload v6 của upstream.
     *
     * N4: avatar_url luôn xuất là null (không xuất URL ký HMAC và không xuất đường dẫn server cục bộ;
     * khớp thông báo upstream backupPhotosNote).
     *
     * @return array<string, mixed>
     */
    public static function exportJson(?string $rootId = null): array
    {
        global $wpdb;

        // GP-19: Cố ý KHÔNG đưa bảng lượt xem (wp_gp_view_stats, wp_gp_view_dedupe) vào bản sao lưu/khôi phục JSON.
        $personsTable = Schema::personsTable();
        $relsTable    = Schema::relationshipsTable();
        $privTable    = Schema::privateTable();
        $eventsTable  = Schema::eventsTable();

        $personRows = $wpdb->get_results("SELECT * FROM {$personsTable} ORDER BY created_at ASC, id ASC", ARRAY_A);
        $relRows    = $wpdb->get_results("SELECT * FROM {$relsTable} ORDER BY created_at ASC, id ASC", ARRAY_A);
        $privRows   = $wpdb->get_results("SELECT person_id, phone_number, occupation, current_residence FROM {$privTable} ORDER BY person_id ASC", ARRAY_A);
        $eventRows  = $wpdb->get_results("SELECT * FROM {$eventsTable} ORDER BY event_date ASC, id ASC", ARRAY_A);
        $tagRows    = GalleryRepository::findAllTags();

        $persons = [];
        foreach (is_array($personRows) ? $personRows : [] as $row) {
            $persons[] = [
                'id'                => (string) $row['id'],
                'full_name'         => (string) $row['full_name'],
                'gender'            => (string) $row['gender'],
                'birth_year'        => $row['birth_year'] !== null ? (int) $row['birth_year'] : null,
                'birth_month'       => $row['birth_month'] !== null ? (int) $row['birth_month'] : null,
                'birth_day'         => $row['birth_day'] !== null ? (int) $row['birth_day'] : null,
                'birth_time'        => Validator::formatTimeShort(isset($row['birth_time']) ? (string) $row['birth_time'] : null),
                'death_year'        => $row['death_year'] !== null ? (int) $row['death_year'] : null,
                'death_month'       => $row['death_month'] !== null ? (int) $row['death_month'] : null,
                'death_day'         => $row['death_day'] !== null ? (int) $row['death_day'] : null,
                'death_time'        => Validator::formatTimeShort(isset($row['death_time']) ? (string) $row['death_time'] : null),
                'death_lunar_year'  => $row['death_lunar_year'] !== null ? (int) $row['death_lunar_year'] : null,
                'death_lunar_month' => $row['death_lunar_month'] !== null ? (int) $row['death_lunar_month'] : null,
                'death_lunar_day'   => $row['death_lunar_day'] !== null ? (int) $row['death_lunar_day'] : null,
                'is_deceased'       => (bool) $row['is_deceased'],
                'is_in_law'         => (bool) $row['is_in_law'],
                'birth_order'       => $row['birth_order'] !== null ? (int) $row['birth_order'] : null,
                'generation'        => $row['generation'] !== null ? (int) $row['generation'] : null,
                'other_names'       => $row['other_names'] !== null ? (string) $row['other_names'] : null,
                'avatar_url'        => null,
                'note'              => $row['note'] !== null ? (string) $row['note'] : null,
                'burial_place'      => $row['burial_place'] !== null ? (string) $row['burial_place'] : null,
                'grave_area'        => isset($row['grave_area']) && $row['grave_area'] !== null ? (string) $row['grave_area'] : null,
                'grave_row'         => isset($row['grave_row']) && $row['grave_row'] !== null ? (string) $row['grave_row'] : null,
                'grave_number'      => isset($row['grave_number']) && $row['grave_number'] !== null ? (string) $row['grave_number'] : null,
                'grave_lat'         => isset($row['grave_lat']) && $row['grave_lat'] !== null ? (float) $row['grave_lat'] : null,
                'grave_lng'         => isset($row['grave_lng']) && $row['grave_lng'] !== null ? (float) $row['grave_lng'] : null,
                'grave_photo_url'   => null,
                'created_at'        => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
                'updated_at'        => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
            ];
        }

        $relationships = [];
        foreach (is_array($relRows) ? $relRows : [] as $row) {
            $type      = (string) $row['type'];
            $status    = $type === 'marriage'
                ? (isset($row['status']) && is_string($row['status']) && $row['status'] !== '' ? $row['status'] : 'active')
                : null;
            $endedYear = ($type === 'marriage' && isset($row['ended_year']) && $row['ended_year'] !== null && $row['ended_year'] !== '')
                ? (int) $row['ended_year']
                : null;
            $relationships[] = [
                'id'         => (string) $row['id'],
                'type'       => $type,
                'person_a'   => (string) $row['person_a'],
                'person_b'   => (string) $row['person_b'],
                'note'       => $row['note'] !== null ? (string) $row['note'] : null,
                'status'     => $status,
                'ended_year' => $endedYear,
                'created_at' => Validator::formatUtcIso(isset($row['created_at']) ? (string) $row['created_at'] : null),
                'updated_at' => Validator::formatUtcIso(isset($row['updated_at']) ? (string) $row['updated_at'] : null),
            ];
        }

        $privates = [];
        foreach (is_array($privRows) ? $privRows : [] as $row) {
            $privates[] = [
                'person_id'         => (string) $row['person_id'],
                'phone_number'      => $row['phone_number'] !== null ? (string) $row['phone_number'] : null,
                'occupation'        => $row['occupation'] !== null ? (string) $row['occupation'] : null,
                'current_residence' => $row['current_residence'] !== null ? (string) $row['current_residence'] : null,
            ];
        }

        $events = [];
        foreach (is_array($eventRows) ? $eventRows : [] as $row) {
            $events[] = EventRepository::formatForApi($row);
        }

        if ($rootId !== null && Validator::isUuid($rootId)) {
            $personIdSet = array_flip(array_column($persons, 'id'));
            if (isset($personIdSet[$rootId])) {
                $branchIds     = self::subtreePersonIds($relationships, $rootId);
                $persons       = array_values(array_filter($persons, static fn(array $p): bool => isset($branchIds[$p['id']])));
                $relationships = array_values(array_filter($relationships, static fn(array $r): bool => isset($branchIds[$r['person_a']]) && isset($branchIds[$r['person_b']])));
                $privates      = array_values(array_filter($privates, static fn(array $d): bool => isset($branchIds[$d['person_id']])));
                $tagRows       = array_values(array_filter($tagRows, static fn(array $t): bool => isset($branchIds[(string) $t['person_id']])));
            }
        }

        $albumRows = GalleryAlbumRepository::findAllRaw();
        $albums    = [];
        foreach ($albumRows as $a) {
            $albums[] = [
                'id'          => (string) $a['id'],
                'title'       => (string) $a['title'],
                'description' => isset($a['description']) && $a['description'] !== null ? (string) $a['description'] : null,
                'category'    => isset($a['category']) && $a['category'] !== null ? (string) $a['category'] : null,
                'event_date'  => isset($a['event_date']) && $a['event_date'] !== null ? (string) $a['event_date'] : null,
                'status'      => (string) ($a['status'] ?? 'approved'),
                'cover_id'    => isset($a['cover_id']) && $a['cover_id'] !== null ? (string) $a['cover_id'] : null,
                'created_at'  => Validator::formatUtcIso(isset($a['created_at']) ? (string) $a['created_at'] : null),
                'updated_at'  => Validator::formatUtcIso(isset($a['updated_at']) ? (string) $a['updated_at'] : null),
            ];
        }

        return [
            'version'                => self::BACKUP_VERSION,
            'timestamp'              => gmdate('Y-m-d\TH:i:s\Z'),
            'persons'                => $persons,
            'relationships'          => $relationships,
            'person_details_private' => $privates,
            'custom_events'          => $events,
            'gallery_albums'         => $albums,
            'gallery_item_persons'   => array_map(
                static fn(array $t): array => [
                    'gallery_item_id' => (string) $t['gallery_item_id'],
                    'person_id'       => (string) $t['person_id'],
                ],
                $tagRows
            ),
        ];
    }

    /**
     * Phục hồi toàn bộ dữ liệu trong 1 transaction InnoDB (port restore_backup).
     *
     * N4:
     *  - Giữ lại avatar_path hiện có trên cùng site nếu person.id trùng và file vẫn tồn tại trên đĩa.
     *  - Các file avatar của người cũ không còn trong bản phục hồi được xoá SAU KHI commit (tránh file mồ côi).
     *  - Không nhận đường dẫn file từ payload JSON (bản sao lưu từ site khác có avatar_path = null).
     *
     * @param array<string, mixed> $payload
     * @return array<string, int>|WP_Error
     */
    public static function restoreBackup(array $payload)
    {
        $parsed = self::validateTransferPayload($payload, false);
        if ($parsed instanceof WP_Error) {
            return $parsed;
        }

        $orphanAvatars = [];

        $counts = Transaction::run(static function () use ($parsed, $payload, &$orphanAvatars) {
            global $wpdb;

            // GP-19: Cố ý KHÔNG đưa bảng lượt xem (wp_gp_view_stats, wp_gp_view_dedupe) vào bản sao lưu/khôi phục JSON.
        $personsTable = Schema::personsTable();
            $privTable    = Schema::privateTable();
            $relsTable    = Schema::relationshipsTable();
            $eventsTable  = Schema::eventsTable();
            $galleryTable = Schema::galleryTable();
            $tagsTable    = Schema::galleryPersonsTable();

            // N4: Ghi nhận bản đồ avatar_path hiện có trước khi xoá bảng persons.
            $existingAvatars = [];
            $avRows          = $wpdb->get_results("SELECT id, avatar_path FROM {$personsTable} WHERE avatar_path IS NOT NULL", ARRAY_A);
            if (is_array($avRows)) {
                foreach ($avRows as $r) {
                    $path = (string) ($r['avatar_path'] ?? '');
                    if ($path !== '') {
                        $existingAvatars[(string) $r['id']] = $path;
                    }
                }
            }

            // Lưu danh sách tag cũ nếu backup không mang trường gallery_item_persons (backup cũ v1-v5).
            $preservedTags = [];
            if (!$parsed['has_gallery_tags']) {
                $preservedTags = GalleryRepository::findAllTags();
            }

            // Xoá sạch dữ liệu cũ theo đúng thứ tự.
            foreach ([$eventsTable, $relsTable, $privTable, $tagsTable, $personsTable] as $tbl) {
                if ($wpdb->query("DELETE FROM {$tbl}") === false) {
                    return new WP_Error('giapha_server', __('Không thể xoá dữ liệu cũ khi phục hồi.', 'laca'), ['status' => 500]);
                }
            }

            $restoredIdSet = [];
            foreach ($parsed['persons'] as $p) {
                $pid = (string) $p['id'];
                $restoredIdSet[$pid] = true;

                // Giữ lại avatar cục bộ nếu cùng person.id và file còn trên đĩa.
                $keptAvatar = null;
                if (isset($existingAvatars[$pid])) {
                    $candidate = MediaStorage::baseDir() . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $existingAvatars[$pid]);
                    if (is_file($candidate)) {
                        $keptAvatar = $existingAvatars[$pid];
                    }
                }

                $insertData                = $p;
                $insertData['avatar_path'] = $keptAvatar;
                $ins                       = self::insertPersonRaw($insertData);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            foreach ($parsed['relationships'] as $r) {
                $ins = self::insertRelationshipRaw($r);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            foreach ($parsed['person_details_private'] as $d) {
                $ins = PrivateDetailsRepository::upsert((string) $d['person_id'], $d);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            // J2: Giữ nguyên created_by gốc nếu user vẫn tồn tại trên site, ngược lại gán NULL.
            $existingUserCache = [];
            foreach ($parsed['custom_events'] as $e) {
                $creatorId = self::resolveExistingUserId($e['created_by'] ?? null, $existingUserCache);
                $ins       = EventRepository::insert($e, $creatorId);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            // Khôi phục thẻ ảnh cho các gallery item vẫn tồn tại và person đã được khôi phục.
            $existingGalleryIds = [];
            $gIds               = $wpdb->get_col("SELECT id FROM {$galleryTable}");
            foreach (is_array($gIds) ? $gIds : [] as $gid) {
                $existingGalleryIds[(string) $gid] = true;
            }

            $tagsToRestore = $parsed['has_gallery_tags'] ? $parsed['gallery_item_persons'] : $preservedTags;
            $seenTag       = [];
            foreach ($tagsToRestore as $tag) {
                $gid = (string) ($tag['gallery_item_id'] ?? '');
                $pid = (string) ($tag['person_id'] ?? '');
                $key = "{$gid}|{$pid}";
                if (isset($existingGalleryIds[$gid], $restoredIdSet[$pid]) && !isset($seenTag[$key])) {
                    $seenTag[$key] = true;
                    $wpdb->insert($tagsTable, ['gallery_item_id' => $gid, 'person_id' => $pid], ['%s', '%s']);
                }
            }

            // Khôi phục metadata album ảnh (nếu có trong bản sao lưu v1.2.0+) mà không xoá ảnh thật đang có trên đĩa.
            if (isset($payload['gallery_albums']) && is_array($payload['gallery_albums'])) {
                $albumsTable = Schema::galleryAlbumsTable();
                foreach ($payload['gallery_albums'] as $al) {
                    if (!is_array($al) || empty($al['id']) || !Validator::isUuid((string) $al['id'])) {
                        continue;
                    }
                    $aid = (string) $al['id'];
                    if (GalleryAlbumRepository::findById($aid) === null) {
                        $wpdb->insert($albumsTable, [
                            'id'          => $aid,
                            'title'       => mb_substr((string) ($al['title'] ?? __('Album ảnh dòng họ', 'laca')), 0, 200, 'UTF-8'),
                            'description' => isset($al['description']) && is_string($al['description']) ? $al['description'] : null,
                            'category'    => isset($al['category']) && is_string($al['category']) ? mb_substr($al['category'], 0, 50, 'UTF-8') : null,
                            'event_date'  => isset($al['event_date']) && is_string($al['event_date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $al['event_date']) ? $al['event_date'] : null,
                            'status'      => in_array($al['status'] ?? '', ['approved', 'pending', 'rejected'], true) ? (string) $al['status'] : 'approved',
                            'cover_id'    => isset($al['cover_id']) && is_string($al['cover_id']) && Validator::isUuid($al['cover_id']) ? $al['cover_id'] : null,
                            'created_at'  => Validator::parseIsoToMysqlUtc(isset($al['created_at']) ? (string) $al['created_at'] : null) ?? gmdate('Y-m-d H:i:s'),
                            'updated_at'  => Validator::parseIsoToMysqlUtc(isset($al['updated_at']) ? (string) $al['updated_at'] : null) ?? gmdate('Y-m-d H:i:s'),
                        ]);
                    }
                }
            }

            // Gom avatar mồ côi của người không còn tồn tại để xoá sau commit.
            foreach ($existingAvatars as $oldPid => $oldPath) {
                if (!isset($restoredIdSet[$oldPid])) {
                    $orphanAvatars[] = $oldPath;
                }
            }

            $summaryCounts = [
                'persons'                => count($parsed['persons']),
                'relationships'          => count($parsed['relationships']),
                'person_details_private' => count($parsed['person_details_private']),
                'custom_events'          => count($parsed['custom_events']),
            ];
            AuditLog::record('tree', 'restore-backup', 'restore', null, $summaryCounts, 'import');
            DataVersion::bump();

            return $summaryCounts;
        });

        if ($counts instanceof WP_Error) {
            return $counts;
        }

        foreach ($orphanAvatars as $orphanPath) {
            if (!MediaStorage::isPathReferenced($orphanPath)) {
                MediaStorage::deleteFile($orphanPath);
            }
        }

        return $counts;
    }

    /**
     * Nhập bổ sung một nhánh mà không xoá dữ liệu hiện có (port append_import).
     * Trùng id sẽ bị từ chối (409) và rollback toàn bộ transaction.
     *
     * @param array<string, mixed> $payload
     * @return array<string, int>|WP_Error
     */
    public static function appendImport(array $payload)
    {
        $parsed = self::validateTransferPayload($payload, true);
        if ($parsed instanceof WP_Error) {
            return $parsed;
        }

        $actingUserId = get_current_user_id();

        return Transaction::run(static function () use ($parsed, $actingUserId) {
            foreach ($parsed['persons'] as $p) {
                $p['avatar_path'] = null;
                $ins              = self::insertPersonRaw($p);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            foreach ($parsed['relationships'] as $r) {
                $ins = self::insertRelationshipRaw($r);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            foreach ($parsed['person_details_private'] as $d) {
                $ins = PrivateDetailsRepository::upsert((string) $d['person_id'], $d);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            $existingUserCache = [];
            foreach ($parsed['custom_events'] as $e) {
                $creatorId = self::resolveExistingUserId($e['created_by'] ?? null, $existingUserCache) ?? $actingUserId;
                $ins       = EventRepository::insert($e, $creatorId);
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            $appendCounts = [
                'persons'                => count($parsed['persons']),
                'relationships'          => count($parsed['relationships']),
                'person_details_private' => count($parsed['person_details_private']),
                'custom_events'          => count($parsed['custom_events']),
            ];
            AuditLog::record('tree', 'append-import', 'create', null, $appendCounts, 'import');
            DataVersion::bump();

            return $appendCounts;
        });
    }

    /**
     * Trả dữ liệu thô cần thiết cho MergePreview trên frontend (read-only, admin only).
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function mergePreviewData(string $keepId, string $dropId)
    {
        if (!Validator::isUuid($keepId) || !Validator::isUuid($dropId)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        if ($keepId === $dropId) {
            return Validator::invalid('drop_id', __('Không thể gộp cùng một thành viên.', 'laca'));
        }

        $keep = PersonRepository::findById($keepId);
        $drop = PersonRepository::findById($dropId);
        if ($keep === null || $drop === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên cần gộp.', 'laca'), ['status' => 404]);
        }

        global $wpdb;
        $relsTable = Schema::relationshipsTable();
        $pairLinks = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, type, person_a, person_b FROM {$relsTable} WHERE person_a IN (%s, %s) OR person_b IN (%s, %s)",
                $keepId,
                $dropId,
                $keepId,
                $dropId
            ),
            ARRAY_A
        );

        $lineage = $wpdb->get_results(
            "SELECT person_a, person_b, type FROM {$relsTable} WHERE type IN ('biological_child', 'adopted_child') ORDER BY id ASC",
            ARRAY_A
        );

        $uid        = get_current_user_id();
        $keepAvatar = MediaStorage::signUrl(isset($keep['avatar_path']) ? (string) $keep['avatar_path'] : null, $uid);
        $dropAvatar = MediaStorage::signUrl(isset($drop['avatar_path']) ? (string) $drop['avatar_path'] : null, $uid);

        return [
            'keep'          => PersonRepository::formatForApi($keep, null, $keepAvatar),
            'drop'          => PersonRepository::formatForApi($drop, null, $dropAvatar),
            'private_keep'  => PrivateDetailsRepository::findByPersonId($keepId),
            'private_drop'  => PrivateDetailsRepository::findByPersonId($dropId),
            'relationships' => is_array($pairLinks) ? $pairLinks : [],
            'lineage'       => is_array($lineage) ? $lineage : [],
        ];
    }

    /**
     * Gộp $dropId vào $keepId trong 1 transaction InnoDB (port 1-1 từ 20261027120000_add_merge_persons.sql).
     *
     * N2:
     *  - Nếu $keep chưa có avatar và $drop có avatar → chuyển avatar_path sang $keep.
     *  - Nếu $keep đã có avatar khác và $drop cũng có avatar → xoá file avatar của $drop SAU KHI commit.
     *  - Chuyển thẻ thư viện ảnh từ $drop sang $keep không tạo trùng lặp.
     *
     * @return array<string, int>|WP_Error
     */
    public static function mergePersons(string $keepId, string $dropId)
    {
        if (!Validator::isUuid($keepId) || !Validator::isUuid($dropId)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        if ($keepId === $dropId) {
            return Validator::invalid('drop_id', __('Không thể gộp cùng một thành viên.', 'laca'));
        }

        $avatarToDeleteAfterCommit      = null;
        $gravePhotosToDeleteAfterCommit = [];

        $summary = Transaction::run(static function () use ($keepId, $dropId, &$avatarToDeleteAfterCommit, &$gravePhotosToDeleteAfterCommit) {
            global $wpdb;

            // GP-19: Cố ý KHÔNG đưa bảng lượt xem (wp_gp_view_stats, wp_gp_view_dedupe) vào bản sao lưu/khôi phục JSON.
        $personsTable = Schema::personsTable();
            $privTable    = Schema::privateTable();
            $relsTable    = Schema::relationshipsTable();
            $tagsTable    = Schema::galleryPersonsTable();
            $now          = gmdate('Y-m-d H:i:s');

            // Khoá cả 2 dòng theo thứ tự id cố định (FOR UPDATE) tránh deadlock.
            $firstId  = strcmp($keepId, $dropId) < 0 ? $keepId : $dropId;
            $secondId = strcmp($keepId, $dropId) < 0 ? $dropId : $keepId;
            $locked   = $wpdb->get_results(
                $wpdb->prepare("SELECT * FROM {$personsTable} WHERE id IN (%s, %s) ORDER BY id ASC FOR UPDATE", $firstId, $secondId),
                ARRAY_A
            );
            $byId = [];
            foreach (is_array($locked) ? $locked : [] as $r) {
                $byId[(string) $r['id']] = $r;
            }
            if (!isset($byId[$keepId])) {
                return new WP_Error('giapha_not_found', __('Thành viên được giữ lại không còn tồn tại.', 'laca'), ['status' => 404]);
            }
            if (!isset($byId[$dropId])) {
                return new WP_Error('giapha_not_found', __('Thành viên cần gộp không còn tồn tại.', 'laca'), ['status' => 404]);
            }
            $keepRow = $byId[$keepId];
            $dropRow = $byId[$dropId];

            // 1. Xoá quan hệ giữa 2 người (tránh tự quan hệ sau khi gộp).
            $droppedPair = (int) $wpdb->query(
                $wpdb->prepare(
                    "DELETE FROM {$relsTable} WHERE (person_a = %s AND person_b = %s) OR (person_a = %s AND person_b = %s)",
                    $keepId,
                    $dropId,
                    $dropId,
                    $keepId
                )
            );

            // 2. Xoá quan hệ của $drop mà $keep đã có (marriage kiểm cả 2 chiều).
            $dropRels = $wpdb->get_results(
                $wpdb->prepare("SELECT id, type, person_a, person_b FROM {$relsTable} WHERE person_a = %s OR person_b = %s", $dropId, $dropId),
                ARRAY_A
            );
            $keepRels = $wpdb->get_results(
                $wpdb->prepare("SELECT type, person_a, person_b FROM {$relsTable} WHERE person_a = %s OR person_b = %s", $keepId, $keepId),
                ARRAY_A
            );

            $keepRelSet = [];
            foreach (is_array($keepRels) ? $keepRels : [] as $kr) {
                $t  = (string) $kr['type'];
                $pa = (string) $kr['person_a'];
                $pb = (string) $kr['person_b'];
                $keepRelSet["{$t}|{$pa}|{$pb}"] = true;
                if ($t === 'marriage') {
                    $keepRelSet["{$t}|{$pb}|{$pa}"] = true;
                }
            }

            $droppedDuplicate = 0;
            $moved            = 0;
            foreach (is_array($dropRels) ? $dropRels : [] as $dr) {
                $rid   = (string) $dr['id'];
                $t     = (string) $dr['type'];
                $newA  = ((string) $dr['person_a'] === $dropId) ? $keepId : (string) $dr['person_a'];
                $newB  = ((string) $dr['person_b'] === $dropId) ? $keepId : (string) $dr['person_b'];
                $key   = "{$t}|{$newA}|{$newB}";
                $rev   = "{$t}|{$newB}|{$newA}";

                if (isset($keepRelSet[$key]) || ($t === 'marriage' && isset($keepRelSet[$rev]))) {
                    $wpdb->delete($relsTable, ['id' => $rid], ['%s']);
                    $droppedDuplicate++;
                } else {
                    $wpdb->update(
                        $relsTable,
                        ['person_a' => $newA, 'person_b' => $newB, 'updated_at' => $now],
                        ['id' => $rid],
                        ['%s', '%s', '%s'],
                        ['%s']
                    );
                    $keepRelSet[$key] = true;
                    if ($t === 'marriage') {
                        $keepRelSet[$rev] = true;
                    }
                    $moved++;
                }
            }

            // 3. Gộp thông tin riêng tư (giá trị của $keep thắng, chỉ điền ô trống).
            $keepPriv      = PrivateDetailsRepository::findByPersonId($keepId);
            $dropPriv      = PrivateDetailsRepository::findByPersonId($dropId);
            $detailsFields = 0;

            if ($dropPriv !== null) {
                if ($keepPriv === null) {
                    $wpdb->update(
                        $privTable,
                        ['person_id' => $keepId, 'updated_at' => $now],
                        ['person_id' => $dropId],
                        ['%s', '%s'],
                        ['%s']
                    );
                } else {
                    $mergedPriv = [];
                    foreach (['phone_number', 'occupation', 'current_residence'] as $f) {
                        $kv = trim((string) ($keepPriv[$f] ?? ''));
                        $dv = trim((string) ($dropPriv[$f] ?? ''));
                        if ($kv === '' && $dv !== '') {
                            $detailsFields++;
                            $mergedPriv[$f] = $dropPriv[$f];
                        } else {
                            $mergedPriv[$f] = $keepPriv[$f];
                        }
                    }
                    PrivateDetailsRepository::upsert($keepId, $mergedPriv);
                    $wpdb->delete($privTable, ['person_id' => $dropId], ['%s']);
                }
            }

            // 4. Gộp các trường hồ sơ của $keep và $drop đúng quy tắc SQL upstream.
            $personFields = 0;

            // other_names: thêm tên khác và drop.full_name nếu khác keep.full_name (không phân biệt hoa/thường)
            $keepFullLower = mb_strtolower((string) $keepRow['full_name'], 'UTF-8');
            $existingNames = self::splitCommaNames((string) ($keepRow['other_names'] ?? ''));
            $addedNames    = [];
            if (mb_strtolower((string) $dropRow['full_name'], 'UTF-8') !== $keepFullLower) {
                $addedNames[] = trim((string) $dropRow['full_name']);
            }
            foreach (self::splitCommaNames((string) ($dropRow['other_names'] ?? '')) as $n) {
                if (mb_strtolower($n, 'UTF-8') !== $keepFullLower) {
                    $addedNames[] = $n;
                }
            }
            $allDistinct = [];
            $seenNames   = [];
            foreach (array_merge($existingNames, $addedNames) as $n) {
                if ($n !== '' && !isset($seenNames[$n])) {
                    $seenNames[$n] = true;
                    $allDistinct[] = $n;
                }
            }
            $newOtherNames = $allDistinct !== [] ? implode(', ', $allDistinct) : null;
            if ($newOtherNames !== ($keepRow['other_names'] !== null ? (string) $keepRow['other_names'] : null)) {
                $personFields++;
            }

            // note: nối dòng nếu cả hai đều có
            $keepNote = (string) ($keepRow['note'] ?? '');
            $dropNote = (string) ($dropRow['note'] ?? '');
            if ($keepNote === '') {
                $newNote = $dropNote !== '' ? $dropNote : null;
            } elseif ($dropNote === '') {
                $newNote = $keepNote;
            } else {
                $newNote = $keepNote . "\n" . $dropNote;
            }
            if ($newNote !== ($keepRow['note'] !== null ? (string) $keepRow['note'] : null)) {
                $personFields++;
            }

            $coalesceCols = [
                'birth_year', 'birth_month', 'birth_day', 'birth_time',
                'death_year', 'death_month', 'death_day', 'death_time',
                'death_lunar_year', 'death_lunar_month', 'death_lunar_day',
                'birth_order', 'generation', 'burial_place',
                'grave_area', 'grave_row', 'grave_number', 'grave_lat', 'grave_lng',
            ];
            $updateData = [
                'other_names' => $newOtherNames,
                'note'        => $newNote,
                'is_deceased' => ((int) $keepRow['is_deceased'] === 1 || (int) $dropRow['is_deceased'] === 1) ? 1 : 0,
                'is_in_law'   => ((int) $keepRow['is_in_law'] === 1 || (int) $dropRow['is_in_law'] === 1) ? 1 : 0,
            ];
            if ((int) $keepRow['is_deceased'] === 0 && (int) $dropRow['is_deceased'] === 1) {
                $personFields++;
            }
            if ((int) $keepRow['is_in_law'] === 0 && (int) $dropRow['is_in_law'] === 1) {
                $personFields++;
            }

            foreach ($coalesceCols as $col) {
                if ($keepRow[$col] === null && $dropRow[$col] !== null) {
                    $updateData[$col] = $dropRow[$col];
                    $personFields++;
                }
            }

            // N2: Xử lý avatar_path (chuyển nếu keep trống; đánh dấu xoá file drop sau commit nếu keep đã có ảnh).
            $keepAv = isset($keepRow['avatar_path']) && is_string($keepRow['avatar_path']) && $keepRow['avatar_path'] !== ''
                ? $keepRow['avatar_path']
                : null;
            $dropAv = isset($dropRow['avatar_path']) && is_string($dropRow['avatar_path']) && $dropRow['avatar_path'] !== ''
                ? $dropRow['avatar_path']
                : null;
            if ($keepAv === null && $dropAv !== null) {
                $updateData['avatar_path'] = $dropAv;
                $personFields++;
            } elseif ($keepAv !== null && $dropAv !== null && $keepAv !== $dropAv) {
                $avatarToDeleteAfterCommit = $dropAv;
            }

            $upd = PersonRepository::update($keepId, $updateData);
            if ($upd instanceof WP_Error) {
                return $upd;
            }

            // 5. Chuyển thẻ ảnh thư viện từ $drop sang $keep không trùng lặp.
            $dropTags = $wpdb->get_col(
                $wpdb->prepare("SELECT gallery_item_id FROM {$tagsTable} WHERE person_id = %s", $dropId)
            );
            foreach (is_array($dropTags) ? $dropTags : [] as $gid) {
                $existsTag = (int) $wpdb->get_var(
                    $wpdb->prepare("SELECT COUNT(*) FROM {$tagsTable} WHERE gallery_item_id = %s AND person_id = %s", (string) $gid, $keepId)
                );
                if ($existsTag === 0) {
                    $wpdb->insert($tagsTable, ['gallery_item_id' => (string) $gid, 'person_id' => $keepId], ['%s', '%s']);
                }
            }
            $wpdb->delete($tagsTable, ['person_id' => $dropId], ['%s']);

            // 5b. GP-17 K3: Chuyển ảnh mộ phần từ $drop sang $keep (tối đa 10 ảnh, bỏ dư và xoá file sau commit).
            $keepGravePhotos = GravePhotoRepository::findByPersonId($keepId);
            $dropGravePhotos = GravePhotoRepository::findByPersonId($dropId);
            if ($dropGravePhotos !== []) {
                $seenGravePaths = [];
                $nextGraveOrder = 0;
                foreach ($keepGravePhotos as $kgp) {
                    $seenGravePaths[(string) ($kgp['path'] ?? '')] = true;
                    $nextGraveOrder = max($nextGraveOrder, ((int) ($kgp['sort_order'] ?? 0)) + 1);
                }
                $keptCount = count($keepGravePhotos);
                $gpTable   = Schema::gravePhotosTable();
                foreach ($dropGravePhotos as $dgp) {
                    $dPath = (string) ($dgp['path'] ?? '');
                    if ($dPath === '' || isset($seenGravePaths[$dPath])) {
                        $wpdb->delete($gpTable, ['id' => (string) $dgp['id']], ['%s']);
                        continue;
                    }
                    if ($keptCount < GravePhotoRepository::MAX_PHOTOS_PER_PERSON) {
                        $wpdb->update(
                            $gpTable,
                            ['person_id' => $keepId, 'sort_order' => $nextGraveOrder++],
                            ['id' => (string) $dgp['id']],
                            ['%s', '%d'],
                            ['%s']
                        );
                        $seenGravePaths[$dPath] = true;
                        $keptCount++;
                    } else {
                        $wpdb->delete($gpTable, ['id' => (string) $dgp['id']], ['%s']);
                        $gravePhotosToDeleteAfterCommit[] = $dPath;
                    }
                }
                GravePhotoRepository::syncPersonCoverPath($keepId);
            }

            // 5c. GP-19: Cộng dồn lượt xem theo ngày từ $drop sang $keep rồi xoá dòng cũ.
            // Lưu ý: backup/restore JSON cố ý KHÔNG sao lưu bảng lượt xem (wp_gp_view_stats / wp_gp_view_dedupe).
            ViewStatsRepository::mergePersonViews($dropId, $keepId);

            // 6. Xoá $drop.
            $wpdb->delete($personsTable, ['id' => $dropId], ['%s']);

            $mergeSummary = [
                'keep_id'               => $keepId,
                'drop_id'               => $dropId,
                'relationships_moved'   => $moved,
                'relationships_dropped' => $droppedPair + $droppedDuplicate,
                'details_fields_filled' => $detailsFields,
                'person_fields_filled'  => $personFields,
            ];
            AuditLog::record('person', $keepId, 'merge', ['drop_person' => $dropRow], $mergeSummary, 'app');
            DataVersion::bump();

            return [
                'relationships_moved'   => $moved,
                'relationships_dropped' => $droppedPair + $droppedDuplicate,
                'details_fields_filled' => $detailsFields,
                'person_fields_filled'  => $personFields,
            ];
        });

        if ($summary instanceof WP_Error) {
            return $summary;
        }

        if ($avatarToDeleteAfterCommit !== null && !MediaStorage::isPathReferenced($avatarToDeleteAfterCommit)) {
            MediaStorage::deleteFile($avatarToDeleteAfterCommit);
        }
        foreach (array_unique($gravePhotosToDeleteAfterCommit) as $excessGravePath) {
            if (!MediaStorage::isPathReferenced($excessGravePath)) {
                MediaStorage::deleteFile($excessGravePath);
            }
        }
        ViewsController::invalidateSummaryCache();

        return $summary;
    }

    /**
     * Áp dụng danh sách ngày giỗ âm lịch đã tính lại (khớp optimistic guard của app/actions/lunarRecompute.ts).
     *
     * @param array<int, mixed> $updates
     * @return array{updated: int, skipped: int, failed: int}|WP_Error
     */
    public static function applyLunarRecompute(array $updates)
    {
        if (count($updates) === 0 || count($updates) > self::MAX_LUNAR_UPDATES) {
            return Validator::invalid('updates', __('Danh sách cập nhật ngày giỗ âm lịch không hợp lệ.', 'laca'));
        }

        $clean = [];
        foreach ($updates as $item) {
            if (!is_array($item)) {
                return Validator::invalid('updates', __('Dữ liệu cập nhật ngày giỗ âm lịch không hợp lệ.', 'laca'));
            }
            $id = $item['id'] ?? null;
            if (!Validator::isUuid($id)) {
                return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
            }
            $year  = isset($item['death_lunar_year']) && is_numeric($item['death_lunar_year']) ? (int) $item['death_lunar_year'] : 0;
            $month = isset($item['death_lunar_month']) && is_numeric($item['death_lunar_month']) ? (int) $item['death_lunar_month'] : 0;
            $day   = isset($item['death_lunar_day']) && is_numeric($item['death_lunar_day']) ? (int) $item['death_lunar_day'] : 0;

            if ($year < 1000 || $year > 9999 || $month < 1 || $month > 12 || $day < 1 || $day > 30) {
                return Validator::invalid('death_lunar_day', __('Ngày mất âm lịch không hợp lệ.', 'laca'));
            }

            $clean[] = [
                'id'                      => (string) $id,
                'death_lunar_year'        => $year,
                'death_lunar_month'       => $month,
                'death_lunar_day'         => $day,
                'expected_solar_year'     => isset($item['expected_solar_year']) ? (int) $item['expected_solar_year'] : null,
                'expected_solar_month'    => isset($item['expected_solar_month']) ? (int) $item['expected_solar_month'] : null,
                'expected_solar_day'      => isset($item['expected_solar_day']) ? (int) $item['expected_solar_day'] : null,
                'expected_lunar_year'     => isset($item['expected_lunar_year']) ? (int) $item['expected_lunar_year'] : null,
                'expected_lunar_month'    => isset($item['expected_lunar_month']) ? (int) $item['expected_lunar_month'] : null,
                'expected_lunar_day'      => isset($item['expected_lunar_day']) ? (int) $item['expected_lunar_day'] : null,
            ];
        }

        return Transaction::run(static function () use ($clean) {
            global $wpdb;
            $table   = Schema::personsTable();
            $now     = gmdate('Y-m-d H:i:s');
            $updated = 0;
            $skipped = 0;
            $failed  = 0;

            foreach ($clean as $row) {
                $where  = ['id = %s'];
                $params = [
                    $row['death_lunar_year'],
                    $row['death_lunar_month'],
                    $row['death_lunar_day'],
                    $now,
                    $row['id'],
                ];

                $guards = [
                    'death_year'        => $row['expected_solar_year'],
                    'death_month'       => $row['expected_solar_month'],
                    'death_day'         => $row['expected_solar_day'],
                    'death_lunar_year'  => $row['expected_lunar_year'],
                    'death_lunar_month' => $row['expected_lunar_month'],
                    'death_lunar_day'   => $row['expected_lunar_day'],
                ];
                foreach ($guards as $col => $val) {
                    if ($val !== null) {
                        $where[]  = "{$col} = %d";
                        $params[] = $val;
                    }
                }

                $whereSql = implode(' AND ', $where);
                $affected = $wpdb->query(
                    $wpdb->prepare(
                        "UPDATE {$table} SET death_lunar_year = %d, death_lunar_month = %d, death_lunar_day = %d, updated_at = %s WHERE {$whereSql}",
                        ...$params
                    )
                );

                if ($affected === false) {
                    $failed++;
                } elseif ((int) $affected > 0) {
                    $updated++;
                } else {
                    $skipped++;
                }
            }

            if ($updated > 0) {
                DataVersion::bump();
            }

            return [
                'updated' => $updated,
                'skipped' => $skipped,
                'failed'  => $failed,
            ];
        });
    }

    /**
     * Validate toàn bộ payload restore / append trước khi mở transaction.
     *
     * @param array<string, mixed> $payload
     * @return array<string, mixed>|WP_Error
     */
    private static function validateTransferPayload(array $payload, bool $isAppend)
    {
        $personsRaw = $payload['persons'] ?? null;
        $relsRaw    = $payload['relationships'] ?? null;
        $privRaw    = $payload['person_details_private'] ?? [];
        $eventsRaw  = $payload['custom_events'] ?? [];
        $hasTags    = array_key_exists('gallery_item_persons', $payload) && is_array($payload['gallery_item_persons']);
        $tagsRaw    = $hasTags ? $payload['gallery_item_persons'] : [];

        if (!is_array($personsRaw) || !is_array($relsRaw) || !is_array($privRaw) || !is_array($eventsRaw)) {
            return Validator::invalid('payload', __('Cấu trúc tệp sao lưu không hợp lệ.', 'laca'));
        }

        if (count($personsRaw) === 0) {
            return Validator::invalid('persons', __('Tệp sao lưu không có thành viên nào.', 'laca'));
        }

        if (
            count($personsRaw) > self::MAX_PERSONS ||
            count($relsRaw) > self::MAX_RELATIONSHIPS ||
            count($privRaw) > self::MAX_PRIVATE_DETAILS ||
            count($eventsRaw) > self::MAX_CUSTOM_EVENTS ||
            count($tagsRaw) > self::MAX_GALLERY_TAGS
        ) {
            return new WP_Error('giapha_too_large', __('Số lượng bản ghi vượt quá giới hạn cho phép.', 'laca'), ['status' => 413]);
        }

        // Kiểm counts nếu client gửi theo RestorePayload contract
        if (isset($payload['counts']) && is_array($payload['counts'])) {
            $counts = $payload['counts'];
            foreach (['persons' => $personsRaw, 'relationships' => $relsRaw, 'person_details_private' => $privRaw, 'custom_events' => $eventsRaw] as $sec => $arr) {
                if (isset($counts[$sec]) && (int) $counts[$sec] !== count($arr)) {
                    return Validator::invalid('counts', __('Số lượng dòng không khớp với thông tin kiểm đếm.', 'laca'));
                }
            }
        }

        $persons   = [];
        $personIds = [];
        foreach ($personsRaw as $idx => $pRaw) {
            if (!is_array($pRaw) || !Validator::isUuid($pRaw['id'] ?? null)) {
                return Validator::invalid('persons', __('Mã thành viên trong tệp sao lưu không hợp lệ.', 'laca'));
            }
            $pid = (string) $pRaw['id'];
            if (isset($personIds[$pid])) {
                return new WP_Error('giapha_duplicate', __('Có mã thành viên trùng lặp trong tệp sao lưu.', 'laca'), ['status' => 409]);
            }
            $validated = Validator::validatePersonPayload($pRaw, false, false);
            if ($validated instanceof WP_Error) {
                return $validated;
            }
            $personRow       = $validated['person'];
            $personRow['id'] = $pid;
            $persons[]       = $personRow;
            $personIds[$pid] = true;
        }

        $rels = [];
        foreach ($relsRaw as $rRaw) {
            if (!is_array($rRaw)) {
                return Validator::invalid('relationships', __('Dữ liệu quan hệ trong tệp sao lưu không hợp lệ.', 'laca'));
            }
            $validated = Validator::validateRelationshipPayload($rRaw);
            if ($validated instanceof WP_Error) {
                return $validated;
            }
            if (!isset($personIds[$validated['person_a']]) || !isset($personIds[$validated['person_b']])) {
                return Validator::invalid('relationships', __('Quan hệ tham chiếu tới thành viên không có trong tệp.', 'laca'));
            }
            if (isset($rRaw['created_at']) && is_string($rRaw['created_at'])) {
                $parsedTs = Validator::parseIsoToMysqlUtc($rRaw['created_at']);
                if ($parsedTs !== null) {
                    $validated['created_at'] = $parsedTs;
                }
            }
            $rels[] = $validated;
        }

        $privs     = [];
        $seenPriv  = [];
        foreach ($privRaw as $dRaw) {
            if (!is_array($dRaw) || !Validator::isUuid($dRaw['person_id'] ?? null)) {
                return Validator::invalid('person_details_private', __('Mã thành viên thông tin riêng tư không hợp lệ.', 'laca'));
            }
            $pid = (string) $dRaw['person_id'];
            if (!isset($personIds[$pid]) || isset($seenPriv[$pid])) {
                continue;
            }
            $phone = Validator::sanitizeSingleLine($dRaw['phone_number'] ?? null, 'phone_number', Validator::MAX_PRIVATE, false);
            $occ   = Validator::sanitizeSingleLine($dRaw['occupation'] ?? null, 'occupation', Validator::MAX_PRIVATE, false);
            $res   = Validator::sanitizeSingleLine($dRaw['current_residence'] ?? null, 'current_residence', Validator::MAX_PRIVATE, false);
            if ($phone instanceof WP_Error) {
                return $phone;
            }
            if ($occ instanceof WP_Error) {
                return $occ;
            }
            if ($res instanceof WP_Error) {
                return $res;
            }
            $seenPriv[$pid] = true;
            $privs[]        = [
                'person_id'         => $pid,
                'phone_number'      => $phone,
                'occupation'        => $occ,
                'current_residence' => $res,
            ];
        }

        $events = [];
        foreach ($eventsRaw as $eRaw) {
            if (!is_array($eRaw)) {
                return Validator::invalid('custom_events', __('Dữ liệu sự kiện trong tệp sao lưu không hợp lệ.', 'laca'));
            }
            $validated = Validator::validateEventPayload($eRaw, false);
            if ($validated instanceof WP_Error) {
                return $validated;
            }
            if (isset($eRaw['id']) && Validator::isUuid($eRaw['id'])) {
                $validated['id'] = (string) $eRaw['id'];
            }
            if (isset($eRaw['created_by']) && is_numeric($eRaw['created_by']) && (int) $eRaw['created_by'] > 0) {
                $validated['created_by'] = (int) $eRaw['created_by'];
            } else {
                $validated['created_by'] = null;
            }
            $events[] = $validated;
        }

        return [
            'persons'                => $persons,
            'relationships'          => $rels,
            'person_details_private' => $privs,
            'custom_events'          => $events,
            'has_gallery_tags'       => !$isAppend && $hasTags,
            'gallery_item_persons'   => $tagsRaw,
        ];
    }

    /**
     * Trả về user ID nếu còn tồn tại trên site, ngược lại null (dùng cache trong transaction).
     *
     * @param mixed            $rawId
     * @param array<int, bool> $cache
     */
    private static function resolveExistingUserId($rawId, array &$cache): ?int
    {
        if (!is_int($rawId) || $rawId <= 0) {
            return null;
        }
        if (!array_key_exists($rawId, $cache)) {
            $cache[$rawId] = get_userdata($rawId) instanceof WP_User;
        }
        return $cache[$rawId] ? $rawId : null;
    }

    /**
     * @param array<string, mixed> $data
     * @return true|WP_Error
     */
    private static function insertPersonRaw(array $data)
    {
        $res = PersonRepository::insert($data, (string) $data['id']);
        return $res instanceof WP_Error ? $res : true;
    }

    /**
     * @param array<string, mixed> $data
     * @return true|WP_Error
     */
    private static function insertRelationshipRaw(array $data)
    {
        global $wpdb;
        $table     = Schema::relationshipsTable();
        $id        = wp_generate_uuid4();
        $now       = gmdate('Y-m-d H:i:s');
        $createdAt = isset($data['created_at']) && is_string($data['created_at']) ? $data['created_at'] : $now;
        $type      = (string) $data['type'];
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
            'note'       => ['%s', isset($data['note']) && $data['note'] !== null ? (string) $data['note'] : null],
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
        $ok = $wpdb->query(
            $wpdb->prepare(
                sprintf('INSERT INTO %s (%s) VALUES (%s)', $table, implode(', ', $colNames), implode(', ', $ph)),
                ...$vals
            )
        );

        if ($ok === false) {
            if (stripos((string) $wpdb->last_error, 'Duplicate') !== false) {
                return new WP_Error('giapha_duplicate', __('Mối quan hệ bị trùng lặp trong tệp sao lưu.', 'laca'), ['status' => 409]);
            }
            return new WP_Error('giapha_server', __('Không thể nhập mối quan hệ.', 'laca'), ['status' => 500]);
        }

        return true;
    }

    /**
     * Port 1-1 từ utils/branchExport.ts subtreePersonIds().
     *
     * @param array<int, array<string, mixed>> $relationships
     * @return array<string, true>
     */
    private static function subtreePersonIds(array $relationships, string $rootId): array
    {
        $children = [];
        $spouses  = [];

        foreach ($relationships as $r) {
            $t  = (string) $r['type'];
            $pa = (string) $r['person_a'];
            $pb = (string) $r['person_b'];
            if ($t === 'biological_child' || $t === 'adopted_child') {
                $children[$pa][] = $pb;
            } elseif ($t === 'marriage') {
                $spouses[$pa][] = $pb;
                $spouses[$pb][] = $pa;
            }
        }

        $ids   = [$rootId => true];
        $queue = [$rootId];

        for ($i = 0; $i < count($queue); $i++) {
            $curr    = $queue[$i];
            $parents = array_merge([$curr], $spouses[$curr] ?? []);
            foreach ($parents as $parentId) {
                foreach ($children[$parentId] ?? [] as $childId) {
                    if (!isset($ids[$childId])) {
                        $ids[$childId] = true;
                        $queue[]       = $childId;
                    }
                }
            }
        }

        foreach (array_keys($ids) as $descId) {
            foreach ($spouses[$descId] ?? [] as $spId) {
                $ids[$spId] = true;
            }
        }

        return $ids;
    }

    /**
     * @return string[]
     */
    private static function splitCommaNames(string $raw): array
    {
        if (trim($raw) === '') {
            return [];
        }
        $parts = explode(',', $raw);
        $out   = [];
        foreach ($parts as $p) {
            $t = trim($p);
            if ($t !== '') {
                $out[] = $t;
            }
        }
        return $out;
    }
}
