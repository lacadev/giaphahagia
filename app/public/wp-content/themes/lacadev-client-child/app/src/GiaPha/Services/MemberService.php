<?php
/**
 * Nghiệp vụ CRUD thành viên & quan hệ trong transaction InnoDB.
 *
 * Ported from giapha-os app/actions/member.ts & utils/relationships/*
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GravePhotoRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\PersonSourceRepository;
use App\GiaPha\Models\PrivateDetailsRepository;
use App\GiaPha\Models\RelationshipRepository;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class MemberService
{
    public const MAX_BATCH_PERSONS       = 50;
    public const MAX_BATCH_RELATIONSHIPS = 100;

    /**
     * @return array<string, mixed>|WP_Error
     */
    public static function getPerson(string $id, bool $includePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $row = PersonRepository::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $private       = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
        $avatarUrl     = MediaStorage::signUrl(
            isset($row['avatar_path']) && is_string($row['avatar_path']) ? $row['avatar_path'] : null,
            $signingUserId
        );
        $gravePhotoUrl   = MediaStorage::signUrl(
            isset($row['grave_photo_path']) && is_string($row['grave_photo_path']) ? $row['grave_photo_path'] : null,
            $signingUserId
        );
        $gravePhotoCount = GravePhotoRepository::countByPersonId($id);
        if ($gravePhotoCount === 0 && $gravePhotoUrl !== null) {
            $gravePhotoCount = 1;
        }
        $formatted = PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl, $gravePhotoCount);
        return PrivacyFilter::maskPerson($formatted);
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function createPerson(array $input, bool $canManagePrivate)
    {
        $validated = Validator::validatePersonPayload($input, false, $canManagePrivate);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        return Transaction::run(static function () use ($validated, $canManagePrivate) {
            $row = PersonRepository::insert($validated['person']);
            if ($row instanceof WP_Error) {
                return $row;
            }

            $personId = (string) $row['id'];
            $private  = null;

            if ($canManagePrivate) {
                if (isset($validated['private'])) {
                    $saved = PrivateDetailsRepository::upsert($personId, $validated['private']);
                    if (!$saved) {
                        return new WP_Error('giapha_server', __('Không thể lưu thông tin riêng tư.', 'laca'), ['status' => 500]);
                    }
                    AuditLog::record('private', $personId, 'create', null, $validated['private'], 'app');
                }
                $private = PrivateDetailsRepository::findByPersonId($personId);
            }

            AuditLog::record('person', $personId, 'create', null, $row, 'app');
            DataVersion::bump();

            $avatarUrl = MediaStorage::signUrl(
                isset($row['avatar_path']) && is_string($row['avatar_path']) ? $row['avatar_path'] : null,
                get_current_user_id()
            );
            $gravePhotoUrl = MediaStorage::signUrl(
                isset($row['grave_photo_path']) && is_string($row['grave_photo_path']) ? $row['grave_photo_path'] : null,
                get_current_user_id()
            );
            $formatted = PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl);
        return PrivacyFilter::maskPerson($formatted);
        });
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function updatePerson(string $id, array $input, bool $canManagePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $validated = Validator::validatePersonPayload($input, true, $canManagePrivate);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $mergedDatesError = Validator::validateSolarDates(array_merge($existing, $validated['person']));
        if ($mergedDatesError instanceof WP_Error) {
            return $mergedDatesError;
        }

        $expectedUpdatedAt = $validated['expected_updated_at'] ?? null;

        return Transaction::run(static function () use ($id, $existing, $validated, $canManagePrivate, $expectedUpdatedAt) {
            $row = PersonRepository::update($id, $validated['person'], $expectedUpdatedAt);
            if ($row instanceof WP_Error) {
                return $row;
            }

            $private = null;
            if ($canManagePrivate) {
                if (isset($validated['private'])) {
                    $prevPriv = PrivateDetailsRepository::findByPersonId($id);
                    $saved = PrivateDetailsRepository::upsert($id, $validated['private']);
                    if (!$saved) {
                        return new WP_Error('giapha_server', __('Không thể cập nhật thông tin riêng tư.', 'laca'), ['status' => 500]);
                    }
                    AuditLog::record('private', $id, 'update', $prevPriv, $validated['private'], 'app');
                }
                $private = PrivateDetailsRepository::findByPersonId($id);
            }

            AuditLog::record('person', $id, 'update', $existing, $row, 'app');
            DataVersion::bump();

            $avatarUrl = MediaStorage::signUrl(
                isset($row['avatar_path']) && is_string($row['avatar_path']) ? $row['avatar_path'] : null,
                get_current_user_id()
            );
            $gravePhotoUrl = MediaStorage::signUrl(
                isset($row['grave_photo_path']) && is_string($row['grave_photo_path']) ? $row['grave_photo_path'] : null,
                get_current_user_id()
            );
            $formatted = PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl);
        return PrivacyFilter::maskPerson($formatted);
        });
    }

    /**
     * Xoá thành viên cùng toàn bộ quan hệ, dữ liệu riêng tư, nguồn tư liệu, liên kết album và tag gallery
     * trong 1 transaction. Trả kèm gói khôi phục cho nút Hoàn tác (10 giây); file ảnh đại diện/ảnh mộ
     * được hẹn xoá sau 15 phút qua WP-Cron để khôi phục còn nguyên ảnh (GP-12 E.3).
     *
     * @return array{deleted: bool, id: string, restore: array<string, mixed>}|WP_Error
     */
    public static function deletePerson(string $id, bool $requireUnlinked = false, bool $includePrivate = false)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $oldAvatarPath = isset($existing['avatar_path']) && is_string($existing['avatar_path']) && $existing['avatar_path'] !== ''
            ? $existing['avatar_path']
            : null;
        $oldGravePhotoPath = isset($existing['grave_photo_path']) && is_string($existing['grave_photo_path']) && $existing['grave_photo_path'] !== ''
            ? $existing['grave_photo_path']
            : null;
        $existingGravePhotos = GravePhotoRepository::findByPersonId($id);
        $allGravePaths       = [];
        if ($oldGravePhotoPath !== null) {
            $allGravePaths[] = $oldGravePhotoPath;
        }
        foreach ($existingGravePhotos as $gp) {
            if (isset($gp['path']) && is_string($gp['path']) && $gp['path'] !== '') {
                $allGravePaths[] = $gp['path'];
            }
        }

        $result = Transaction::run(static function () use ($id, $existing, $requireUnlinked, $includePrivate, $existingGravePhotos) {
            $existingRels = RelationshipRepository::findByPersonId($id);
            if ($requireUnlinked && count($existingRels) > 0) {
                return new WP_Error(
                    'giapha_conflict',
                    __('Không thể xoá thành viên đang có mối quan hệ.', 'laca'),
                    ['status' => 409]
                );
            }

            $existingPrivate        = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
            $existingSources        = PersonSourceRepository::findRawByPersonId($id);
            $existingAlbumIds       = GalleryAlbumRepository::findAlbumIdsByPersonId($id);
            $existingGalleryItemIds = PersonRepository::findGalleryItemIdsByPersonId($id);

            RelationshipRepository::deleteByPersonId($id);
            PrivateDetailsRepository::deleteByPersonId($id);
            PersonRepository::deleteGalleryTagsByPersonId($id);
            GalleryAlbumRepository::deleteAlbumPersonsByPersonId($id);
            PersonSourceRepository::deleteByPersonId($id);
            GravePhotoRepository::deleteByPersonId($id);

            $deleted = PersonRepository::delete($id);
            if (!$deleted) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
            }

            $beforeWithRels                  = $existing;
            $beforeWithRels['relationships'] = $existingRels;
            AuditLog::record('person', $id, 'delete', $beforeWithRels, null, 'app');
            DataVersion::bump();

            $restoreBundle = [
                'person'           => $existing,
                'relationships'    => $existingRels,
                'person_sources'   => $existingSources,
                'album_ids'        => $existingAlbumIds,
                'gallery_item_ids' => $existingGalleryItemIds,
                'grave_photos'     => $existingGravePhotos,
            ];
            if ($includePrivate) {
                $restoreBundle['private'] = $existingPrivate;
            }

            return [
                'deleted' => true,
                'id'      => $id,
                'restore' => $restoreBundle,
            ];
        });

        if (!($result instanceof WP_Error)) {
            $mediaToDefer = array_values(array_unique(array_filter(array_merge([$oldAvatarPath], $allGravePaths))));
            if ($mediaToDefer !== []) {
                CronScheduler::scheduleDeferredMediaDelete($id, $mediaToDefer);
            }
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $result;
    }

    /**
     * Khôi phục thành viên vừa xoá (giữ nguyên UUID, quan hệ, nguồn tư liệu, liên kết album, thẻ ảnh,
     * thông tin riêng tư nếu có cap giapha_manage) trong 1 transaction và huỷ hẹn xoá ảnh (GP-12 E.3).
     *
     * @param array<string, mixed> $bundle
     * @return array{restored: bool, person: array<string, mixed>, relationships_restored: int}|WP_Error
     */
    public static function restorePerson(array $bundle, bool $canManagePrivate)
    {
        $personRaw = isset($bundle['person']) && is_array($bundle['person']) ? $bundle['person'] : null;
        if ($personRaw === null) {
            return Validator::invalid('person', __('Thiếu dữ liệu thành viên cần khôi phục.', 'laca'));
        }

        $id = isset($personRaw['id']) && is_string($personRaw['id']) ? trim($personRaw['id']) : '';
        if (!Validator::isUuid($id)) {
            return Validator::invalid('person.id', __('Mã thành viên cần khôi phục không hợp lệ.', 'laca'));
        }

        if (PersonRepository::exists($id)) {
            return new WP_Error(
                'giapha_duplicate',
                __('Thành viên với mã này đã tồn tại trong gia phả.', 'laca'),
                ['status' => 409]
            );
        }

        // GP-17c: Chỉ cho phép khôi phục các đường dẫn ảnh thật sự thuộc thành viên này (lưu trong transient khi xoá).
        $allowedPaths = CronScheduler::getDeferredMediaPaths($id);

        $validated = Validator::validatePersonPayload($personRaw, false, false);
        if ($validated instanceof WP_Error) {
            return $validated;
        }
        $personData = $validated['person'];

        // Giữ lại đường dẫn ảnh an toàn (không chứa ..) VÀ nằm trong danh sách cho phép phía server.
        foreach (['avatar_path' => 'avatars', 'grave_photo_path' => 'graves'] as $col => $bucket) {
            if (isset($personRaw[$col]) && is_string($personRaw[$col])) {
                $relPath = trim($personRaw[$col]);
                if (
                    $relPath !== '' &&
                    strpos($relPath, '..') === false &&
                    preg_match('#^' . $bucket . '/[a-zA-Z0-9._/-]+$#', $relPath) === 1 &&
                    in_array($relPath, $allowedPaths, true)
                ) {
                    $personData[$col] = $relPath;
                }
            }
        }
        if (array_key_exists('status_confirmed', $personRaw)) {
            $personData['status_confirmed'] = Validator::validateBool($personRaw['status_confirmed']) ? 1 : 0;
        }

        // Validate private details nếu người khôi phục có quyền giapha_manage
        $privateData = null;
        if ($canManagePrivate && isset($bundle['private']) && is_array($bundle['private'])) {
            $privValidated = Validator::validatePersonPayload($bundle['private'], true, true);
            if (!($privValidated instanceof WP_Error) && isset($privValidated['private'])) {
                $privateData = $privValidated['private'];
            }
        }

        // Chuẩn bị danh sách quan hệ cần khôi phục
        $relsRaw      = isset($bundle['relationships']) && is_array($bundle['relationships']) ? $bundle['relationships'] : [];
        $preparedRels = [];
        foreach ($relsRaw as $idx => $rel) {
            if (!is_array($rel)) {
                continue;
            }
            $rValidated = Validator::validateRelationshipPayload($rel);
            if ($rValidated instanceof WP_Error) {
                return $rValidated;
            }
            if ($rValidated['person_a'] !== $id && $rValidated['person_b'] !== $id) {
                return Validator::invalid("relationships.{$idx}", __('Mối quan hệ khôi phục không liên kết với thành viên này.', 'laca'));
            }
            $otherId = $rValidated['person_a'] === $id ? $rValidated['person_b'] : $rValidated['person_a'];
            if (!PersonRepository::exists($otherId)) {
                // Người kia đã bị xoá trong lúc chờ Hoàn tác -> bỏ qua quan hệ này thay vì lỗi toàn bộ.
                continue;
            }
            $entry = [
                'type'       => $rValidated['type'],
                'person_a'   => $rValidated['person_a'],
                'person_b'   => $rValidated['person_b'],
                'note'       => $rValidated['note'],
                'status'     => $rValidated['status'],
                'ended_year' => $rValidated['ended_year'],
            ];
            if (isset($rel['id']) && is_string($rel['id']) && Validator::isUuid(trim($rel['id']))) {
                $entry['id'] = trim($rel['id']);
            }
            if (isset($rel['created_at']) && is_string($rel['created_at']) && trim($rel['created_at']) !== '') {
                $entry['created_at'] = trim($rel['created_at']);
            }
            $preparedRels[] = $entry;
        }

        $sourcesRaw        = isset($bundle['person_sources']) && is_array($bundle['person_sources']) ? $bundle['person_sources'] : [];
        $albumIdsRaw       = isset($bundle['album_ids']) && is_array($bundle['album_ids']) ? $bundle['album_ids'] : [];
        $galleryItemIdsRaw = isset($bundle['gallery_item_ids']) && is_array($bundle['gallery_item_ids']) ? $bundle['gallery_item_ids'] : [];
        $gravePhotosRaw    = isset($bundle['grave_photos']) && is_array($bundle['grave_photos']) ? $bundle['grave_photos'] : [];

        $txResult = Transaction::run(static function () use (
            $id,
            $personData,
            $privateData,
            $preparedRels,
            $sourcesRaw,
            $albumIdsRaw,
            $galleryItemIdsRaw,
            $gravePhotosRaw,
            $allowedPaths
        ) {
            if (PersonRepository::exists($id)) {
                return new WP_Error(
                    'giapha_duplicate',
                    __('Thành viên với mã này đã tồn tại trong gia phả.', 'laca'),
                    ['status' => 409]
                );
            }

            $inserted = PersonRepository::insert($personData, $id);
            if ($inserted instanceof WP_Error) {
                return $inserted;
            }

            if ($privateData !== null) {
                $savedPriv = PrivateDetailsRepository::upsert($id, $privateData);
                if (!$savedPriv) {
                    return new WP_Error('giapha_server', __('Không thể khôi phục thông tin riêng tư.', 'laca'), ['status' => 500]);
                }
            }

            $restoredRels = [];
            foreach ($preparedRels as $spec) {
                if (RelationshipRepository::existsDuplicate($spec['type'], $spec['person_a'], $spec['person_b'])) {
                    continue;
                }
                if (
                    ($spec['type'] === 'biological_child' || $spec['type'] === 'adopted_child') &&
                    self::wouldCreateAncestorCycle($spec['person_a'], $spec['person_b'])
                ) {
                    return new WP_Error('giapha_cycle', __('Quan hệ khôi phục tạo vòng lặp tổ tiên.', 'laca'), ['status' => 409]);
                }
                $relRow = RelationshipRepository::insert($spec);
                if ($relRow instanceof WP_Error) {
                    return $relRow;
                }
                $restoredRels[] = $relRow;
            }

            PersonSourceRepository::restoreRawRows($id, $sourcesRaw);
            GalleryAlbumRepository::restoreAlbumPersons($id, $albumIdsRaw);
            PersonRepository::restoreGalleryItemIds($id, $galleryItemIdsRaw);

            $insertedGraveCount = 0;
            $seenGravePaths     = [];
            if ($gravePhotosRaw !== []) {
                foreach ($gravePhotosRaw as $gp) {
                    if ($insertedGraveCount >= GravePhotoRepository::MAX_PHOTOS_PER_PERSON) {
                        break;
                    }
                    if (!is_array($gp) || empty($gp['path']) || !is_string($gp['path'])) {
                        continue;
                    }
                    $gpPath = trim($gp['path']);
                    if (
                        $gpPath === '' ||
                        isset($seenGravePaths[$gpPath]) ||
                        strpos($gpPath, '..') !== false ||
                        preg_match('#^graves/[a-zA-Z0-9._/-]+$#', $gpPath) !== 1 ||
                        !in_array($gpPath, $allowedPaths, true)
                    ) {
                        continue;
                    }
                    $seenGravePaths[$gpPath] = true;

                    $candidateId = (isset($gp['id']) && is_string($gp['id'])) ? trim($gp['id']) : '';
                    $photoId     = ($candidateId !== '' && Validator::isUuid($candidateId) && GravePhotoRepository::findById($candidateId) === null)
                        ? $candidateId
                        : null;
                    $sortOrder   = (isset($gp['sort_order']) && is_numeric($gp['sort_order']))
                        ? max(0, (int) $gp['sort_order'])
                        : $insertedGraveCount;

                    // GP-17c: Bỏ qua created_by và created_at từ client.
                    GravePhotoRepository::insert(
                        $id,
                        $gpPath,
                        $sortOrder,
                        null,
                        $photoId,
                        null
                    );
                    $insertedGraveCount++;
                }
            }

            if (
                $insertedGraveCount === 0 &&
                isset($personData['grave_photo_path']) &&
                is_string($personData['grave_photo_path']) &&
                $personData['grave_photo_path'] !== '' &&
                in_array($personData['grave_photo_path'], $allowedPaths, true)
            ) {
                // F3 + GP-17c: Gói khôi phục cũ chỉ có grave_photo_path (đã kiểm allowlist) → đưa vào bảng mới.
                GravePhotoRepository::insert($id, $personData['grave_photo_path'], 0, null);
                $insertedGraveCount++;
            }

            if ($insertedGraveCount > 0 || $gravePhotosRaw !== []) {
                GravePhotoRepository::syncPersonCoverPath($id);
            }

            $auditAfter                  = $inserted;
            $auditAfter['relationships'] = $restoredRels;
            AuditLog::record('person', $id, 'restore', null, $auditAfter, 'app');
            DataVersion::bump();

            return [
                'row'                    => $inserted,
                'relationships_restored' => count($restoredRels),
            ];
        });

        if ($txResult instanceof WP_Error) {
            return $txResult;
        }

        CronScheduler::cancelDeferredMediaDelete($id);
        GenerationService::syncAll();
        PublicShortcodes::flushCache();

        $freshRow      = PersonRepository::findById($id) ?? $txResult['row'];
        $uid           = get_current_user_id();
        $private       = $canManagePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl     = MediaStorage::signUrl(isset($freshRow['avatar_path']) ? (string) $freshRow['avatar_path'] : null, $uid);
        $gravePhotoUrl = MediaStorage::signUrl(isset($freshRow['grave_photo_path']) ? (string) $freshRow['grave_photo_path'] : null, $uid);

        return [
            'restored'               => true,
            'person'                 => PrivacyFilter::maskPerson(PersonRepository::formatForApi($freshRow, $private, $avatarUrl, $gravePhotoUrl)),
            'relationships_restored' => $txResult['relationships_restored'],
        ];
    }

    /**
     * Cập nhật thứ tự sinh (birth_order) cho danh sách con trong 1 transaction (GP-12 E.2).
     * Hỗ trợ truyền `ordered_ids` (gán 1..N) hoặc `items: [{ id, birth_order }]` (dùng cả cho Hoàn tác).
     *
     * @param array<string, mixed> $input
     * @return array{updated: int, items: array<int, array{id: string, birth_order: ?int}>, previous: array<int, array{id: string, birth_order: ?int}>}|WP_Error
     */
    public static function reorderChildren(array $input)
    {
        $items = [];
        if (isset($input['items']) && is_array($input['items'])) {
            foreach ($input['items'] as $idx => $item) {
                if (!is_array($item)) {
                    return Validator::invalid("items.{$idx}", __('Mục cập nhật thứ tự không hợp lệ.', 'laca'));
                }
                $pid = isset($item['id']) && is_string($item['id']) ? trim($item['id']) : '';
                if (!Validator::isUuid($pid)) {
                    return Validator::invalid("items.{$idx}.id", __('Mã thành viên không hợp lệ.', 'laca'));
                }
                $bo = $item['birth_order'] ?? null;
                if ($bo !== null && $bo !== '') {
                    if (!is_numeric($bo) || (int) $bo < 1 || (int) $bo > 100) {
                        return Validator::invalid("items.{$idx}.birth_order", __('Thứ tự trong nhà phải từ 1 đến 100.', 'laca'));
                    }
                    $bo = (int) $bo;
                } else {
                    $bo = null;
                }
                $items[] = ['id' => $pid, 'birth_order' => $bo];
            }
        } elseif (isset($input['ordered_ids']) && is_array($input['ordered_ids'])) {
            foreach ($input['ordered_ids'] as $idx => $rawId) {
                $pid = is_string($rawId) ? trim($rawId) : '';
                if (!Validator::isUuid($pid)) {
                    return Validator::invalid("ordered_ids.{$idx}", __('Mã thành viên không hợp lệ.', 'laca'));
                }
                $items[] = ['id' => $pid, 'birth_order' => $idx + 1];
            }
        } else {
            return Validator::invalid('ordered_ids', __('Thiếu danh sách thứ tự con cần cập nhật.', 'laca'));
        }

        if ($items === []) {
            return Validator::invalid('ordered_ids', __('Danh sách thứ tự con không được rỗng.', 'laca'));
        }
        if (count($items) > 100) {
            return new WP_Error('giapha_too_large', __('Số lượng thành viên vượt quá giới hạn.', 'laca'), ['status' => 413]);
        }

        $seen = [];
        foreach ($items as $it) {
            if (isset($seen[$it['id']])) {
                return Validator::invalid('ordered_ids', __('Danh sách chứa thành viên bị trùng.', 'laca'));
            }
            $seen[$it['id']] = true;
        }

        return Transaction::run(static function () use ($items) {
            $previous = [];
            foreach ($items as $it) {
                $existing = PersonRepository::findById($it['id']);
                if ($existing === null) {
                    return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên cần đổi thứ tự.', 'laca'), ['status' => 404]);
                }
                $prevOrder = isset($existing['birth_order']) && $existing['birth_order'] !== null && $existing['birth_order'] !== ''
                    ? (int) $existing['birth_order']
                    : null;
                $previous[] = [
                    'id'          => $it['id'],
                    'birth_order' => $prevOrder,
                ];

                $updated = PersonRepository::update($it['id'], ['birth_order' => $it['birth_order']]);
                if ($updated instanceof WP_Error) {
                    return $updated;
                }
                AuditLog::record('person', $it['id'], 'update', $existing, $updated, 'app');
            }

            DataVersion::bump();
            return [
                'updated'  => count($items),
                'items'    => $items,
                'previous' => $previous,
            ];
        });
    }

    /**
     * Kiểm tra xem việc gắn `$parentId` làm cha/mẹ của `$childId` có tạo vòng lặp tổ tiên hay không.
     */
    public static function wouldCreateAncestorCycle(string $parentId, string $childId, ?string $ignoreRelId = null): bool
    {
        if ($parentId === $childId) {
            return true;
        }
        $allRels = RelationshipRepository::findAll();
        $parentsOf = [];
        foreach ($allRels as $r) {
            if ($ignoreRelId !== null && (string) ($r['id'] ?? '') === $ignoreRelId) {
                continue;
            }
            $t = (string) ($r['type'] ?? '');
            if ($t === 'biological_child' || $t === 'adopted_child') {
                $parentsOf[(string) $r['person_b']][] = (string) $r['person_a'];
            }
        }

        $queue   = [$parentId];
        $visited = [$parentId => true];
        while ($queue !== []) {
            $cur = array_shift($queue);
            foreach ($parentsOf[$cur] ?? [] as $anc) {
                if ($anc === $childId) {
                    return true;
                }
                if (!isset($visited[$anc])) {
                    $visited[$anc] = true;
                    $queue[]       = $anc;
                }
            }
        }
        return false;
    }

    /**
     * Kiểm tra chu trình trên đồ thị gộp: toàn bộ cạnh cha→con hiện có trong DB
     * cộng thêm mọi cạnh cha→con mới trong batch (bao gồm nút `temp_id`) (GP-14b T3).
     *
     * @param array<int, array{parent: string, child: string}> $newChildEdges
     */
    private static function hasAncestorCycleWithNewEdges(array $newChildEdges): bool
    {
        if ($newChildEdges === []) {
            return false;
        }

        $childrenOf = [];
        foreach (RelationshipRepository::findAll() as $r) {
            $t = (string) ($r['type'] ?? '');
            if ($t === 'biological_child' || $t === 'adopted_child') {
                $childrenOf[(string) $r['person_a']][] = (string) $r['person_b'];
            }
        }

        $startNodes = [];
        foreach ($newChildEdges as $edge) {
            $p = $edge['parent'];
            $c = $edge['child'];
            if ($p === $c) {
                return true;
            }
            $childrenOf[$p][] = $c;
            $startNodes[$p]   = true;
            $startNodes[$c]   = true;
        }

        // 0/unset = chưa thăm, 1 = đang trên ngăn xếp DFS, 2 = đã xong
        $state = [];
        foreach (array_keys($startNodes) as $start) {
            if (($state[$start] ?? 0) !== 0) {
                continue;
            }
            $stack = [[$start, 0]];
            $state[$start] = 1;
            while ($stack !== []) {
                $topIdx = count($stack) - 1;
                $node   = $stack[$topIdx][0];
                $idx    = $stack[$topIdx][1];
                $nexts  = $childrenOf[$node] ?? [];
                if ($idx < count($nexts)) {
                    $stack[$topIdx][1] = $idx + 1;
                    $neighbor = $nexts[$idx];
                    $nState   = $state[$neighbor] ?? 0;
                    if ($nState === 1) {
                        return true;
                    }
                    if ($nState === 0) {
                        $state[$neighbor] = 1;
                        $stack[]          = [$neighbor, 0];
                    }
                } else {
                    $state[$node] = 2;
                    array_pop($stack);
                }
            }
        }

        return false;
    }

    /**
     * Lấy danh sách vợ/chồng của 1 thành viên kèm tình trạng hôn nhân thực tế.
     * `widowed` tự suy ra nếu vợ/chồng đã mất trong khi người neo còn sống (không tự ghi DB).
     *
     * @param array<string, mixed>|null $anchorRow
     * @return array<int, array{id: string, status: string, effective_status: string, ended_year: ?int}>
     */
    public static function getSpousesForCoParentRule(string $anchorId, ?array $anchorRow = null): array
    {
        $anchor          = $anchorRow ?? PersonRepository::findById($anchorId);
        $anchorDeceased  = !empty($anchor['is_deceased']);
        $rels            = RelationshipRepository::findByPersonId($anchorId);
        $out             = [];
        $seen            = [];

        foreach ($rels as $r) {
            if ((string) ($r['type'] ?? '') !== 'marriage') {
                continue;
            }
            $pa      = (string) $r['person_a'];
            $pb      = (string) $r['person_b'];
            $spId    = $pa === $anchorId ? $pb : ($pb === $anchorId ? $pa : '');
            if ($spId === '' || isset($seen[$spId])) {
                continue;
            }
            $seen[$spId] = true;
            $spRow       = PersonRepository::findById($spId);
            $spDeceased  = !empty($spRow['is_deceased']);
            $dbStatus    = isset($r['status']) && is_string($r['status']) && $r['status'] !== ''
                ? $r['status']
                : 'active';
            $effective = $dbStatus;
            if ($dbStatus === 'active' && $spDeceased && !$anchorDeceased) {
                $effective = 'widowed';
            }
            $endedYear = isset($r['ended_year']) && $r['ended_year'] !== null && $r['ended_year'] !== ''
                ? (int) $r['ended_year']
                : null;
            $out[] = [
                'id'               => $spId,
                'status'           => $dbStatus,
                'effective_status' => $effective,
                'ended_year'       => $endedYear,
            ];
        }

        return $out;
    }

    /**
     * Áp dụng luật H3 xác định loại quan hệ con + cha/mẹ còn lại cho người neo.
     *
     * @param array<string, mixed>      $anchorRow
     * @param string                    $childKind          'ruot'|'nuoi'|'roi'
     * @param string|null               $otherParentId
     * @param bool                      $otherParentUnknown
     * @param string                    $errorField         Tên trường trả lỗi 422 (vd 'relation.other_parent_id')
     * @return array{rel_type: string, rel_note: ?string, other_parent_id: ?string}|WP_Error
     */
    public static function resolveChildCoParent(
        array $anchorRow,
        string $childKind,
        ?string $otherParentId,
        bool $otherParentUnknown,
        string $errorField = 'relation.other_parent_id'
    ) {
        if (!in_array($childKind, Validator::CHILD_KINDS, true)) {
            return Validator::unprocessable('relation.child_kind', __('Loại con không hợp lệ.', 'laca'));
        }

        $anchorId   = (string) $anchorRow['id'];
        $spouses    = self::getSpousesForCoParentRule($anchorId, $anchorRow);
        $spouseIds  = array_column($spouses, 'id');
        $spouseSet  = array_flip($spouseIds);

        if ($otherParentId !== null && $otherParentId !== '') {
            if (!Validator::isUuid($otherParentId)) {
                return Validator::unprocessable($errorField, __('Mã cha/mẹ còn lại không hợp lệ.', 'laca'));
            }
            if ($otherParentId === $anchorId) {
                return Validator::unprocessable($errorField, __('Cha và mẹ không thể là cùng một người.', 'laca'));
            }
            if (PersonRepository::findById($otherParentId) === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy cha/mẹ liên kết.', 'laca'), ['status' => 404]);
            }

            if ($childKind === 'ruot' || $childKind === 'nuoi') {
                if (!isset($spouseSet[$otherParentId])) {
                    return Validator::unprocessable(
                        $errorField,
                        __('Cha/mẹ còn lại phải là vợ hoặc chồng của thành viên gốc.', 'laca')
                    );
                }
            } else {
                // Con rơi: KHÔNG được là vợ/chồng chính thức của người neo
                if (isset($spouseSet[$otherParentId])) {
                    return Validator::unprocessable(
                        $errorField,
                        __('Con ngoài giá thú không thể chọn vợ hoặc chồng chính thức làm cha/mẹ còn lại.', 'laca')
                    );
                }
            }
        } else {
            $otherParentId = null;
        }

        $resolvedOther = $otherParentId;

        if ($childKind === 'ruot' && $resolvedOther === null && !$otherParentUnknown) {
            if (count($spouses) === 1 && $spouses[0]['effective_status'] === 'active') {
                $resolvedOther = $spouses[0]['id'];
            } elseif (count($spouses) >= 1) {
                // Có >= 2 vợ/chồng, HOẶC 1 vợ/chồng duy nhất đã ly hôn hoặc goá -> bắt chọn
                return Validator::unprocessable($errorField, __('Vui lòng chọn mẹ/cha của người con.', 'laca'));
            }
        }

        $relType = $childKind === 'nuoi' ? 'adopted_child' : 'biological_child';
        $relNote = $childKind === 'roi' ? Validator::OUT_OF_WEDLOCK_NOTE : null;

        return [
            'rel_type'        => $relType,
            'rel_note'        => $relNote,
            'other_parent_id' => $resolvedOther,
        ];
    }

    /**
     * Thêm nhanh 1 thành viên kèm quan hệ (con / vợ chồng / cha mẹ / anh chị em) trong 1 Transaction (GP-10 B + GP-16 H0/H3).
     * Lỗi bất kỳ bước nào sẽ rollback toàn bộ, không để lại người mồ côi.
     *
     * @param array<string, mixed> $input { person: array, relation: { kind, anchor_id, other_parent_id?, other_parent_unknown?, child_kind?, spouse_order?, status?, ended_year? } }
     * @return array{person: array<string, mixed>, relationships: array<int, array<string, mixed>>, relationship_ids: string[]}|WP_Error
     */
    public static function quickAdd(array $input, bool $canManagePrivate)
    {
        $personInput   = isset($input['person']) && is_array($input['person']) ? $input['person'] : null;
        $relationInput = isset($input['relation']) && is_array($input['relation']) ? $input['relation'] : null;

        if ($personInput === null) {
            return Validator::invalid('person', __('Thông tin thành viên không hợp lệ.', 'laca'));
        }
        if ($relationInput === null) {
            return Validator::invalid('relation', __('Thông tin quan hệ không hợp lệ.', 'laca'));
        }

        $allowedKinds = ['child', 'spouse', 'parent', 'sibling'];
        $kind         = Validator::validateEnum($relationInput['kind'] ?? null, $allowedKinds, 'relation.kind');
        if ($kind instanceof WP_Error) {
            return $kind;
        }

        $anchorId = isset($relationInput['anchor_id']) && is_string($relationInput['anchor_id'])
            ? trim($relationInput['anchor_id'])
            : '';
        if (!Validator::isUuid($anchorId)) {
            return Validator::invalid('relation.anchor_id', __('Mã thành viên gốc không hợp lệ.', 'laca'));
        }

        $anchor = PersonRepository::findById($anchorId);
        if ($anchor === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên liên kết.', 'laca'), ['status' => 404]);
        }

        $otherParentId = null;
        if (isset($relationInput['other_parent_id']) && is_string($relationInput['other_parent_id']) && trim($relationInput['other_parent_id']) !== '') {
            $otherParentId = trim($relationInput['other_parent_id']);
        }
        $otherParentUnknown = Validator::validateBool($relationInput['other_parent_unknown'] ?? false);

        $childKind = 'ruot';
        if (isset($relationInput['child_kind']) && is_string($relationInput['child_kind']) && trim($relationInput['child_kind']) !== '') {
            $vChildKind = Validator::validateEnum(trim($relationInput['child_kind']), Validator::CHILD_KINDS, 'relation.child_kind');
            if ($vChildKind instanceof WP_Error) {
                return $vChildKind;
            }
            $childKind = $vChildKind;
        }

        $spouseOrder = Validator::sanitizeSingleLine($relationInput['spouse_order'] ?? null, 'relation.spouse_order', 100, false);
        if ($spouseOrder instanceof WP_Error) {
            return $spouseOrder;
        }
        if ($kind === 'spouse' && $spouseOrder === Validator::OUT_OF_WEDLOCK_NOTE) {
            return Validator::invalid('relation.spouse_order', __('Ghi chú ngoài giá thú chỉ được dùng cho quan hệ cha mẹ – con.', 'laca'));
        }

        $marriageStatus    = 'active';
        $marriageEndedYear = null;
        if ($kind === 'spouse') {
            $vStatus = Validator::validateMarriageStatus($relationInput['status'] ?? null, 'relation.status');
            if ($vStatus instanceof WP_Error) {
                return $vStatus;
            }
            $marriageStatus = $vStatus;
            $vEnded         = Validator::validateEndedYear($relationInput['ended_year'] ?? null, 'relation.ended_year');
            if ($vEnded instanceof WP_Error) {
                return $vEnded;
            }
            $marriageEndedYear = $marriageStatus === 'active' ? null : $vEnded;
        }

        // Mặc định đánh dấu dâu/rể khi thêm vợ/chồng nếu client không truyền cờ riêng.
        if ($kind === 'spouse' && !array_key_exists('is_in_law', $personInput)) {
            $personInput['is_in_law'] = true;
        }

        $validated = Validator::validatePersonPayload($personInput, false, $canManagePrivate);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        // Kiểm tra nghiệp vụ quan hệ trước khi ghi
        $anchorRels = RelationshipRepository::findByPersonId($anchorId);
        $anchorParentIds = [];
        foreach ($anchorRels as $r) {
            $rType = (string) ($r['type'] ?? '');
            if (($rType === 'biological_child' || $rType === 'adopted_child') && (string) $r['person_b'] === $anchorId) {
                $anchorParentIds[] = (string) $r['person_a'];
            }
        }
        $anchorParentIds = array_values(array_unique($anchorParentIds));

        if ($kind === 'parent' && count($anchorParentIds) >= 2) {
            return new WP_Error(
                'giapha_conflict',
                __('Thành viên này đã có đủ cha và mẹ.', 'laca'),
                ['status' => 409]
            );
        }

        if ($kind === 'sibling' && count($anchorParentIds) === 0) {
            return Validator::invalid(
                'relation.kind',
                __('Thành viên này chưa có thông tin cha mẹ nên chưa thể thêm anh/chị/em cùng cha mẹ.', 'laca')
            );
        }

        $childRelType    = 'biological_child';
        $childRelNote    = null;
        $resolvedOther   = $otherParentId;
        $coParentSkipped = false;
        if ($kind === 'child') {
            $coParentCheck = self::resolveChildCoParent(
                $anchor,
                $childKind,
                $otherParentId,
                $otherParentUnknown,
                'relation.other_parent_id'
            );
            if ($coParentCheck instanceof WP_Error) {
                return $coParentCheck;
            }
            $childRelType  = $coParentCheck['rel_type'];
            $childRelNote  = $coParentCheck['rel_note'];
            $resolvedOther = $coParentCheck['other_parent_id'];

            // S1: Nếu cha/mẹ còn lại được server TỰ NỐI (không do client gửi explicit), kiểm tra quyền chi
            if ($resolvedOther !== null && $otherParentId === null) {
                $uid = get_current_user_id();
                if ($uid > 0 && !Capabilities::can(Capabilities::CAP_EDIT, $uid) && !Capabilities::canEditPerson($uid, $resolvedOther)) {
                    $resolvedOther   = null;
                    $coParentSkipped = true;
                }
            }
        }

        $marryExistingParentId = null;
        if ($kind === 'parent' && isset($relationInput['marry_existing_parent_id']) && is_string($relationInput['marry_existing_parent_id']) && trim($relationInput['marry_existing_parent_id']) !== '') {
            $mpid = trim($relationInput['marry_existing_parent_id']);
            if (!Validator::isUuid($mpid) || !in_array($mpid, $anchorParentIds, true)) {
                return Validator::unprocessable(
                    'relation.marry_existing_parent_id',
                    __('Người kết hôn cùng phải là cha hoặc mẹ hiện có của thành viên này.', 'laca')
                );
            }
            $marryExistingParentId = $mpid;
        }

        // T4: Với user không có CAP_EDIT, kiểm tra quyền chi cho từng cha/mẹ hiện có của người gốc khi thêm anh/chị/em
        if ($kind === 'sibling') {
            $uid = get_current_user_id();
            if ($uid > 0 && !Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
                foreach ($anchorParentIds as $existingParentId) {
                    if (!Capabilities::canEditPerson($uid, $existingParentId)) {
                        return new WP_Error(
                            'giapha_forbidden',
                            __('Cha/mẹ của thành viên này nằm ngoài phạm vi chi bạn quản lý.', 'laca'),
                            ['status' => 403]
                        );
                    }
                }
            }
        }

        // GP-14 A8: Thêm anh/chị/em nhanh khi người gốc chỉ có 1 cha/mẹ và cha/mẹ đó có đúng 1 vợ/chồng đang chung sống → nối cả 2
        if ($kind === 'sibling' && count($anchorParentIds) === 1 && !$otherParentUnknown) {
            $soleParentRow = PersonRepository::findById($anchorParentIds[0]);
            if ($soleParentRow !== null) {
                $soleSpouses = self::getSpousesForCoParentRule($anchorParentIds[0], $soleParentRow);
                if (count($soleSpouses) === 1 && $soleSpouses[0]['effective_status'] === 'active') {
                    $autoSpouseId = $soleSpouses[0]['id'];
                    $uid = get_current_user_id();
                    if ($uid > 0 && !Capabilities::can(Capabilities::CAP_EDIT, $uid) && !Capabilities::canEditPerson($uid, $autoSpouseId)) {
                        $coParentSkipped = true;
                    } else {
                        $anchorParentIds[] = $autoSpouseId;
                    }
                }
            }
        }

        $txResult = Transaction::run(static function () use (
            $validated,
            $canManagePrivate,
            $kind,
            $anchorId,
            $resolvedOther,
            $childRelType,
            $childRelNote,
            $spouseOrder,
            $marriageStatus,
            $marriageEndedYear,
            $anchorParentIds,
            $marryExistingParentId
        ) {
            $personRow = PersonRepository::insert($validated['person']);
            if ($personRow instanceof WP_Error) {
                return $personRow;
            }

            $personId = (string) $personRow['id'];
            $private  = null;

            if ($canManagePrivate) {
                if (isset($validated['private'])) {
                    $saved = PrivateDetailsRepository::upsert($personId, $validated['private']);
                    if (!$saved) {
                        return new WP_Error('giapha_server', __('Không thể lưu thông tin riêng tư.', 'laca'), ['status' => 500]);
                    }
                    AuditLog::record('private', $personId, 'create', null, $validated['private'], 'app');
                }
                $private = PrivateDetailsRepository::findByPersonId($personId);
            }

            $relsToCreate = [];
            if ($kind === 'child') {
                $relsToCreate[] = [
                    'type'     => $childRelType,
                    'person_a' => $anchorId,
                    'person_b' => $personId,
                    'note'     => $childRelNote,
                ];
                if ($resolvedOther !== null) {
                    $relsToCreate[] = [
                        'type'     => $childRelType,
                        'person_a' => $resolvedOther,
                        'person_b' => $personId,
                        'note'     => $childRelNote,
                    ];
                }
            } elseif ($kind === 'spouse') {
                $relsToCreate[] = [
                    'type'       => 'marriage',
                    'person_a'   => $anchorId,
                    'person_b'   => $personId,
                    'note'       => $spouseOrder,
                    'status'     => $marriageStatus,
                    'ended_year' => $marriageEndedYear,
                ];
            } elseif ($kind === 'parent') {
                $relsToCreate[] = [
                    'type'     => 'biological_child',
                    'person_a' => $personId,
                    'person_b' => $anchorId,
                    'note'     => null,
                ];
                if ($marryExistingParentId !== null) {
                    $relsToCreate[] = [
                        'type'       => 'marriage',
                        'person_a'   => $marryExistingParentId,
                        'person_b'   => $personId,
                        'note'       => null,
                        'status'     => 'active',
                        'ended_year' => null,
                    ];
                }
            } elseif ($kind === 'sibling') {
                foreach ($anchorParentIds as $pid) {
                    $relsToCreate[] = [
                        'type'     => 'biological_child',
                        'person_a' => $pid,
                        'person_b' => $personId,
                        'note'     => null,
                    ];
                }
            }

            $createdRels   = [];
            $createdRelIds = [];
            foreach ($relsToCreate as $spec) {
                if (RelationshipRepository::existsDuplicate($spec['type'], $spec['person_a'], $spec['person_b'])) {
                    return new WP_Error('giapha_duplicate', __('Mối quan hệ này đã tồn tại.', 'laca'), ['status' => 409]);
                }
                $relRow = RelationshipRepository::insert($spec);
                if ($relRow instanceof WP_Error) {
                    return $relRow;
                }
                $relId           = (string) $relRow['id'];
                $createdRelIds[] = $relId;
                $createdRels[]   = RelationshipRepository::formatForApi($relRow);
                AuditLog::record('relationship', $relId, 'create', null, $relRow, 'app');
            }

            AuditLog::record('person', $personId, 'create', null, $personRow, 'app');

            return [
                'person_id'        => $personId,
                'private'          => $private,
                'relationships'    => $createdRels,
                'relationship_ids' => $createdRelIds,
            ];
        });

        if ($txResult instanceof WP_Error) {
            return $txResult;
        }

        // Đồng bộ lại số đời (bắt đầu từ generation_start), bump version và xoá cache công khai
        GenerationService::syncAll();
        DataVersion::bump();
        PublicShortcodes::flushCache();

        $freshRow  = PersonRepository::findById($txResult['person_id']);
        $formatted = PersonRepository::formatForApi($freshRow ?? [], $txResult['private'], null, null);

        $response = [
            'person'           => PrivacyFilter::maskPerson($formatted),
            'relationships'    => $txResult['relationships'],
            'relationship_ids' => $txResult['relationship_ids'],
        ];
        if ($coParentSkipped) {
            $response['co_parent_skipped'] = true;
        }
        return $response;
    }

    /**
     * Tải lên và thay thế ảnh đại diện cho thành viên.
     *
     * @param array<string, mixed> $file
     * @return array<string, mixed>|WP_Error
     */
    public static function uploadAvatar(string $id, array $file, bool $includePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $newRelPath = MediaStorage::uploadImage($file, 'avatars', 512, 2097152);
        if ($newRelPath instanceof WP_Error) {
            return $newRelPath;
        }

        $oldPath = isset($existing['avatar_path']) && is_string($existing['avatar_path'])
            ? $existing['avatar_path']
            : null;

        $row = Transaction::run(static function () use ($id, $newRelPath) {
            $updated = PersonRepository::update($id, ['avatar_path' => $newRelPath]);
            if ($updated instanceof WP_Error) {
                return $updated;
            }
            DataVersion::bump();
            return $updated;
        });

        if ($row instanceof WP_Error) {
            MediaStorage::deleteFile($newRelPath);
            return $row;
        }

        if ($oldPath !== null && $oldPath !== $newRelPath && !MediaStorage::isPathReferenced($oldPath)) {
            MediaStorage::deleteFile($oldPath);
        }

        $private   = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl = MediaStorage::signUrl($newRelPath, get_current_user_id());
        return PersonRepository::formatForApi($row, $private, $avatarUrl);
    }

    /**
     * Xoá ảnh đại diện của thành viên.
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function deleteAvatar(string $id, bool $includePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $oldPath = isset($existing['avatar_path']) && is_string($existing['avatar_path'])
            ? $existing['avatar_path']
            : null;

        $row = Transaction::run(static function () use ($id) {
            $updated = PersonRepository::update($id, ['avatar_path' => null]);
            if ($updated instanceof WP_Error) {
                return $updated;
            }
            DataVersion::bump();
            return $updated;
        });

        if ($row instanceof WP_Error) {
            return $row;
        }

        if ($oldPath !== null && !MediaStorage::isPathReferenced($oldPath)) {
            MediaStorage::deleteFile($oldPath);
        }

        $private = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        return PersonRepository::formatForApi($row, $private, null);
    }

    /**
     * Lấy danh sách ảnh mộ phần đã ký URL cho 1 thành viên (GP-17 K3).
     *
     * @return array{photos: array<int, array<string, mixed>>, max: int}|WP_Error
     */
    public static function listGravePhotos(string $personId, int $signingUserId)
    {
        if (!Validator::isUuid($personId)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($personId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $rows = GravePhotoRepository::findByPersonId($personId);
        if ($rows === [] && !empty($existing['grave_photo_path']) && is_string($existing['grave_photo_path'])) {
            $rows = [[
                'id'         => $personId,
                'person_id'  => $personId,
                'path'       => $existing['grave_photo_path'],
                'sort_order' => 0,
                'created_at' => $existing['created_at'] ?? null,
            ]];
        }

        $photos = array_map(
            static fn(array $r): array => GravePhotoRepository::formatForApi($r, $signingUserId),
            $rows
        );

        return [
            'photos' => $photos,
            'max'    => GravePhotoRepository::MAX_PHOTOS_PER_PERSON,
        ];
    }

    /**
     * Thêm một hoặc nhiều ảnh mộ phần (tối đa 10 ảnh/người) (GP-17 K3).
     *
     * @param array<int, array<string, mixed>> $files
     * @return array{photos: array<int, array<string, mixed>>, grave_photo_url: ?string, grave_photo_count: int}|WP_Error
     */
    public static function addGravePhotos(string $personId, array $files, int $userId)
    {
        if (!Validator::isUuid($personId)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($personId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }
        if ($files === []) {
            return Validator::invalid('files', __('Vui lòng chọn ít nhất một tệp ảnh mộ phần.', 'laca'));
        }

        $currentCount = GravePhotoRepository::countByPersonId($personId);
        if ($currentCount + count($files) > GravePhotoRepository::MAX_PHOTOS_PER_PERSON) {
            return Validator::unprocessable(
                'files',
                __('Mỗi người tối đa 10 ảnh mộ phần.', 'laca')
            );
        }

        $uploadedPaths = [];
        foreach ($files as $file) {
            $opt = MediaStorage::uploadOptimized($file, 'graves', [
                'max_edge'   => 1400,
                'thumb_edge' => 240,
                'make_thumb' => false,
            ]);
            if ($opt instanceof WP_Error) {
                foreach ($uploadedPaths as $p) {
                    MediaStorage::deleteFile($p);
                }
                return $opt;
            }
            $uploadedPaths[] = (string) $opt['path'];
        }

        $txResult = Transaction::run(static function () use ($personId, $existing, $uploadedPaths, $userId) {
            $current = GravePhotoRepository::findByPersonId($personId);
            if (count($current) + count($uploadedPaths) > GravePhotoRepository::MAX_PHOTOS_PER_PERSON) {
                return Validator::unprocessable(
                    'files',
                    __('Mỗi người tối đa 10 ảnh mộ phần.', 'laca')
                );
            }

            $nextOrder = 0;
            foreach ($current as $c) {
                $nextOrder = max($nextOrder, ((int) ($c['sort_order'] ?? 0)) + 1);
            }

            foreach ($uploadedPaths as $path) {
                $ins = GravePhotoRepository::insert(
                    $personId,
                    $path,
                    $nextOrder++,
                    $userId > 0 ? $userId : null
                );
                if ($ins instanceof WP_Error) {
                    return $ins;
                }
            }

            $coverPath = GravePhotoRepository::syncPersonCoverPath($personId);
            $freshRows = GravePhotoRepository::findByPersonId($personId);
            AuditLog::record(
                'person',
                $personId,
                'update',
                ['grave_photo_path' => $existing['grave_photo_path'] ?? null, 'grave_photo_count' => count($current)],
                ['grave_photo_path' => $coverPath, 'grave_photo_count' => count($freshRows)],
                'app'
            );
            DataVersion::bump();

            return [
                'rows'       => $freshRows,
                'cover_path' => $coverPath,
            ];
        });

        if ($txResult instanceof WP_Error) {
            foreach ($uploadedPaths as $p) {
                MediaStorage::deleteFile($p);
            }
            return $txResult;
        }

        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW, $userId) ? $userId : 0;
        $photos        = array_map(
            static fn(array $r): array => GravePhotoRepository::formatForApi($r, $signingUserId),
            $txResult['rows']
        );

        $freshPerson = PersonRepository::findById($personId);
        return [
            'photos'            => $photos,
            'grave_photo_url'   => MediaStorage::signUrl($txResult['cover_path'], $signingUserId),
            'grave_photo_count' => count($photos),
            'updated_at'        => $freshPerson !== null ? Validator::formatUtcIso((string) ($freshPerson['updated_at'] ?? '')) : null,
        ];
    }

    /**
     * Xoá 1 ảnh mộ phần theo photoId, đồng bộ lại grave_photo_path về ảnh đầu tiên còn lại (GP-17 K3).
     *
     * @return array{deleted: bool, photos: array<int, array<string, mixed>>, grave_photo_url: ?string, grave_photo_count: int}|WP_Error
     */
    public static function deleteGravePhotoItem(string $personId, string $photoId, int $userId)
    {
        if (!Validator::isUuid($personId) || !Validator::isUuid($photoId)) {
            return Validator::invalid('id', __('Mã không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($personId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $photo = GravePhotoRepository::findById($photoId);
        if ($photo === null || (string) $photo['person_id'] !== $personId) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy ảnh mộ phần.', 'laca'), ['status' => 404]);
        }
        $pathToDelete = isset($photo['path']) && is_string($photo['path']) ? $photo['path'] : null;

        $txResult = Transaction::run(static function () use ($personId, $photoId, $existing) {
            $beforeCount = GravePhotoRepository::countByPersonId($personId);
            GravePhotoRepository::delete($photoId);
            $remaining = GravePhotoRepository::findByPersonId($personId);
            if ($remaining !== []) {
                GravePhotoRepository::updateSortOrders(
                    $personId,
                    array_map(static fn(array $r): string => (string) $r['id'], $remaining)
                );
            }
            $coverPath = GravePhotoRepository::syncPersonCoverPath($personId);
            $freshRows = GravePhotoRepository::findByPersonId($personId);
            AuditLog::record(
                'person',
                $personId,
                'update',
                ['grave_photo_path' => $existing['grave_photo_path'] ?? null, 'grave_photo_count' => $beforeCount],
                ['grave_photo_path' => $coverPath, 'grave_photo_count' => count($freshRows)],
                'app'
            );
            DataVersion::bump();

            return [
                'rows'       => $freshRows,
                'cover_path' => $coverPath,
            ];
        });

        if ($txResult instanceof WP_Error) {
            return $txResult;
        }
        if ($pathToDelete !== null && $pathToDelete !== '' && !MediaStorage::isPathReferenced($pathToDelete)) {
            MediaStorage::deleteFile($pathToDelete);
        }

        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW, $userId) ? $userId : 0;
        $photos        = array_map(
            static fn(array $r): array => GravePhotoRepository::formatForApi($r, $signingUserId),
            $txResult['rows']
        );

        $freshPerson = PersonRepository::findById($personId);
        return [
            'deleted'           => true,
            'photos'            => $photos,
            'grave_photo_url'   => MediaStorage::signUrl($txResult['cover_path'], $signingUserId),
            'grave_photo_count' => count($photos),
            'updated_at'        => $freshPerson !== null ? Validator::formatUtcIso((string) ($freshPerson['updated_at'] ?? '')) : null,
        ];
    }

    /**
     * Đổi thứ tự bộ ảnh mộ phần (body `{ids: [...]}` phải khớp đúng tập ảnh của thành viên) (GP-17 K3).
     *
     * @param array<int, mixed> $orderedIdsRaw
     * @return array{photos: array<int, array<string, mixed>>, grave_photo_url: ?string, grave_photo_count: int}|WP_Error
     */
    public static function reorderGravePhotos(string $personId, array $orderedIdsRaw, int $userId)
    {
        if (!Validator::isUuid($personId)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($personId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $orderedIds = [];
        foreach ($orderedIdsRaw as $rawId) {
            if (!is_string($rawId) || !Validator::isUuid(trim($rawId))) {
                return Validator::unprocessable('ids', __('Danh sách thứ tự ảnh mộ phần không hợp lệ.', 'laca'));
            }
            $orderedIds[] = trim($rawId);
        }

        $currentRows = GravePhotoRepository::findByPersonId($personId);
        $currentIds  = array_map(static fn(array $r): string => (string) $r['id'], $currentRows);
        $sortedCur   = $currentIds;
        $sortedNew   = array_values(array_unique($orderedIds));
        sort($sortedCur);
        sort($sortedNew);

        if (count($orderedIds) !== count($currentIds) || $sortedNew !== $sortedCur) {
            return Validator::unprocessable(
                'ids',
                __('Danh sách thứ tự ảnh mộ phần không khớp với ảnh hiện có.', 'laca')
            );
        }

        $txResult = Transaction::run(static function () use ($personId, $orderedIds, $existing) {
            GravePhotoRepository::updateSortOrders($personId, $orderedIds);
            $coverPath = GravePhotoRepository::syncPersonCoverPath($personId);
            $freshRows = GravePhotoRepository::findByPersonId($personId);
            AuditLog::record(
                'person',
                $personId,
                'update',
                ['grave_photo_path' => $existing['grave_photo_path'] ?? null],
                ['grave_photo_path' => $coverPath, 'grave_photo_order' => $orderedIds],
                'app'
            );
            DataVersion::bump();

            return [
                'rows'       => $freshRows,
                'cover_path' => $coverPath,
            ];
        });

        if ($txResult instanceof WP_Error) {
            return $txResult;
        }

        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW, $userId) ? $userId : 0;
        $photos        = array_map(
            static fn(array $r): array => GravePhotoRepository::formatForApi($r, $signingUserId),
            $txResult['rows']
        );

        $freshPerson = PersonRepository::findById($personId);
        return [
            'photos'            => $photos,
            'grave_photo_url'   => MediaStorage::signUrl($txResult['cover_path'], $signingUserId),
            'grave_photo_count' => count($photos),
            'updated_at'        => $freshPerson !== null ? Validator::formatUtcIso((string) ($freshPerson['updated_at'] ?? '')) : null,
        ];
    }

    /**
     * Endpoint cũ POST /persons/{id}/grave-photo: thêm 1 ảnh vào cuối danh sách ảnh mộ phần (tương thích ngược GP-17 K3).
     *
     * @param array<string, mixed> $file
     * @return array<string, mixed>|WP_Error
     */
    public static function uploadGravePhoto(string $id, array $file, bool $includePrivate)
    {
        $uid   = get_current_user_id();
        $added = self::addGravePhotos($id, [$file], $uid);
        if ($added instanceof WP_Error) {
            return $added;
        }
        $row = PersonRepository::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }
        $private   = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl = MediaStorage::signUrl(isset($row['avatar_path']) ? (string) $row['avatar_path'] : null, $uid);
        return PersonRepository::formatForApi(
            $row,
            $private,
            $avatarUrl,
            $added['grave_photo_url'],
            $added['grave_photo_count']
        );
    }

    /**
     * Endpoint cũ DELETE /persons/{id}/grave-photo: xoá ảnh đầu tiên trong danh sách ảnh mộ (tương thích ngược GP-17 K3).
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function deleteGravePhoto(string $id, bool $includePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $uid    = get_current_user_id();
        $photos = GravePhotoRepository::findByPersonId($id);
        if ($photos !== []) {
            $del = self::deleteGravePhotoItem($id, (string) $photos[0]['id'], $uid);
            if ($del instanceof WP_Error) {
                return $del;
            }
            $row       = PersonRepository::findById($id) ?? $existing;
            $private   = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
            $avatarUrl = MediaStorage::signUrl(isset($row['avatar_path']) ? (string) $row['avatar_path'] : null, $uid);
            return PersonRepository::formatForApi(
                $row,
                $private,
                $avatarUrl,
                $del['grave_photo_url'],
                $del['grave_photo_count']
            );
        }

        $oldPath = isset($existing['grave_photo_path']) && is_string($existing['grave_photo_path'])
            ? $existing['grave_photo_path']
            : null;

        $row = Transaction::run(static function () use ($id, $existing) {
            $updated = PersonRepository::update($id, ['grave_photo_path' => null]);
            if ($updated instanceof WP_Error) {
                return $updated;
            }
            AuditLog::record('person', $id, 'update', $existing, $updated, 'app');
            DataVersion::bump();
            return $updated;
        });

        if ($row instanceof WP_Error) {
            return $row;
        }
        if ($oldPath !== null && !MediaStorage::isPathReferenced($oldPath)) {
            MediaStorage::deleteFile($oldPath);
        }

        $private   = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl = MediaStorage::signUrl(isset($row['avatar_path']) ? (string) $row['avatar_path'] : null, $uid);
        return PersonRepository::formatForApi($row, $private, $avatarUrl, null, 0);
    }

    /**
     * Tạo 1 mối quan hệ (kiểm tra tồn tại cả 2 người, khác nhau, chưa trùng 2 chiều với marriage).
     * Khi `type` là quan hệ con và người con chưa có cha/mẹ nào khác, hỗ trợ `child_kind`,
     * `other_parent_id`, `other_parent_unknown` để tạo đủ 1–2 quan hệ trong 1 transaction theo luật H3.
     * Các luồng hệ thống (hoàn tác, khôi phục...) truyền `$enforceCoParentRule = false` hoặc
     * `skip_co_parent_rule: true` để không bị chặn 422 và không tự sinh thêm quan hệ phụ.
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function createRelationship(array $input, bool $enforceCoParentRule = true)
    {
        $validated = Validator::validateRelationshipPayload($input);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        if (!PersonRepository::existsAll([$validated['person_a'], $validated['person_b']])) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên liên quan.', 'laca'), ['status' => 404]);
        }

        if (RelationshipRepository::existsDuplicate($validated['type'], $validated['person_a'], $validated['person_b'])) {
            return new WP_Error('giapha_duplicate', __('Mối quan hệ này đã tồn tại.', 'laca'), ['status' => 409]);
        }

        $isChildRel = ($validated['type'] === 'biological_child' || $validated['type'] === 'adopted_child');
        if (
            !$isChildRel &&
            isset($input['child_kind']) &&
            is_string($input['child_kind']) &&
            trim($input['child_kind']) !== ''
        ) {
            return Validator::unprocessable(
                'child_kind',
                __('Loại con chỉ được dùng cho quan hệ cha mẹ – con.', 'laca')
            );
        }
        if ($isChildRel && self::wouldCreateAncestorCycle($validated['person_a'], $validated['person_b'])) {
            return new WP_Error('giapha_cycle', __('Không thể tạo mối quan hệ vì sẽ gây vòng lặp tổ tiên.', 'laca'), ['status' => 409]);
        }

        $skipCoParentRule = !$enforceCoParentRule || Validator::validateBool($input['skip_co_parent_rule'] ?? false);

        $extraRelSpec    = null;
        $coParentSkipped = false;
        if ($isChildRel && !$skipCoParentRule) {
            // Đếm cha/mẹ hiện có của người con (ngoài person_a)
            $childRels       = RelationshipRepository::findByPersonId($validated['person_b']);
            $existingParents = [];
            foreach ($childRels as $r) {
                $rt = (string) ($r['type'] ?? '');
                if (($rt === 'biological_child' || $rt === 'adopted_child') && (string) $r['person_b'] === $validated['person_b']) {
                    $pId = (string) $r['person_a'];
                    if ($pId !== $validated['person_a']) {
                        $existingParents[$pId] = true;
                    }
                }
            }

            $hasExplicitOther = isset($input['other_parent_id']) && is_string($input['other_parent_id']) && trim($input['other_parent_id']) !== '';
            $otherParentId    = $hasExplicitOther ? trim((string) $input['other_parent_id']) : null;
            $otherUnknown     = Validator::validateBool($input['other_parent_unknown'] ?? false);

            if (empty($existingParents) || $hasExplicitOther) {
                $childKind = isset($input['child_kind']) && is_string($input['child_kind']) && trim($input['child_kind']) !== ''
                    ? trim($input['child_kind'])
                    : ($validated['type'] === 'adopted_child'
                        ? 'nuoi'
                        : ($validated['note'] === Validator::OUT_OF_WEDLOCK_NOTE ? 'roi' : 'ruot'));

                $anchorRow = PersonRepository::findById($validated['person_a']);
                if ($anchorRow !== null) {
                    $coCheck = self::resolveChildCoParent(
                        $anchorRow,
                        $childKind,
                        $otherParentId,
                        $otherUnknown,
                        'other_parent_id'
                    );
                    if ($coCheck instanceof WP_Error) {
                        return $coCheck;
                    }
                    $validated['type'] = $coCheck['rel_type'];
                    if ($coCheck['rel_note'] !== null) {
                        $validated['note'] = $coCheck['rel_note'];
                    }
                    if ($coCheck['other_parent_id'] !== null && $coCheck['other_parent_id'] !== $validated['person_b']) {
                        $uid = get_current_user_id();
                        if (
                            !$hasExplicitOther &&
                            $uid > 0 &&
                            !Capabilities::can(Capabilities::CAP_EDIT, $uid) &&
                            !Capabilities::canEditPerson($uid, $coCheck['other_parent_id'])
                        ) {
                            $coParentSkipped = true;
                        } else {
                            if (self::wouldCreateAncestorCycle($coCheck['other_parent_id'], $validated['person_b'])) {
                                return new WP_Error('giapha_cycle', __('Không thể tạo mối quan hệ vì sẽ gây vòng lặp tổ tiên.', 'laca'), ['status' => 409]);
                            }
                            if (!RelationshipRepository::existsDuplicate($validated['type'], $coCheck['other_parent_id'], $validated['person_b'])) {
                                $extraRelSpec = [
                                    'type'     => $validated['type'],
                                    'person_a' => $coCheck['other_parent_id'],
                                    'person_b' => $validated['person_b'],
                                    'note'     => $validated['note'],
                                ];
                            }
                        }
                    }
                }
            }
        }

        $res = Transaction::run(static function () use ($validated, $extraRelSpec, $coParentSkipped) {
            $row = RelationshipRepository::insert($validated);
            if ($row instanceof WP_Error) {
                return $row;
            }
            AuditLog::record('relationship', (string) $row['id'], 'create', null, $row, 'app');

            $created = [RelationshipRepository::formatForApi($row)];
            if ($extraRelSpec !== null) {
                $extraRow = RelationshipRepository::insert($extraRelSpec);
                if ($extraRow instanceof WP_Error) {
                    return $extraRow;
                }
                AuditLog::record('relationship', (string) $extraRow['id'], 'create', null, $extraRow, 'app');
                $created[] = RelationshipRepository::formatForApi($extraRow);
            }

            DataVersion::bump();

            $primary = $created[0];
            if (count($created) > 1) {
                $primary['created_relationships'] = $created;
            }
            if ($coParentSkipped) {
                $primary['co_parent_skipped'] = true;
            }
            return $primary;
        });

        if (!($res instanceof WP_Error) && $isChildRel) {
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $res;
    }

    /**
     * Tạo hàng loạt thành viên mới + quan hệ trong 1 transaction (BulkAddChildren / QuickAddSpouse).
     *
     * @param array<string, mixed> $input
     * @return array{persons: array<int, array<string, mixed>>, relationships: array<int, array<string, mixed>>}|WP_Error
     */
    public static function createBatch(array $input, bool $canManagePrivate)
    {
        $personsInput       = isset($input['persons']) && is_array($input['persons']) ? $input['persons'] : [];
        $relationshipsInput = isset($input['relationships']) && is_array($input['relationships']) ? $input['relationships'] : [];

        if (empty($personsInput) && empty($relationshipsInput)) {
            return Validator::invalid('persons', __('Danh sách tạo hàng loạt không được rỗng.', 'laca'));
        }

        if (count($personsInput) > self::MAX_BATCH_PERSONS) {
            return new WP_Error(
                'giapha_too_large',
                __('Số lượng thành viên trong một lượt vượt quá giới hạn cho phép.', 'laca'),
                ['status' => 413]
            );
        }

        if (count($relationshipsInput) > self::MAX_BATCH_RELATIONSHIPS) {
            return new WP_Error(
                'giapha_too_large',
                __('Số lượng quan hệ trong một lượt vượt quá giới hạn cho phép.', 'laca'),
                ['status' => 413]
            );
        }

        $currentUid       = get_current_user_id();
        $hasGlobalEdit    = ($currentUid <= 0) || Capabilities::can(Capabilities::CAP_EDIT, $currentUid);
        $validatedPersons = [];
        $tempIds          = [];

        foreach ($personsInput as $idx => $personItem) {
            if (!is_array($personItem)) {
                return Validator::invalid("persons.{$idx}", __('Dữ liệu thành viên không hợp lệ.', 'laca'));
            }

            $tempId = null;
            if (isset($personItem['temp_id']) && is_string($personItem['temp_id']) && trim($personItem['temp_id']) !== '') {
                $tempId = trim($personItem['temp_id']);
                if (isset($tempIds[$tempId])) {
                    return Validator::invalid("persons.{$idx}.temp_id", __('Mã tạm bị trùng lặp.', 'laca'));
                }
                // T1: Từ chối temp_id là UUID trùng người đã tồn tại trong DB
                if (Validator::isUuid($tempId) && PersonRepository::findById($tempId) !== null) {
                    return Validator::unprocessable(
                        "persons.{$idx}.temp_id",
                        __('Mã tạm không được trùng với mã thành viên đã tồn tại.', 'laca')
                    );
                }
                $tempIds[$tempId] = true;
            } elseif (!$hasGlobalEdit) {
                // GP-14c: Với trưởng chi, mỗi người mới bắt buộc có temp_id để kiểm chứng gắn vào chi
                return Validator::unprocessable(
                    "persons.{$idx}.temp_id",
                    __('Mỗi thành viên mới phải có mã tạm để liên kết vào chi bạn quản lý.', 'laca')
                );
            }

            $validated = Validator::validatePersonPayload($personItem, false, $canManagePrivate);
            if ($validated instanceof WP_Error) {
                return $validated;
            }

            $validatedPersons[] = [
                'temp_id'   => $tempId,
                'validated' => $validated,
            ];
        }

        // Validate hình thức mọi quan hệ trước khi ghi; gom danh sách UUID đã tồn tại cần kiểm tra.
        $existingIdsToCheck = [];
        $preparedRels       = [];

        foreach ($relationshipsInput as $idx => $relItem) {
            if (!is_array($relItem)) {
                return Validator::invalid("relationships.{$idx}", __('Dữ liệu quan hệ không hợp lệ.', 'laca'));
            }

            $type = Validator::validateEnum($relItem['type'] ?? null, Validator::RELATIONSHIP_TYPES, "relationships.{$idx}.type");
            if ($type instanceof WP_Error) {
                return $type;
            }

            $personA = isset($relItem['person_a']) && is_string($relItem['person_a']) ? trim($relItem['person_a']) : '';
            $personB = isset($relItem['person_b']) && is_string($relItem['person_b']) ? trim($relItem['person_b']) : '';

            if ($personA === '' || (!isset($tempIds[$personA]) && !Validator::isUuid($personA))) {
                return Validator::invalid("relationships.{$idx}.person_a", __('Mã thành viên thứ nhất không hợp lệ.', 'laca'));
            }
            if ($personB === '' || (!isset($tempIds[$personB]) && !Validator::isUuid($personB))) {
                return Validator::invalid("relationships.{$idx}.person_b", __('Mã thành viên thứ hai không hợp lệ.', 'laca'));
            }
            if ($personA === $personB) {
                return Validator::invalid("relationships.{$idx}.person_b", __('Không thể tạo quan hệ với chính mình.', 'laca'));
            }

            $note = Validator::sanitizeMultiLine($relItem['note'] ?? null, "relationships.{$idx}.note", Validator::MAX_NOTE, false);
            if ($note instanceof WP_Error) {
                return $note;
            }
            if ($note === Validator::OUT_OF_WEDLOCK_NOTE && $type === 'marriage') {
                return Validator::invalid("relationships.{$idx}.note", __('Ghi chú ngoài giá thú chỉ được dùng cho quan hệ cha mẹ – con.', 'laca'));
            }

            $status    = 'active';
            $endedYear = null;
            if ($type === 'marriage') {
                $vStatus = Validator::validateMarriageStatus($relItem['status'] ?? null, "relationships.{$idx}.status");
                if ($vStatus instanceof WP_Error) {
                    return $vStatus;
                }
                $status = $vStatus;
                $vEnded = Validator::validateEndedYear($relItem['ended_year'] ?? null, "relationships.{$idx}.ended_year");
                if ($vEnded instanceof WP_Error) {
                    return $vEnded;
                }
                $endedYear = $status === 'active' ? null : $vEnded;
            }

            $childKind = null;
            if (isset($relItem['child_kind']) && is_string($relItem['child_kind']) && trim($relItem['child_kind']) !== '') {
                if ($type !== 'biological_child' && $type !== 'adopted_child') {
                    return Validator::unprocessable(
                        "relationships.{$idx}.child_kind",
                        __('Loại con chỉ được dùng cho quan hệ cha mẹ – con.', 'laca')
                    );
                }
                $vCk = Validator::validateEnum(trim($relItem['child_kind']), Validator::CHILD_KINDS, "relationships.{$idx}.child_kind");
                if ($vCk instanceof WP_Error) {
                    return $vCk;
                }
                $childKind = $vCk;
                if ($childKind === 'nuoi') {
                    $type = 'adopted_child';
                } elseif ($childKind === 'roi') {
                    $type = 'biological_child';
                    $note = Validator::OUT_OF_WEDLOCK_NOTE;
                }
            }
            $otherParentUnknown = Validator::validateBool($relItem['other_parent_unknown'] ?? false);
            $otherParentIdRaw   = isset($relItem['other_parent_id']) && is_string($relItem['other_parent_id'])
                ? trim($relItem['other_parent_id'])
                : '';

            if (!isset($tempIds[$personA])) {
                $existingIdsToCheck[] = $personA;
            }
            if (!isset($tempIds[$personB])) {
                $existingIdsToCheck[] = $personB;
            }

            $preparedRels[] = [
                'type'                 => $type,
                'person_a'             => $personA,
                'person_b'             => $personB,
                'other_parent_id'      => $otherParentIdRaw,
                'note'                 => $note,
                'status'               => $status,
                'ended_year'           => $endedYear,
                'child_kind'           => $childKind,
                'other_parent_unknown' => $otherParentUnknown,
            ];
        }

        if (!empty($existingIdsToCheck) && !PersonRepository::existsAll($existingIdsToCheck)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên liên quan.', 'laca'), ['status' => 404]);
        }

        // T1 (phòng thủ chiều sâu tại service): với user không có CAP_EDIT, tự kiểm canEditPerson cho mọi ID không thuộc $tempIds
        if (!$hasGlobalEdit) {
            if ($preparedRels === []) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Trưởng chi phải gắn thành viên mới với người thuộc chi mình quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            $undirectedAdj = [];
            $anchorSeeds   = [];
            foreach ($preparedRels as $rel) {
                $aId = $rel['person_a'];
                $bId = $rel['person_b'];
                $oId = (string) ($rel['other_parent_id'] ?? '');
                if (!isset($tempIds[$aId])) {
                    if (!Capabilities::canEditPerson($currentUid, $aId)) {
                        return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                    }
                    $anchorSeeds[$aId] = true;
                }
                if (!isset($tempIds[$bId])) {
                    if (!Capabilities::canEditPerson($currentUid, $bId)) {
                        return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                    }
                    $anchorSeeds[$bId] = true;
                }
                if ($oId !== '' && !isset($tempIds[$oId]) && !Capabilities::canEditPerson($currentUid, $oId)) {
                    return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                }
                if (($rel['type'] === 'biological_child' || $rel['type'] === 'adopted_child') && !isset($tempIds[$bId]) && BranchService::isFounder($bId)) {
                    return new WP_Error('giapha_forbidden', __('Không thể gắn cha/mẹ cho người khởi chi.', 'laca'), ['status' => 403]);
                }
                $undirectedAdj[$aId][] = $bId;
                $undirectedAdj[$bId][] = $aId;
            }

            // GP-14c: Mọi người mới (temp_id) phải nối được tới ít nhất một người đã tồn tại trong chi (trực tiếp hoặc qua người mới khác)
            if ($tempIds !== []) {
                $visited = $anchorSeeds;
                $queue   = array_keys($anchorSeeds);
                while ($queue !== []) {
                    $cur = array_shift($queue);
                    foreach ($undirectedAdj[$cur] ?? [] as $nb) {
                        if (!isset($visited[$nb])) {
                            $visited[$nb] = true;
                            $queue[]      = $nb;
                        }
                    }
                }
                foreach (array_keys($tempIds) as $tid) {
                    if (!isset($visited[$tid])) {
                        return new WP_Error(
                            'giapha_forbidden',
                            __('Thành viên mới phải được nối với người thuộc chi bạn quản lý.', 'laca'),
                            ['status' => 403]
                        );
                    }
                }
            }
        }

        // S1: Kiểm tra vòng lặp tổ tiên cho quan hệ con giữa 2 thành viên đã tồn tại trong batch
        foreach ($preparedRels as $rel) {
            if (
                ($rel['type'] === 'biological_child' || $rel['type'] === 'adopted_child') &&
                !isset($tempIds[$rel['person_a']]) &&
                !isset($tempIds[$rel['person_b']])
            ) {
                if (self::wouldCreateAncestorCycle($rel['person_a'], $rel['person_b'])) {
                    return new WP_Error(
                        'giapha_cycle',
                        __('Không thể tạo mối quan hệ vì sẽ gây vòng lặp tổ tiên.', 'laca'),
                        ['status' => 409]
                    );
                }
            }
        }

        // Áp luật H3 cho các quan hệ con mới trong batch (person_a là người đã tồn tại)
        $childRelsByChild = [];
        foreach ($preparedRels as $idx => $rel) {
            if ($rel['type'] === 'biological_child' || $rel['type'] === 'adopted_child') {
                $childRelsByChild[$rel['person_b']][] = $idx;
            }
        }
        $extraBatchRels  = [];
        $coParentSkipped = false;
        foreach ($childRelsByChild as $childKey => $relIndices) {
            $existingChildParents = [];
            if (!isset($tempIds[$childKey])) {
                foreach (RelationshipRepository::findByPersonId($childKey) as $er) {
                    $rt = (string) ($er['type'] ?? '');
                    if (($rt === 'biological_child' || $rt === 'adopted_child') && (string) $er['person_b'] === $childKey) {
                        $existingChildParents[(string) $er['person_a']] = true;
                    }
                }
            }

            // Nếu trong batch có đúng 2 cha/mẹ cho con này và có gắn child_kind='roi', chặn chọn vợ/chồng chính thức
            if (count($relIndices) === 2) {
                $r0 = $preparedRels[$relIndices[0]];
                $r1 = $preparedRels[$relIndices[1]];
                $isRoi = ($r0['child_kind'] === 'roi' || $r1['child_kind'] === 'roi' || $r0['note'] === Validator::OUT_OF_WEDLOCK_NOTE || $r1['note'] === Validator::OUT_OF_WEDLOCK_NOTE);
                if ($isRoi && !isset($tempIds[$r0['person_a']]) && !isset($tempIds[$r1['person_a']])) {
                    $anchorSpouses = array_column(self::getSpousesForCoParentRule($r0['person_a']), 'id');
                    if (in_array($r1['person_a'], $anchorSpouses, true)) {
                        return Validator::unprocessable(
                            'relation.other_parent_id',
                            __('Con ngoài giá thú không thể chọn vợ hoặc chồng chính thức làm cha/mẹ còn lại.', 'laca')
                        );
                    }
                }
                continue;
            }

            // Nếu con chưa có cha/mẹ nào khác ngoài 1 quan hệ trong batch này và cha/mẹ đó là người đã tồn tại
            if (count($relIndices) === 1 && empty($existingChildParents)) {
                $r0 = $preparedRels[$relIndices[0]];
                if (isset($tempIds[$r0['person_a']])) {
                    continue;
                }
                $anchorRow = PersonRepository::findById($r0['person_a']);
                if ($anchorRow === null) {
                    continue;
                }
                $ck = $r0['child_kind'] ?? ($r0['type'] === 'adopted_child'
                    ? 'nuoi'
                    : ($r0['note'] === Validator::OUT_OF_WEDLOCK_NOTE ? 'roi' : 'ruot'));
                $coCheck = self::resolveChildCoParent(
                    $anchorRow,
                    $ck,
                    null,
                    (bool) $r0['other_parent_unknown'],
                    'relation.other_parent_id'
                );
                if ($coCheck instanceof WP_Error) {
                    return $coCheck;
                }
                if ($coCheck['other_parent_id'] !== null) {
                    if (!$hasGlobalEdit && !Capabilities::canEditPerson($currentUid, $coCheck['other_parent_id'])) {
                        $coParentSkipped = true;
                        continue;
                    }
                    if (!isset($tempIds[$r0['person_b']]) && self::wouldCreateAncestorCycle($coCheck['other_parent_id'], $r0['person_b'])) {
                        return new WP_Error(
                            'giapha_cycle',
                            __('Không thể tạo mối quan hệ vì sẽ gây vòng lặp tổ tiên.', 'laca'),
                            ['status' => 409]
                        );
                    }
                    $extraBatchRels[] = [
                        'type'       => $coCheck['rel_type'],
                        'person_a'   => $coCheck['other_parent_id'],
                        'person_b'   => $r0['person_b'],
                        'note'       => $coCheck['rel_note'],
                        'status'     => 'active',
                        'ended_year' => null,
                    ];
                }
            }
        }
        foreach ($extraBatchRels as $extra) {
            $preparedRels[] = $extra;
        }

        // T3: Kiểm tra chu trình tổ tiên trên đồ thị gộp (mọi cạnh cha→con đã có + toàn bộ cạnh trong batch gồm cả temp_id)
        $batchChildEdges = [];
        foreach ($preparedRels as $rel) {
            if ($rel['type'] === 'biological_child' || $rel['type'] === 'adopted_child') {
                $batchChildEdges[] = [
                    'parent' => $rel['person_a'],
                    'child'  => $rel['person_b'],
                ];
            }
        }
        if (self::hasAncestorCycleWithNewEdges($batchChildEdges)) {
            return new WP_Error(
                'giapha_cycle',
                __('Không thể tạo mối quan hệ vì sẽ gây vòng lặp tổ tiên.', 'laca'),
                ['status' => 409]
            );
        }

        return Transaction::run(static function () use ($validatedPersons, $preparedRels, $canManagePrivate, $coParentSkipped) {
            $tempToReal     = [];
            $createdPersons = [];

            foreach ($validatedPersons as $entry) {
                $row = PersonRepository::insert($entry['validated']['person']);
                if ($row instanceof WP_Error) {
                    return $row;
                }

                $pid     = (string) $row['id'];
                $private = null;

                if ($canManagePrivate) {
                    if (isset($entry['validated']['private'])) {
                        $saved = PrivateDetailsRepository::upsert($pid, $entry['validated']['private']);
                        if (!$saved) {
                            return new WP_Error('giapha_server', __('Không thể lưu thông tin riêng tư.', 'laca'), ['status' => 500]);
                        }
                    }
                    $private = PrivateDetailsRepository::findByPersonId($pid);
                }

                if ($entry['temp_id'] !== null) {
                    $tempToReal[$entry['temp_id']] = $pid;
                }

                $createdPersons[] = PersonRepository::formatForApi($row, $private, null);
            }

            $createdRels = [];
            foreach ($preparedRels as $rel) {
                $realA = $tempToReal[$rel['person_a']] ?? $rel['person_a'];
                $realB = $tempToReal[$rel['person_b']] ?? $rel['person_b'];

                if (RelationshipRepository::existsDuplicate($rel['type'], $realA, $realB)) {
                    return new WP_Error('giapha_duplicate', __('Mối quan hệ này đã tồn tại.', 'laca'), ['status' => 409]);
                }

                $row = RelationshipRepository::insert([
                    'type'       => $rel['type'],
                    'person_a'   => $realA,
                    'person_b'   => $realB,
                    'note'       => $rel['note'],
                    'status'     => $rel['status'] ?? 'active',
                    'ended_year' => $rel['ended_year'] ?? null,
                ]);
                if ($row instanceof WP_Error) {
                    return $row;
                }

                $createdRels[] = RelationshipRepository::formatForApi($row);
            }

            DataVersion::bump();

            $result = [
                'persons'       => $createdPersons,
                'relationships' => $createdRels,
            ];
            if ($coParentSkipped) {
                $result['co_parent_skipped'] = true;
            }
            return $result;
        });
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function updateRelationship(string $id, array $input)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã mối quan hệ không hợp lệ.', 'laca'));
        }

        $existing = RelationshipRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
        }

        $updateData = [];

        if (array_key_exists('note', $input)) {
            $note = Validator::sanitizeMultiLine($input['note'], 'note', Validator::MAX_NOTE, false);
            if ($note instanceof WP_Error) {
                return $note;
            }
            if ($note === Validator::OUT_OF_WEDLOCK_NOTE && (string) ($existing['type'] ?? '') === 'marriage') {
                return Validator::invalid('note', __('Ghi chú ngoài giá thú chỉ được dùng cho quan hệ cha mẹ – con.', 'laca'));
            }
            $updateData['note'] = $note;
        }

        if (array_key_exists('created_at', $input)) {
            if (!is_string($input['created_at'])) {
                return Validator::invalid('created_at', __('Mốc thời gian không hợp lệ.', 'laca'));
            }
            $mysqlDt = Validator::parseIsoToMysqlUtc($input['created_at']);
            if ($mysqlDt === null) {
                return Validator::invalid('created_at', __('Mốc thời gian không hợp lệ.', 'laca'));
            }
            $updateData['created_at'] = $mysqlDt;
        }

        if ((string) ($existing['type'] ?? '') === 'marriage') {
            $effectiveStatus = isset($existing['status']) && is_string($existing['status']) && $existing['status'] !== ''
                ? $existing['status']
                : 'active';

            if (array_key_exists('status', $input)) {
                $vStatus = Validator::validateMarriageStatus($input['status'], 'status');
                if ($vStatus instanceof WP_Error) {
                    return $vStatus;
                }
                $updateData['status'] = $vStatus;
                $effectiveStatus      = $vStatus;
                if ($vStatus === 'active') {
                    $updateData['ended_year'] = null;
                }
            }

            if (array_key_exists('ended_year', $input)) {
                $vEnded = Validator::validateEndedYear($input['ended_year'], 'ended_year');
                if ($vEnded instanceof WP_Error) {
                    return $vEnded;
                }
                $updateData['ended_year'] = $effectiveStatus === 'active' ? null : $vEnded;
            }
        }

        if (empty($updateData)) {
            return RelationshipRepository::formatForApi($existing);
        }

        return Transaction::run(static function () use ($id, $existing, $updateData) {
            $row = RelationshipRepository::update($id, $updateData);
            if ($row instanceof WP_Error) {
                return $row;
            }

            AuditLog::record('relationship', $id, 'update', $existing, $row, 'app');
            DataVersion::bump();

            return RelationshipRepository::formatForApi($row);
        });
    }

    /**
     * Thay thế 1 mối quan hệ cũ bằng mối quan hệ mới trong 1 transaction nguyên tử (GP-12 E.2).
     * Chặn trùng lặp và vòng lặp tổ tiên; bất kỳ lỗi nào sẽ rollback giữ nguyên quan hệ cũ.
     *
     * @param array<string, mixed> $input { old_id, type, person_a, person_b, note? }
     * @return array{deleted_id: string, old_relationship: array<string, mixed>, relationship: array<string, mixed>}|WP_Error
     */
    public static function replaceRelationship(array $input)
    {
        $oldId = isset($input['old_id']) && is_string($input['old_id']) ? trim($input['old_id']) : '';
        if (!Validator::isUuid($oldId)) {
            return Validator::invalid('old_id', __('Mã mối quan hệ cũ không hợp lệ.', 'laca'));
        }

        $existing = RelationshipRepository::findById($oldId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ cần thay thế.', 'laca'), ['status' => 404]);
        }

        $validated = Validator::validateRelationshipPayload($input);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        if (!PersonRepository::existsAll([$validated['person_a'], $validated['person_b']])) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên liên quan.', 'laca'), ['status' => 404]);
        }

        if (
            ($validated['type'] === 'biological_child' || $validated['type'] === 'adopted_child') &&
            self::wouldCreateAncestorCycle($validated['person_a'], $validated['person_b'], $oldId)
        ) {
            return new WP_Error('giapha_cycle', __('Không thể đổi mối quan hệ vì sẽ tạo vòng lặp tổ tiên.', 'laca'), ['status' => 409]);
        }

        $txResult = Transaction::run(static function () use ($oldId, $existing, $validated) {
            $deleted = RelationshipRepository::delete($oldId);
            if (!$deleted) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ cần thay thế.', 'laca'), ['status' => 404]);
            }

            if (RelationshipRepository::existsDuplicate($validated['type'], $validated['person_a'], $validated['person_b'])) {
                return new WP_Error('giapha_duplicate', __('Mối quan hệ mới đã tồn tại.', 'laca'), ['status' => 409]);
            }

            $inserted = RelationshipRepository::insert($validated);
            if ($inserted instanceof WP_Error) {
                return $inserted;
            }

            AuditLog::record('relationship', $oldId, 'delete', $existing, null, 'app');
            AuditLog::record('relationship', (string) $inserted['id'], 'create', null, $inserted, 'app');
            DataVersion::bump();

            return [
                'deleted_id'       => $oldId,
                'old_relationship' => RelationshipRepository::formatForApi($existing),
                'relationship'     => RelationshipRepository::formatForApi($inserted),
            ];
        });

        if (!($txResult instanceof WP_Error)) {
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $txResult;
    }

    /**
     * Nối hàng loạt quan hệ cha/mẹ – con có kiểm soát (chỉ cap giapha_manage, GP-12 F.3).
     * Chạy trong 1 transaction: bỏ qua cặp đã có quan hệ, chặn vòng lặp tổ tiên, ghi audit từng dòng.
     *
     * @param array<string, mixed> $input { items: Array<{ parent_id, child_id, type? }> }
     * @return array{created_count: int, skipped_count: int, created_ids: string[], relationships: array<int, array<string, mixed>>}|WP_Error
     */
    public static function bulkLinkParent(array $input)
    {
        $rawItems = isset($input['items']) && is_array($input['items']) ? $input['items'] : null;
        if ($rawItems === null || $rawItems === []) {
            return Validator::invalid('items', __('Danh sách cần nối không được rỗng.', 'laca'));
        }
        if (count($rawItems) > 200) {
            return new WP_Error('giapha_too_large', __('Số lượng dòng vượt quá giới hạn 200 mỗi lượt.', 'laca'), ['status' => 413]);
        }

        $prepared   = [];
        $idsToCheck = [];
        foreach ($rawItems as $idx => $item) {
            if (!is_array($item)) {
                return Validator::invalid("items.{$idx}", __('Mục nối quan hệ không hợp lệ.', 'laca'));
            }
            $parentId = isset($item['parent_id']) && is_string($item['parent_id']) ? trim($item['parent_id']) : '';
            $childId  = isset($item['child_id']) && is_string($item['child_id']) ? trim($item['child_id']) : '';
            if (!Validator::isUuid($parentId)) {
                return Validator::invalid("items.{$idx}.parent_id", __('Mã cha/mẹ không hợp lệ.', 'laca'));
            }
            if (!Validator::isUuid($childId)) {
                return Validator::invalid("items.{$idx}.child_id", __('Mã người con không hợp lệ.', 'laca'));
            }
            if ($parentId === $childId) {
                return Validator::invalid("items.{$idx}.child_id", __('Không thể tự nối quan hệ với chính mình.', 'laca'));
            }
            $type = isset($item['type']) && $item['type'] === 'adopted_child'
                ? 'adopted_child'
                : 'biological_child';

            $idsToCheck[] = $parentId;
            $idsToCheck[] = $childId;
            $prepared[]   = [
                'parent_id' => $parentId,
                'child_id'  => $childId,
                'type'      => $type,
            ];
        }

        $txResult = Transaction::run(static function () use ($prepared, $idsToCheck) {
            if (!PersonRepository::existsAll($idsToCheck)) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy một hoặc nhiều thành viên trong danh sách.', 'laca'), ['status' => 404]);
            }

            $created     = [];
            $createdIds  = [];
            $skipped     = 0;
            $seenInBatch = [];

            foreach ($prepared as $item) {
                $pairKey = $item['parent_id'] . ':' . $item['child_id'];
                if (isset($seenInBatch[$pairKey])) {
                    $skipped++;
                    continue;
                }
                $seenInBatch[$pairKey] = true;

                // Bỏ qua nếu đã tồn tại quan hệ cha/mẹ - con giữa cặp này (kể cả con ruột hoặc con nuôi).
                if (
                    RelationshipRepository::existsDuplicate('biological_child', $item['parent_id'], $item['child_id']) ||
                    RelationshipRepository::existsDuplicate('adopted_child', $item['parent_id'], $item['child_id'])
                ) {
                    $skipped++;
                    continue;
                }

                if (self::wouldCreateAncestorCycle($item['parent_id'], $item['child_id'])) {
                    return new WP_Error('giapha_cycle', __('Không thể nối vì sẽ tạo vòng lặp tổ tiên.', 'laca'), ['status' => 409]);
                }

                $row = RelationshipRepository::insert([
                    'type'     => $item['type'],
                    'person_a' => $item['parent_id'],
                    'person_b' => $item['child_id'],
                    'note'     => null,
                ]);
                if ($row instanceof WP_Error) {
                    return $row;
                }

                $relId        = (string) $row['id'];
                $createdIds[] = $relId;
                $created[]    = RelationshipRepository::formatForApi($row);
                AuditLog::record('relationship', $relId, 'create', null, $row, 'app');
            }

            if ($createdIds !== []) {
                DataVersion::bump();
            }

            return [
                'created_count' => count($createdIds),
                'skipped_count' => $skipped,
                'created_ids'   => $createdIds,
                'relationships' => $created,
            ];
        });

        if (!($txResult instanceof WP_Error) && ($txResult['created_count'] ?? 0) > 0) {
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $txResult;
    }

    /**
     * @return array{deleted: bool, id: string}|WP_Error
     */
    public static function deleteRelationship(string $id)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã mối quan hệ không hợp lệ.', 'laca'));
        }

        $existing = RelationshipRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
        }

        $result = Transaction::run(static function () use ($id, $existing) {
            $deleted = RelationshipRepository::delete($id);
            if (!$deleted) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
            }

            AuditLog::record('relationship', $id, 'delete', $existing, null, 'app');
            DataVersion::bump();

            return [
                'deleted' => true,
                'id'      => $id,
            ];
        });

        if (!($result instanceof WP_Error)) {
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $result;
    }
}
