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
    public const HOOK_ANNIVERSARY_REMINDER = 'giapha_cron_anniversary_reminders';
    public const HOOK_AUTO_BACKUP          = 'giapha_cron_auto_backup';
    public const HOOK_DVHC_SYNC            = 'giapha_cron_dvhc_sync';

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

    private static function nextVnTime(\DateTimeImmutable $nowVn, int $hour, int $minute): int
    {
        $target = $nowVn->setTime($hour, $minute, 0);
        if ($target <= $nowVn) {
            $target = $target->modify('+1 day');
        }
        return $target->getTimestamp();
    }
}
