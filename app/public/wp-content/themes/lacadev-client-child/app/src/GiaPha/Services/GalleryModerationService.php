<?php
/**
 * Nghiệp vụ kiểm duyệt & tự động xoá album/ảnh chờ duyệt (GP-08 P4 + R21).
 *
 * - Duyệt album: có thể loại bỏ 1 hoặc nhiều ảnh (`drop_image_ids`, xoá file ngay) rồi duyệt phần còn lại
 *   (di chuyển file pending/ → gallery/, cập nhật album + ảnh sang approved).
 * - Từ chối album: xoá toàn bộ tệp ảnh trong album ngay lập tức + đánh dấu rejected.
 * - Cron hằng ngày: xoá cả album pending + ảnh pending quá `gallery_pending_ttl_days` (mặc định 14 ngày).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\SettingsRepository;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class GalleryModerationService
{
    /**
     * Duyệt 1 album chờ duyệt (tuỳ chọn bỏ từng ảnh trước khi duyệt phần còn lại).
     *
     * @param string[]             $dropImageIds
     * @param array<string, mixed> $edits title, category, event_date, description
     * @return array{approved: int, dropped: int, album_id: string, status: string}|WP_Error
     */
    public static function approveAlbum(string $albumId, array $dropImageIds = [], array $edits = [])
    {
        $album = GalleryAlbumRepository::findById($albumId);
        if ($album === null || (string) ($album['status'] ?? '') !== GalleryAlbumRepository::STATUS_PENDING) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album chờ duyệt.', 'laca'), ['status' => 404]);
        }

        $imagesMap = GalleryAlbumRepository::findImagesByAlbumIds([$albumId], GalleryRepository::STATUS_PENDING);
        $images    = $imagesMap[$albumId] ?? [];
        if ($images === []) {
            return new WP_Error('giapha_empty_album', __('Album không còn ảnh chờ duyệt nào.', 'laca'), ['status' => 400]);
        }

        $dropSet = array_flip(array_values(array_filter(
            $dropImageIds,
            static fn($v): bool => is_string($v) && Validator::isUuid($v)
        )));

        $toDrop = [];
        $toKeep = [];
        foreach ($images as $img) {
            if (isset($dropSet[(string) $img['id']])) {
                $toDrop[] = $img;
            } else {
                $toKeep[] = $img;
            }
        }

        // Nếu bỏ hết ảnh -> từ chối cả album
        if ($toKeep === []) {
            $rej = self::rejectAlbum($albumId);
            if ($rej instanceof WP_Error) {
                return $rej;
            }
            return [
                'approved' => 0,
                'dropped'  => count($toDrop),
                'album_id' => $albumId,
                'status'   => GalleryAlbumRepository::STATUS_REJECTED,
            ];
        }

        $reviewerId = get_current_user_id();
        $now        = gmdate('Y-m-d H:i:s');

        // 1. Xoá ngay các ảnh bị bỏ
        $dropped = 0;
        foreach ($toDrop as $dRow) {
            $dId   = (string) $dRow['id'];
            $oldP  = isset($dRow['storage_path']) ? (string) $dRow['storage_path'] : '';
            $oldT  = isset($dRow['thumb_path']) ? (string) $dRow['thumb_path'] : '';
            GalleryRepository::update($dId, ['status' => GalleryRepository::STATUS_REJECTED]);
            if ($oldP !== '') {
                MediaStorage::deleteFile($oldP);
            }
            if ($oldT !== '' && $oldT !== $oldP) {
                MediaStorage::deleteFile($oldT);
            }
            AuditLog::record('gallery', $dId, 'reject', $dRow, ['status' => GalleryRepository::STATUS_REJECTED], 'app', $reviewerId);
            $dropped++;
        }

        // 2. Di chuyển & duyệt các ảnh giữ lại
        $albumPatch = [
            'status'      => GalleryAlbumRepository::STATUS_APPROVED,
            'reviewed_by' => $reviewerId > 0 ? $reviewerId : null,
            'reviewed_at' => $now,
        ];
        if (isset($edits['title']) && is_string($edits['title']) && trim($edits['title']) !== '') {
            $t = Validator::sanitizeSingleLine($edits['title'], 'title', Validator::MAX_NAME, true);
            if (!($t instanceof WP_Error)) {
                $albumPatch['title'] = $t;
            }
        }
        if (array_key_exists('description', $edits)) {
            $d = Validator::sanitizeMultiLine($edits['description'], 'description', Validator::MAX_NOTE, false);
            if (!($d instanceof WP_Error)) {
                $albumPatch['description'] = $d;
            }
        }
        if (array_key_exists('category', $edits)) {
            $c = Validator::sanitizeSingleLine($edits['category'], 'category', 50, false);
            if (!($c instanceof WP_Error)) {
                $albumPatch['category'] = $c;
            }
        }
        if (array_key_exists('event_date', $edits) && is_string($edits['event_date'])) {
            $trimmed = trim($edits['event_date']);
            if ($trimmed === '') {
                $albumPatch['event_date'] = null;
            } elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed)) {
                $albumPatch['event_date'] = $trimmed;
            }
        }

        $keptIds = array_map(static fn(array $r): string => (string) $r['id'], $toKeep);
        if (empty($album['cover_id']) || !in_array((string) $album['cover_id'], $keptIds, true)) {
            $albumPatch['cover_id'] = $keptIds[0];
        }

        $approved = 0;
        foreach ($toKeep as $idx => $row) {
            $id       = (string) $row['id'];
            $oldPath  = (string) ($row['storage_path'] ?? '');
            $oldThumb = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';

            $newPath = $oldPath;
            if (strpos($oldPath, 'pending/') === 0) {
                $moved = MediaStorage::moveFile($oldPath, 'gallery');
                if ($moved instanceof WP_Error) {
                    continue;
                }
                $newPath = $moved;
            }

            $newThumb = $oldThumb;
            if ($oldThumb !== '' && $oldThumb === $oldPath) {
                $newThumb = $newPath;
            } elseif ($oldThumb !== '' && strpos($oldThumb, 'pending/') === 0) {
                $movedThumb = MediaStorage::moveFile($oldThumb, 'gallery');
                if (!($movedThumb instanceof WP_Error)) {
                    $newThumb = $movedThumb;
                }
            }

            $imgPatch = [
                'status'       => GalleryRepository::STATUS_APPROVED,
                'storage_path' => $newPath,
                'thumb_path'   => $newThumb !== '' ? $newThumb : null,
                'sort_order'   => $idx,
                'approved_by'  => $reviewerId > 0 ? $reviewerId : null,
                'approved_at'  => $now,
            ];
            if (array_key_exists('category', $albumPatch)) {
                $imgPatch['category'] = $albumPatch['category'];
            }
            if (array_key_exists('event_date', $albumPatch)) {
                $imgPatch['event_date'] = $albumPatch['event_date'];
                $imgPatch['taken_at']   = $albumPatch['event_date'];
            }

            $upd = GalleryRepository::update($id, $imgPatch);
            if (!($upd instanceof WP_Error)) {
                AuditLog::record('gallery', $id, 'approve', $row, $upd, 'submission', $reviewerId);
                $approved++;
            }
        }

        GalleryAlbumRepository::update($albumId, $albumPatch);
        if (isset($edits['person_ids']) && is_array($edits['person_ids'])) {
            $linked = GalleryAlbumRepository::replaceAlbumPersons($albumId, $edits['person_ids']);
            if ($linked instanceof WP_Error) {
                return $linked;
            }
            AuditLog::record('gallery_album', $albumId, 'update', null, ['person_ids' => $linked], 'submission', $reviewerId);
        }
        self::syncPhotoSubmissionStatuses();
        self::invalidateCaches();

        return [
            'approved' => $approved,
            'dropped'  => $dropped,
            'album_id' => $albumId,
            'status'   => GalleryAlbumRepository::STATUS_APPROVED,
        ];
    }

    /**
     * Từ chối toàn bộ 1 album chờ duyệt: xoá sạch tệp ảnh ngay lập tức + đánh dấu rejected.
     *
     * @return array{rejected: int, album_id: string}|WP_Error
     */
    public static function rejectAlbum(string $albumId)
    {
        $album = GalleryAlbumRepository::findById($albumId);
        if ($album === null || (string) ($album['status'] ?? '') !== GalleryAlbumRepository::STATUS_PENDING) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album chờ duyệt.', 'laca'), ['status' => 404]);
        }

        $reviewerId = get_current_user_id();
        $now        = gmdate('Y-m-d H:i:s');
        $imagesMap  = GalleryAlbumRepository::findImagesByAlbumIds([$albumId], GalleryRepository::STATUS_PENDING);
        $images     = $imagesMap[$albumId] ?? [];
        $rejected   = 0;

        foreach ($images as $row) {
            $id          = (string) $row['id'];
            $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
            $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';
            GalleryRepository::update($id, ['status' => GalleryRepository::STATUS_REJECTED]);
            if ($storagePath !== '') {
                MediaStorage::deleteFile($storagePath);
            }
            if ($thumbPath !== '' && $thumbPath !== $storagePath) {
                MediaStorage::deleteFile($thumbPath);
            }
            AuditLog::record('gallery', $id, 'reject', $row, ['status' => GalleryRepository::STATUS_REJECTED], 'app', $reviewerId);
            $rejected++;
        }

        GalleryAlbumRepository::update($albumId, [
            'status'      => GalleryAlbumRepository::STATUS_REJECTED,
            'reviewed_by' => $reviewerId > 0 ? $reviewerId : null,
            'reviewed_at' => $now,
        ]);

        self::syncPhotoSubmissionStatuses();
        self::invalidateCaches();

        return [
            'rejected' => $rejected,
            'album_id' => $albumId,
        ];
    }

    /**
     * Duyệt 1 hoặc nhiều ảnh chờ duyệt (tương thích ngược và tự đồng bộ trạng thái album cha).
     *
     * @param string[]             $ids
     * @param array<string, mixed> $edits
     * @return array{approved: int, failed: string[]}|WP_Error
     */
    public static function approveMany(array $ids, array $edits = [])
    {
        $validIds = array_values(array_unique(array_filter($ids, static fn($v): bool => is_string($v) && Validator::isUuid($v))));
        if ($validIds === []) {
            return Validator::invalid('ids', __('Vui lòng chọn ít nhất một ảnh để duyệt.', 'laca'));
        }

        $reviewerId = get_current_user_id();
        $now        = gmdate('Y-m-d H:i:s');
        $approved   = 0;
        $failed     = [];
        $touchedAlbums = [];

        foreach ($validIds as $id) {
            $row = GalleryRepository::findById($id);
            if ($row === null || (string) ($row['status'] ?? '') !== GalleryRepository::STATUS_PENDING) {
                $failed[] = $id;
                continue;
            }

            $oldPath  = (string) ($row['storage_path'] ?? '');
            $oldThumb = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';

            $newPath = $oldPath;
            if (strpos($oldPath, 'pending/') === 0) {
                $moved = MediaStorage::moveFile($oldPath, 'gallery');
                if ($moved instanceof WP_Error) {
                    $failed[] = $id;
                    continue;
                }
                $newPath = $moved;
            }

            $newThumb = $oldThumb;
            if ($oldThumb !== '' && $oldThumb === $oldPath) {
                $newThumb = $newPath;
            } elseif ($oldThumb !== '' && strpos($oldThumb, 'pending/') === 0) {
                $movedThumb = MediaStorage::moveFile($oldThumb, 'gallery');
                if (!($movedThumb instanceof WP_Error)) {
                    $newThumb = $movedThumb;
                }
            }

            $update = [
                'status'       => GalleryRepository::STATUS_APPROVED,
                'storage_path' => $newPath,
                'thumb_path'   => $newThumb !== '' ? $newThumb : null,
                'approved_by'  => $reviewerId > 0 ? $reviewerId : null,
                'approved_at'  => $now,
            ];

            if (count($validIds) === 1 && $edits !== []) {
                if (isset($edits['title']) && is_string($edits['title']) && trim($edits['title']) !== '') {
                    $t = Validator::sanitizeSingleLine($edits['title'], 'title', Validator::MAX_NAME, true);
                    if (!($t instanceof WP_Error)) {
                        $update['title'] = $t;
                    }
                }
                if (array_key_exists('description', $edits)) {
                    $d = Validator::sanitizeMultiLine($edits['description'], 'description', Validator::MAX_NOTE, false);
                    if (!($d instanceof WP_Error)) {
                        $update['description'] = $d;
                    }
                }
                if (array_key_exists('category', $edits)) {
                    $c = Validator::sanitizeSingleLine($edits['category'], 'category', 50, false);
                    if (!($c instanceof WP_Error)) {
                        $update['category'] = $c;
                    }
                }
                if (array_key_exists('taken_at', $edits) && is_string($edits['taken_at'])) {
                    $trimmed = trim($edits['taken_at']);
                    if ($trimmed === '') {
                        $update['taken_at'] = null;
                    } elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed)) {
                        $update['taken_at'] = $trimmed;
                    }
                }
            }

            $res = Transaction::run(static function () use ($id, $row, $update, $edits, $validIds, $reviewerId) {
                $updated = GalleryRepository::update($id, $update);
                if ($updated instanceof WP_Error) {
                    return $updated;
                }
                if (count($validIds) === 1 && isset($edits['person_ids']) && is_array($edits['person_ids'])) {
                    GalleryRepository::replaceTags($id, $edits['person_ids']);
                }
                AuditLog::record('gallery', $id, 'approve', $row, $updated, 'submission', $reviewerId);
                return $updated;
            });

            if ($res instanceof WP_Error) {
                $failed[] = $id;
            } else {
                $approved++;
                if (!empty($row['album_id'])) {
                    $touchedAlbums[(string) $row['album_id']] = true;
                }
            }
        }

        self::syncAlbumStatuses(array_keys($touchedAlbums), $reviewerId, $now);
        self::syncPhotoSubmissionStatuses();
        self::invalidateCaches();

        return [
            'approved' => $approved,
            'failed'   => $failed,
        ];
    }

    /**
     * Từ chối 1 hoặc nhiều ảnh chờ duyệt: XOÁ FILE NGAY + đánh dấu rejected + đồng bộ album cha.
     *
     * @param string[] $ids
     * @return array{rejected: int, failed: string[]}|WP_Error
     */
    public static function rejectMany(array $ids)
    {
        $validIds = array_values(array_unique(array_filter($ids, static fn($v): bool => is_string($v) && Validator::isUuid($v))));
        if ($validIds === []) {
            return Validator::invalid('ids', __('Vui lòng chọn ít nhất một ảnh để từ chối.', 'laca'));
        }

        $reviewerId    = get_current_user_id();
        $now           = gmdate('Y-m-d H:i:s');
        $rejected      = 0;
        $failed        = [];
        $touchedAlbums = [];

        foreach ($validIds as $id) {
            $row = GalleryRepository::findById($id);
            if ($row === null || (string) ($row['status'] ?? '') !== GalleryRepository::STATUS_PENDING) {
                $failed[] = $id;
                continue;
            }

            $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
            $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';

            $upd = GalleryRepository::update($id, ['status' => GalleryRepository::STATUS_REJECTED]);
            if ($upd instanceof WP_Error) {
                $failed[] = $id;
                continue;
            }

            if ($storagePath !== '') {
                MediaStorage::deleteFile($storagePath);
            }
            if ($thumbPath !== '' && $thumbPath !== $storagePath) {
                MediaStorage::deleteFile($thumbPath);
            }

            AuditLog::record('gallery', $id, 'reject', $row, ['status' => GalleryRepository::STATUS_REJECTED], 'app', $reviewerId);
            $rejected++;
            if (!empty($row['album_id'])) {
                $touchedAlbums[(string) $row['album_id']] = true;
            }
        }

        self::syncAlbumStatuses(array_keys($touchedAlbums), $reviewerId, $now);
        self::syncPhotoSubmissionStatuses();
        self::invalidateCaches();

        return [
            'rejected' => $rejected,
            'failed'   => $failed,
        ];
    }

    /**
     * Cron hằng ngày: tự xoá album pending + ảnh pending quá `gallery_pending_ttl_days` (mặc định 14 ngày).
     * Xoá cả tệp hiển thị + thumbnail + dòng gallery/gallery_albums/gallery_persons + ghi AuditLog source='cron'.
     */
    public static function pruneExpiredPending(?int $ttlDays = null, int $batchSize = 200): int
    {
        $days         = $ttlDays ?? (int) (SettingsRepository::get()['gallery_pending_ttl_days'] ?? 14);
        $deletedCount = 0;

        // 1. Xoá các album pending quá hạn kèm toàn bộ ảnh thuộc album đó
        $expiredAlbums = GalleryAlbumRepository::findExpiredPendingAlbums($days, $batchSize);
        foreach ($expiredAlbums as $album) {
            $aid     = (string) $album['id'];
            $imgsMap = GalleryAlbumRepository::findImagesByAlbumIds([$aid], null);
            foreach ($imgsMap[$aid] ?? [] as $row) {
                $id          = (string) $row['id'];
                $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
                $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';
                GalleryRepository::delete($id);
                if ($storagePath !== '') {
                    MediaStorage::deleteFile($storagePath);
                }
                if ($thumbPath !== '' && $thumbPath !== $storagePath) {
                    MediaStorage::deleteFile($thumbPath);
                }
                AuditLog::record('gallery', $id, 'delete', $row, ['reason' => 'pending_ttl_expired'], 'cron', 0);
                $deletedCount++;
            }
            GalleryAlbumRepository::delete($aid);
            AuditLog::record('gallery_album', $aid, 'delete', $album, ['reason' => 'pending_ttl_expired'], 'cron', 0);
        }

        // 2. Xoá ảnh pending lẻ (nếu có) quá hạn
        $expired = GalleryRepository::findExpiredPending($days, $batchSize);
        foreach ($expired as $row) {
            $id          = (string) $row['id'];
            $storagePath = isset($row['storage_path']) && is_string($row['storage_path']) ? $row['storage_path'] : '';
            $thumbPath   = isset($row['thumb_path']) && is_string($row['thumb_path']) ? $row['thumb_path'] : '';

            $del = GalleryRepository::delete($id);
            if ($del instanceof WP_Error) {
                continue;
            }

            if ($storagePath !== '') {
                MediaStorage::deleteFile($storagePath);
            }
            if ($thumbPath !== '' && $thumbPath !== $storagePath) {
                MediaStorage::deleteFile($thumbPath);
            }

            AuditLog::record('gallery', $id, 'delete', $row, ['reason' => 'pending_ttl_expired'], 'cron', 0);
            $deletedCount++;
        }

        self::syncPhotoSubmissionStatuses();
        if ($deletedCount > 0) {
            self::invalidateCaches();
        }
        return $deletedCount;
    }

    private static function invalidateCaches(): void
    {
        DataVersion::bump();
        PublicShortcodes::flushCache();
        AdminNotificationService::invalidateCache();
    }

    /**
     * Đồng bộ trạng thái album sau khi duyệt/từ chối ảnh lẻ bên trong.
     *
     * @param string[] $albumIds
     */
    private static function syncAlbumStatuses(array $albumIds, int $reviewerId, string $now): void
    {
        if ($albumIds === []) {
            return;
        }
        global $wpdb;
        $galTable = Schema::galleryTable();

        foreach ($albumIds as $aid) {
            $album = GalleryAlbumRepository::findById($aid);
            if ($album !== null && (string) ($album['status'] ?? '') === GalleryAlbumRepository::STATUS_APPROVED) {
                // GP-22: Album đã duyệt sẵn (ảnh bổ sung) → không đổi cover_id / event_date / reviewed_* của album.
                if (empty($album['cover_id'])) {
                    $approvedFirst = $wpdb->get_var(
                        $wpdb->prepare("SELECT id FROM {$galTable} WHERE album_id = %s AND status = %s ORDER BY sort_order ASC, created_at ASC LIMIT 1", $aid, GalleryRepository::STATUS_APPROVED)
                    );
                    if (is_string($approvedFirst) && $approvedFirst !== '') {
                        GalleryAlbumRepository::update($aid, ['cover_id' => $approvedFirst]);
                    }
                }
                continue;
            }

            $pendingCnt = (int) $wpdb->get_var(
                $wpdb->prepare("SELECT COUNT(*) FROM {$galTable} WHERE album_id = %s AND status = %s", $aid, GalleryRepository::STATUS_PENDING)
            );
            if ($pendingCnt > 0) {
                continue;
            }
            $approvedFirst = $wpdb->get_var(
                $wpdb->prepare("SELECT id FROM {$galTable} WHERE album_id = %s AND status = %s ORDER BY sort_order ASC, created_at ASC LIMIT 1", $aid, GalleryRepository::STATUS_APPROVED)
            );
            if (is_string($approvedFirst) && $approvedFirst !== '') {
                GalleryAlbumRepository::update($aid, [
                    'status'      => GalleryAlbumRepository::STATUS_APPROVED,
                    'cover_id'    => $approvedFirst,
                    'reviewed_by' => $reviewerId > 0 ? $reviewerId : null,
                    'reviewed_at' => $now,
                ]);
            } else {
                GalleryAlbumRepository::update($aid, [
                    'status'      => GalleryAlbumRepository::STATUS_REJECTED,
                    'reviewed_by' => $reviewerId > 0 ? $reviewerId : null,
                    'reviewed_at' => $now,
                ]);
            }
        }
    }

    /**
     * Cập nhật trạng thái bảng wp_gp_submissions (type=photos) khi không còn ảnh pending thuộc lô đó.
     */
    private static function syncPhotoSubmissionStatuses(): void
    {
        global $wpdb;
        $subTable = Schema::submissionsTable();
        $galTable = Schema::galleryTable();

        $pendingSubs = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id FROM {$subTable} WHERE type = %s AND status = %s LIMIT 200",
                SubmissionService::TYPE_PHOTOS,
                SubmissionService::STATUS_PENDING
            ),
            ARRAY_A
        );
        if (!is_array($pendingSubs) || $pendingSubs === []) {
            return;
        }

        $now = gmdate('Y-m-d H:i:s');
        foreach ($pendingSubs as $s) {
            $sid           = (string) $s['id'];
            $remainingPend = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$galTable} WHERE submission_id = %s AND status = %s",
                    $sid,
                    GalleryRepository::STATUS_PENDING
                )
            );
            if ($remainingPend === 0) {
                $approvedCnt = (int) $wpdb->get_var(
                    $wpdb->prepare(
                        "SELECT COUNT(*) FROM {$galTable} WHERE submission_id = %s AND status = %s",
                        $sid,
                        GalleryRepository::STATUS_APPROVED
                    )
                );
                $newStatus = $approvedCnt > 0 ? SubmissionService::STATUS_APPROVED : SubmissionService::STATUS_REJECTED;
                $wpdb->update(
                    $subTable,
                    ['status' => $newStatus, 'reviewed_at' => $now],
                    ['id' => $sid],
                    ['%s', '%s'],
                    ['%s']
                );
            }
        }
    }
}
