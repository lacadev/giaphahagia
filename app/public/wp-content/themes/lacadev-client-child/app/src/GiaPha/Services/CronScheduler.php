<?php
/**
 * Quản lý lịch WP-Cron cho các tác vụ nền của Gia phả (GP-08):
 * - giapha_cron_prune_audit: dọn lịch sử thay đổi quá hạn (mặc định > 2 năm)
 * - giapha_cron_expire_submissions: tự động đánh dấu hết hạn đóng góp pending quá N ngày
 * - giapha_cron_prune_pending_gallery: tự động xoá ảnh chờ duyệt quá 14 ngày
 * - giapha_cron_anniversary_reminders: gửi email nhắc giỗ 06:00 giờ VN hằng ngày
 * - giapha_cron_auto_backup: sao lưu tự động 02:00 giờ VN hằng ngày
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

if (!defined('ABSPATH')) {
    exit;
}

final class CronScheduler
{
    public const HOOK_PRUNE_AUDIT          = 'giapha_cron_prune_audit';
    public const HOOK_EXPIRE_SUBMISSIONS   = 'giapha_cron_expire_submissions';
    public const HOOK_PRUNE_PENDING_PHOTOS = 'giapha_cron_prune_pending_gallery';
    public const HOOK_ANNIVERSARY_REMINDER  = 'giapha_cron_anniversary_reminders';
    public const HOOK_AUTO_BACKUP           = 'giapha_cron_auto_backup';
    public const HOOK_DVHC_SYNC             = 'giapha_cron_dvhc_sync';
    public const HOOK_PURGE_VIEW_DEDUPE     = 'giapha_cron_purge_view_dedupe';
    public const HOOK_DELETE_MEDIA_DEFERRED = 'giapha_cron_delete_media_deferred';
    public const HOOK_ADMIN_NOTIFY_DIGEST   = 'gp_admin_notify_digest';

    private const DEFERRED_MEDIA_TRANSIENT_PREFIX = 'giapha_deferred_media_';
    public const DEFERRED_MEDIA_DELAY_SECONDS     = 15 * MINUTE_IN_SECONDS;

    public static function register(): void
    {
        add_filter('cron_schedules', [self::class, 'registerSchedules']);
        add_action('init', [self::class, 'ensureScheduled'], 25);

        add_action(self::HOOK_PRUNE_AUDIT, [self::class, 'runPruneAudit']);
        add_action(self::HOOK_EXPIRE_SUBMISSIONS, [self::class, 'runExpireSubmissions']);
        add_action(self::HOOK_PRUNE_PENDING_PHOTOS, [self::class, 'runPrunePendingPhotos']);
        add_action(self::HOOK_ANNIVERSARY_REMINDER, [self::class, 'runAnniversaryReminders']);
        add_action(self::HOOK_AUTO_BACKUP, [self::class, 'runAutoBackup']);
        add_action(self::HOOK_DVHC_SYNC, [self::class, 'runDvhcSync']);
        add_action(self::HOOK_PURGE_VIEW_DEDUPE, [self::class, 'runPurgeViewDedupe']);
        add_action(self::HOOK_DELETE_MEDIA_DEFERRED, [self::class, 'runDeferredMediaDelete'], 10, 1);
        add_action(self::HOOK_ADMIN_NOTIFY_DIGEST, [self::class, 'runAdminNotifyDigest']);
    }

    /**
     * @param array<string, array{interval: int, display: string}> $schedules
     * @return array<string, array{interval: int, display: string}>
     */
    public static function registerSchedules(array $schedules): array
    {
        if (!isset($schedules['monthly'])) {
            $schedules['monthly'] = [
                'interval' => 30 * DAY_IN_SECONDS,
                'display'  => __('Mỗi tháng một lần', 'laca'),
            ];
        }
        return $schedules;
    }

    public static function ensureScheduled(): void
    {
        $tz  = DeathAnniversaryService::vnTimeZone();
        $now = new \DateTimeImmutable('now', $tz);

        $schedules = [
            self::HOOK_AUTO_BACKUP          => self::nextVnTime($now, 2, 0),
            self::HOOK_PRUNE_AUDIT          => self::nextVnTime($now, 2, 30),
            self::HOOK_EXPIRE_SUBMISSIONS   => self::nextVnTime($now, 3, 0),
            self::HOOK_PRUNE_PENDING_PHOTOS => self::nextVnTime($now, 3, 30),
            self::HOOK_PURGE_VIEW_DEDUPE    => self::nextVnTime($now, 3, 45),
            self::HOOK_ANNIVERSARY_REMINDER => self::nextVnTime($now, 6, 0),
        ];

        foreach ($schedules as $hook => $timestamp) {
            if (!wp_next_scheduled($hook)) {
                wp_schedule_event($timestamp, 'daily', $hook);
            }
        }

        if (!wp_next_scheduled(self::HOOK_DVHC_SYNC)) {
            wp_schedule_event(self::nextVnTime($now, 4, 0), 'monthly', self::HOOK_DVHC_SYNC);
        }
    }

    public static function runPruneAudit(): void
    {
        AuditLog::pruneExpired();
    }

    public static function runExpireSubmissions(): void
    {
        if (class_exists(SubmissionService::class) && method_exists(SubmissionService::class, 'expirePending')) {
            SubmissionService::expirePending();
        }
    }

    public static function runPrunePendingPhotos(): void
    {
        if (class_exists(GalleryModerationService::class) && method_exists(GalleryModerationService::class, 'pruneExpiredPending')) {
            GalleryModerationService::pruneExpiredPending();
        }
    }

    public static function runAnniversaryReminders(): void
    {
        if (class_exists(ReminderService::class) && method_exists(ReminderService::class, 'sendDailyReminders')) {
            ReminderService::sendDailyReminders();
        }
        if (class_exists(ReminderService::class) && method_exists(ReminderService::class, 'sendLongevityReminders')) {
            ReminderService::sendLongevityReminders();
        }
    }

    public static function runAutoBackup(): void
    {
        if (class_exists(AutoBackupService::class) && method_exists(AutoBackupService::class, 'runDailyBackup')) {
            AutoBackupService::runDailyBackup();
        }
    }

    public static function runDvhcSync(): void
    {
        if (class_exists(DvhcSyncService::class) && method_exists(DvhcSyncService::class, 'syncNow')) {
            DvhcSyncService::syncNow();
        }
    }

    /**
     * Dọn bảng wp_gp_view_dedupe cũ hơn 2 ngày; bảng wp_gp_view_stats giữ nguyên lâu dài (GP-19).
     */
    public static function runPurgeViewDedupe(): void
    {
        $cutoff = wp_date('Y-m-d', strtotime('-2 days'));
        if (is_string($cutoff) && $cutoff !== '') {
            \App\GiaPha\Models\ViewStatsRepository::purgeDedupeBefore($cutoff);
        }
    }

    public static function runAdminNotifyDigest(): void
    {
        if (class_exists(SubmissionService::class) && method_exists(SubmissionService::class, 'sendAdminDigestEmail')) {
            SubmissionService::sendAdminDigestEmail();
        }
    }

    /**
     * Hẹn xoá ảnh đại diện/ảnh mộ sau 15 phút để hỗ trợ Hoàn tác xoá thành viên (GP-12 E.3).
     *
     * @param string[] $relativePaths
     */
    public static function scheduleDeferredMediaDelete(string $personId, array $relativePaths): bool
    {
        $clean = array_values(array_unique(array_filter(
            $relativePaths,
            static fn($p): bool => is_string($p) && trim($p) !== ''
        )));
        if ($clean === []) {
            return false;
        }

        set_transient(self::DEFERRED_MEDIA_TRANSIENT_PREFIX . $personId, $clean, DAY_IN_SECONDS);
        wp_clear_scheduled_hook(self::HOOK_DELETE_MEDIA_DEFERRED, [$personId]);
        $scheduled = wp_schedule_single_event(
            time() + self::DEFERRED_MEDIA_DELAY_SECONDS,
            self::HOOK_DELETE_MEDIA_DEFERRED,
            [$personId]
        );
        return $scheduled !== false;
    }

    /**
     * Lấy danh sách đường dẫn media đang chờ xoá của thành viên vừa bị xoá (GP-17c).
     *
     * @return string[]
     */
    public static function getDeferredMediaPaths(string $personId): array
    {
        if ($personId === '') {
            return [];
        }
        $paths = get_transient(self::DEFERRED_MEDIA_TRANSIENT_PREFIX . $personId);
        if (!is_array($paths)) {
            return [];
        }
        return array_values(array_unique(array_filter(
            $paths,
            static fn($p): bool => is_string($p) && trim($p) !== ''
        )));
    }

    /**
     * Huỷ hẹn xoá ảnh khi thành viên được khôi phục trong thời hạn Hoàn tác.
     */
    public static function cancelDeferredMediaDelete(string $personId): bool
    {
        $hadScheduled = wp_next_scheduled(self::HOOK_DELETE_MEDIA_DEFERRED, [$personId]) !== false;
        wp_clear_scheduled_hook(self::HOOK_DELETE_MEDIA_DEFERRED, [$personId]);
        delete_transient(self::DEFERRED_MEDIA_TRANSIENT_PREFIX . $personId);
        return $hadScheduled;
    }

    public static function runDeferredMediaDelete(string $personId): void
    {
        if (!is_string($personId) || $personId === '') {
            return;
        }
        // An toàn kép: nếu thành viên đã được khôi phục trước khi cron chạy thì giữ nguyên ảnh.
        if (\App\GiaPha\Models\PersonRepository::exists($personId)) {
            delete_transient(self::DEFERRED_MEDIA_TRANSIENT_PREFIX . $personId);
            return;
        }
        $paths = self::getDeferredMediaPaths($personId);
        foreach ($paths as $relPath) {
            if (!MediaStorage::isPathReferenced($relPath)) {
                MediaStorage::deleteFile($relPath);
            }
        }
        delete_transient(self::DEFERRED_MEDIA_TRANSIENT_PREFIX . $personId);
    }

    private static function nextVnTime(\DateTimeImmutable $nowVn, int $hour, int $minute): int
    {
        $target = $nowVn->setTime($hour, $minute, 0);
        if ($target <= $nowVn) {
            $target = $target->modify('+1 day');
        }
        return $target->getTimestamp();
    }
}
