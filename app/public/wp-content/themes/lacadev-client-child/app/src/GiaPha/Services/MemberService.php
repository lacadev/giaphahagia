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
        $gravePhotoUrl = MediaStorage::signUrl(
            isset($row['grave_photo_path']) && is_string($row['grave_photo_path']) ? $row['grave_photo_path'] : null,
            $signingUserId
        );
        $formatted = PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl);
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
     * Xoá thành viên cùng toàn bộ quan hệ, dữ liệu riêng tư và tag gallery trong 1 transaction.
     * Nếu $requireUnlinked = true và thành viên còn quan hệ thì trả 409 giapha_conflict.
     *
     * @return array{deleted: bool, id: string}|WP_Error
     */
    public static function deletePerson(string $id, bool $requireUnlinked = false)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }

        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $oldAvatarPath = isset($existing['avatar_path']) && is_string($existing['avatar_path'])
            ? $existing['avatar_path']
            : null;
        $oldGravePhotoPath = isset($existing['grave_photo_path']) && is_string($existing['grave_photo_path'])
            ? $existing['grave_photo_path']
            : null;

        $result = Transaction::run(static function () use ($id, $existing, $requireUnlinked) {
            $existingRels = RelationshipRepository::findByPersonId($id);
            if ($requireUnlinked && count($existingRels) > 0) {
                return new WP_Error(
                    'giapha_conflict',
                    __('Không thể xoá thành viên đang có mối quan hệ.', 'laca'),
                    ['status' => 409]
                );
            }

            RelationshipRepository::deleteByPersonId($id);
            PrivateDetailsRepository::deleteByPersonId($id);
            PersonRepository::deleteGalleryTagsByPersonId($id);
            GalleryAlbumRepository::deleteAlbumPersonsByPersonId($id);
            PersonSourceRepository::deleteByPersonId($id);

            $deleted = PersonRepository::delete($id);
            if (!$deleted) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
            }

            $beforeWithRels                  = $existing;
            $beforeWithRels['relationships'] = $existingRels;
            AuditLog::record('person', $id, 'delete', $beforeWithRels, null, 'app');
            DataVersion::bump();

            return [
                'deleted' => true,
                'id'      => $id,
            ];
        });

        if (!($result instanceof WP_Error)) {
            if ($oldAvatarPath !== null) {
                MediaStorage::deleteFile($oldAvatarPath);
            }
            if ($oldGravePhotoPath !== null) {
                MediaStorage::deleteFile($oldGravePhotoPath);
            }
            GenerationService::syncAll();
            PublicShortcodes::flushCache();
        }

        return $result;
    }

    /**
     * Thêm nhanh 1 thành viên kèm quan hệ (con / vợ chồng / cha mẹ / anh chị em) trong 1 Transaction (GP-10 B).
     * Lỗi bất kỳ bước nào sẽ rollback toàn bộ, không để lại người mồ côi.
     *
     * @param array<string, mixed> $input { person: array, relation: { kind, anchor_id, other_parent_id?, spouse_order? } }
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
            if (!Validator::isUuid($otherParentId)) {
                return Validator::invalid('relation.other_parent_id', __('Mã cha/mẹ còn lại không hợp lệ.', 'laca'));
            }
            if ($otherParentId === $anchorId) {
                return Validator::invalid('relation.other_parent_id', __('Cha và mẹ không thể là cùng một người.', 'laca'));
            }
            if (PersonRepository::findById($otherParentId) === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy cha/mẹ liên kết.', 'laca'), ['status' => 404]);
            }
        }

        $spouseOrder = Validator::sanitizeSingleLine($relationInput['spouse_order'] ?? null, 'relation.spouse_order', 100, false);
        if ($spouseOrder instanceof WP_Error) {
            return $spouseOrder;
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

        if ($kind === 'child' && $otherParentId !== null) {
            // Đảm bảo other_parent_id khác anchor và hợp lệ (đã kiểm tồn tại ở trên).
            if ($otherParentId === $anchorId) {
                return Validator::invalid('relation.other_parent_id', __('Cha và mẹ không thể là cùng một người.', 'laca'));
            }
        }

        $txResult = Transaction::run(static function () use (
            $validated,
            $canManagePrivate,
            $kind,
            $anchorId,
            $otherParentId,
            $spouseOrder,
            $anchorParentIds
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
                    'type'     => 'biological_child',
                    'person_a' => $anchorId,
                    'person_b' => $personId,
                    'note'     => null,
                ];
                if ($otherParentId !== null) {
                    $relsToCreate[] = [
                        'type'     => 'biological_child',
                        'person_a' => $otherParentId,
                        'person_b' => $personId,
                        'note'     => null,
                    ];
                }
            } elseif ($kind === 'spouse') {
                $relsToCreate[] = [
                    'type'     => 'marriage',
                    'person_a' => $anchorId,
                    'person_b' => $personId,
                    'note'     => $spouseOrder,
                ];
            } elseif ($kind === 'parent') {
                $relsToCreate[] = [
                    'type'     => 'biological_child',
                    'person_a' => $personId,
                    'person_b' => $anchorId,
                    'note'     => null,
                ];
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

        return [
            'person'           => PrivacyFilter::maskPerson($formatted),
            'relationships'    => $txResult['relationships'],
            'relationship_ids' => $txResult['relationship_ids'],
        ];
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

        if ($oldPath !== null && $oldPath !== $newRelPath) {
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

        if ($oldPath !== null) {
            MediaStorage::deleteFile($oldPath);
        }

        $private = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        return PersonRepository::formatForApi($row, $private, null);
    }

    /**
     * Tải lên & nén ảnh mộ phần cho thành viên đã mất (GP-08 P9).
     *
     * @param array<string, mixed> $file
     * @return array<string, mixed>|WP_Error
     */
    public static function uploadGravePhoto(string $id, array $file, bool $includePrivate)
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã thành viên không hợp lệ.', 'laca'));
        }
        $existing = PersonRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $opt = MediaStorage::uploadOptimized($file, 'graves', [
            'max_edge'   => 1024,
            'thumb_edge' => 240,
            'make_thumb' => false,
        ]);
        if ($opt instanceof WP_Error) {
            return $opt;
        }
        $newRelPath = $opt['path'];
        $oldPath    = isset($existing['grave_photo_path']) && is_string($existing['grave_photo_path'])
            ? $existing['grave_photo_path']
            : null;

        $row = Transaction::run(static function () use ($id, $existing, $newRelPath) {
            $updated = PersonRepository::update($id, ['grave_photo_path' => $newRelPath]);
            if ($updated instanceof WP_Error) {
                return $updated;
            }
            AuditLog::record('person', $id, 'update', $existing, $updated, 'app');
            DataVersion::bump();
            return $updated;
        });

        if ($row instanceof WP_Error) {
            MediaStorage::deleteFile($newRelPath);
            return $row;
        }
        if ($oldPath !== null && $oldPath !== $newRelPath) {
            MediaStorage::deleteFile($oldPath);
        }

        $uid           = get_current_user_id();
        $private       = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl     = MediaStorage::signUrl(isset($row['avatar_path']) ? (string) $row['avatar_path'] : null, $uid);
        $gravePhotoUrl = MediaStorage::signUrl($newRelPath, $uid);
        return PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl);
    }

    /**
     * Xoá ảnh mộ phần của thành viên.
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
        if ($oldPath !== null) {
            MediaStorage::deleteFile($oldPath);
        }

        $uid       = get_current_user_id();
        $private   = $includePrivate ? PrivateDetailsRepository::findByPersonId($id) : null;
        $avatarUrl = MediaStorage::signUrl(isset($row['avatar_path']) ? (string) $row['avatar_path'] : null, $uid);
        return PersonRepository::formatForApi($row, $private, $avatarUrl, null);
    }

    /**
     * Tạo 1 mối quan hệ (kiểm tra tồn tại cả 2 người, khác nhau, chưa trùng 2 chiều với marriage).
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function createRelationship(array $input)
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

        return Transaction::run(static function () use ($validated) {
            $row = RelationshipRepository::insert($validated);
            if ($row instanceof WP_Error) {
                return $row;
            }

            AuditLog::record('relationship', (string) $row['id'], 'create', null, $row, 'app');
            DataVersion::bump();

            return RelationshipRepository::formatForApi($row);
        });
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
                $tempIds[$tempId] = true;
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

            if (!isset($tempIds[$personA])) {
                $existingIdsToCheck[] = $personA;
            }
            if (!isset($tempIds[$personB])) {
                $existingIdsToCheck[] = $personB;
            }

            $preparedRels[] = [
                'type'     => $type,
                'person_a' => $personA,
                'person_b' => $personB,
                'note'     => $note,
            ];
        }

        if (!empty($existingIdsToCheck) && !PersonRepository::existsAll($existingIdsToCheck)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên liên quan.', 'laca'), ['status' => 404]);
        }

        return Transaction::run(static function () use ($validatedPersons, $preparedRels, $canManagePrivate) {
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
                    'type'     => $rel['type'],
                    'person_a' => $realA,
                    'person_b' => $realB,
                    'note'     => $rel['note'],
                ]);
                if ($row instanceof WP_Error) {
                    return $row;
                }

                $createdRels[] = RelationshipRepository::formatForApi($row);
            }

            DataVersion::bump();

            return [
                'persons'       => $createdPersons,
                'relationships' => $createdRels,
            ];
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

        return Transaction::run(static function () use ($id, $existing) {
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
    }
}
