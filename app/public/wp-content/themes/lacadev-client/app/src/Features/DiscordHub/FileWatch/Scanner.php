<?php

namespace App\Features\DiscordHub\FileWatch;

use App\Features\DiscordHub\Embed;
use App\Features\DiscordHub\I18n;
use App\Features\DiscordHub\Notifier;
use App\Features\DiscordHub\Settings;

/**
 * Quét định kỳ (WP-Cron mỗi giờ, có thể đổi qua filter `laca_fim_scan_schedule`) phát hiện file thêm/sửa/xoá NGOÀI luồng hợp lệ.
 *
 * Luồng hợp lệ tự cập nhật baseline ngay khi xảy ra nên không bị báo:
 *  - Git deploy (GitHub Actions gửi manifest — DeployReceiver),
 *  - Theme/Plugin File Editor (FileEditorMonitor — đã báo riêng kèm diff),
 *  - cài/cập nhật/xoá plugin, theme, core trong wp-admin (UpdateMonitor).
 * Còn lại (sửa qua cPanel File Manager, FTP, SSH, hoặc mã độc) → cảnh báo đỏ.
 *
 * Tối ưu cho shared hosting: so size+mtime trước, chỉ băm SHA-256 file có dấu hiệu đổi.
 * Giới hạn đã biết: file bị sửa nhưng giữ nguyên CẢ size lẫn mtime (touch -r) sẽ lọt.
 */
final class Scanner
{
    public const CRON_HOOK = 'laca_discord_hub_fim_scan';
    public const CRON_SCHEDULE = 'hourly';
    public const LEGACY_CRON_SCHEDULE = 'laca_dh_15min';
    public const STATE_OPTION = 'laca_dh_fim_state';
    public const SCOPE_VERSION_OPTION = 'laca_dh_fim_scope_version';
    public const ADOPTED_LIST_OPTION = 'laca_dh_fim_scope_v2_adopted';
    public const INFLIGHT_OPTION = 'laca_dh_deploy_inflight';
    private const ADOPTED_LIST_MAX = 20000;
    private const INFLIGHT_TTL = 45 * MINUTE_IN_SECONDS;
    private const LIST_LIMIT = 15;

    public function register(): void
    {
        add_filter('cron_schedules', static function ($schedules) {
            $schedules[self::LEGACY_CRON_SCHEDULE] = ['interval' => 15 * MINUTE_IN_SECONDS, 'display' => 'Laca Discord Hub — 15 phút'];
            return $schedules;
        });
        add_action(self::CRON_HOOK, [self::class, 'run']);

        $targetSchedule  = (string) apply_filters('laca_fim_scan_schedule', self::CRON_SCHEDULE);
        $currentSchedule = wp_get_schedule(self::CRON_HOOK);
        if ($currentSchedule && $currentSchedule !== $targetSchedule) {
            wp_clear_scheduled_hook(self::CRON_HOOK);
        }
        if (!wp_next_scheduled(self::CRON_HOOK)) {
            wp_schedule_event(time() + MINUTE_IN_SECONDS, $targetSchedule, self::CRON_HOOK);
        }
    }

    public static function unschedule(): void
    {
        wp_clear_scheduled_hook(self::CRON_HOOK);
    }

    public static function isDeployInFlight(): bool
    {
        $started = (int) get_option(self::INFLIGHT_OPTION, 0);
        return $started > 0 && time() - $started < self::INFLIGHT_TTL;
    }

    /**
     * @return array{status:string,files:int,added:int,modified:int,deleted:int,vendor_adopted:int,seconds:float}
     */
    public static function run(): array
    {
        $result = ['status' => 'skipped', 'files' => 0, 'added' => 0, 'modified' => 0, 'deleted' => 0, 'vendor_adopted' => 0, 'seconds' => 0.0];

        if (!Settings::fileWatchEnabled() || !Baseline::ensureSchema()) {
            return $result;
        }
        // Đang deploy: file đổi hàng loạt, chờ manifest ghi nhận xong rồi mới quét — tránh báo nhầm.
        if (self::isDeployInFlight()) {
            $result['status'] = 'deploy-in-progress';
            return $result;
        }

        global $wpdb;
        $lock = 'laca_dh_fim_' . substr(md5(DB_NAME . $wpdb->prefix), 0, 20);
        if ('1' !== (string) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 0)', $lock))) {
            $result['status'] = 'locked';
            return $result;
        }

        $start = microtime(true);
        if (function_exists('set_time_limit')) {
            @set_time_limit(300); // lần đầu phải băm toàn bộ (~15k file)
        }
        wp_raise_memory_limit('laca_discord_hub_fim');

        try {
            $baseline = Baseline::compactMap();
            $firstRun = [] === $baseline;
            $savedScopeVersion = (int) get_option(self::SCOPE_VERSION_OPTION, 0);
            $migratingVendorScope = !$firstRun && $savedScopeVersion < Scope::SCOPE_VERSION;
            $added = $modified = $dangerous = $vendorAdopted = [];

            foreach (Scope::walk() as $rel => $abs) {
                $size = (int) @filesize($abs);
                $mtime = (int) @filemtime($abs);
                $quick = $baseline[$rel] ?? null;
                unset($baseline[$rel]);

                if ($quick === $size . ':' . $mtime) {
                    continue;
                }

                $known = null !== $quick ? Baseline::get($rel) : null;
                $hash = (string) @hash_file('sha256', $abs);
                if (null === $known) {
                    // Chuyển tiếp phạm vi 1 lần (v2): nhận baseline cho */vendor/* trong CODE_DIRS và gom để gửi 1 báo cáo tóm tắt;
                    // mọi file khác (kể cả uploads/ hoặc file ngoài vendor) vẫn cảnh báo bình thường.
                    $isVendorScopeMigration = $migratingVendorScope && Scope::isVendorInCodeDirs($rel);
                    $source = $firstRun ? 'baseline' : ($isVendorScopeMigration ? 'baseline:scope-v' . Scope::SCOPE_VERSION : 'scan');
                    Baseline::upsert($rel, $size, $mtime, $hash, $source);
                    if ($isVendorScopeMigration) {
                        $ctime = (int) @filectime($abs);
                        $vendorAdopted[] = [
                            'path'  => $rel,
                            'size'  => $size,
                            'mtime' => $mtime,
                            'ctime' => $ctime,
                            'hash'  => substr($hash, 0, 12),
                        ];
                    } elseif (!$firstRun) {
                        $added[] = ['path' => $rel, 'size' => $size, 'mtime' => $mtime];
                        if (str_starts_with($rel, Scope::UPLOADS_DIR . '/')) {
                            $dangerous[] = ['path' => $rel, 'size' => $size, 'mtime' => $mtime];
                        }
                    }
                    continue;
                }

                Baseline::upsert($rel, $size, $mtime, $hash, $hash === $known['hash'] ? 'scan' : 'scan:changed');
                if ($hash !== $known['hash']) {
                    $modified[] = ['path' => $rel, 'size' => $size, 'mtime' => $mtime, 'old_size' => $known['size']];
                }
            }

            // Còn sót trong $baseline = file đã biến mất.
            $deleted = [];
            foreach (array_keys($baseline) as $rel) {
                Baseline::delete($rel);
                $deleted[] = ['path' => $rel];
            }

            $result = [
                'status' => $firstRun ? 'baseline' : 'ok',
                'files' => Baseline::count(),
                'added' => count($added),
                'modified' => count($modified),
                'deleted' => count($deleted),
                'vendor_adopted' => count($vendorAdopted),
                'seconds' => round(microtime(true) - $start, 2),
            ];
            update_option(self::STATE_OPTION, $result + ['at' => time()], false);
            if ($savedScopeVersion < Scope::SCOPE_VERSION) {
                update_option(self::SCOPE_VERSION_OPTION, Scope::SCOPE_VERSION, false);
            }

            if ($firstRun) {
                self::notifyBaseline($result);
            } else {
                if ($vendorAdopted) {
                    update_option(self::ADOPTED_LIST_OPTION, array_slice($vendorAdopted, 0, self::ADOPTED_LIST_MAX), false);
                    self::notifyVendorAdopted($vendorAdopted);
                }
                if ($dangerous) {
                    self::notifyDangerousUploads($dangerous);
                }
                $others = array_values(array_filter($added, static fn ($f) => !str_starts_with($f['path'], Scope::UPLOADS_DIR . '/')));
                if ($others || $modified || $deleted) {
                    self::notifyChanges($others, $modified, $deleted);
                }
            }
        } finally {
            $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
        }

        return $result;
    }

    // ── Thông báo ─────────────────────────────────────────────────────────────

    private static function notifyBaseline(array $result): void
    {
        $embed = Embed::make(I18n::t(static fn (): string => __('🛡️ Bắt đầu giám sát file', 'laca')), Embed::COLOR_INFO)
            ->description(I18n::block(static fn (): string => sprintf(__('Đã ghi nhận baseline **%d** file code. Từ giờ mọi thay đổi không đến từ deploy, File Editor hay cập nhật trong WP sẽ được báo tại đây.', 'laca'), $result['files'])), true)
            ->field(I18n::t(static fn (): string => __('Thời gian quét', 'laca')), $result['seconds'] . 's');
        Notifier::send(Settings::CHANNEL_SECURITY, 'files.baseline', $embed);
    }

    /**
     * Gửi 1 thông báo tóm tắt về kênh Security khi chuyển tiếp phạm vi v2 nhận thêm các file vendor/.
     * Liệt kê tối đa 20 file có max(mtime, ctime) trong 7 ngày gần nhất để rà soát dấu hiệu bất thường.
     *
     * @param array<int,array{path:string,size:int,mtime:int,ctime?:int,hash?:string}> $files
     */
    private static function notifyVendorAdopted(array $files): void
    {
        $cutoff = time() - 7 * DAY_IN_SECONDS;
        $tsOf   = static fn (array $f): int => max((int) ($f['mtime'] ?? 0), (int) ($f['ctime'] ?? 0));
        $recent = array_values(array_filter($files, static fn (array $f): bool => $tsOf($f) >= $cutoff));
        usort($recent, static fn (array $a, array $b): int => $tsOf($b) <=> $tsOf($a));

        $adminUrl = admin_url('admin.php?page=' . \App\Features\DiscordHub\AdminPage::MENU_SLUG);

        $embed = Embed::make(
            I18n::t(static fn (): string => __('🛡️ FIM cập nhật phạm vi giám sát (v2)', 'laca')),
            $recent ? Embed::COLOR_WARNING : Embed::COLOR_INFO
        )->description(I18n::block(static fn (): string => sprintf(__('Đã đưa **%1$d** file trong `vendor/` trở lại baseline giám sát (chuyển tiếp 1 lần). Xem danh sách đầy đủ và tải CSV tại %2$s.', 'laca'), count($files), $adminUrl)), true);

        if ($recent) {
            $shown = array_slice($recent, 0, 20);
            $lines = [];
            foreach ($shown as $f) {
                $lines[] = Embed::code($f['path']) . ' · ' . size_format($f['size']) . ' · ' . wp_date('d/m H:i', $tsOf($f));
            }
            if (count($recent) > 20) {
                $lines[] = sprintf(I18n::t(static fn (): string => __('… và %1$d file khác', 'laca')), count($recent) - 20);
            }
            $embed->field(
                sprintf(I18n::t(static fn (): string => __('⚠️ File vendor/ thay đổi trong 7 ngày gần đây (%1$d)', 'laca')), count($recent)),
                Embed::truncate(implode("\n", $lines), Embed::LIMIT_FIELD_VALUE),
                false,
                true
            );
        }

        if (apply_filters('laca_dh_fim_dry_notify', false, 'files.scope_v2_adopted', $embed, ['total' => count($files), 'recent_count' => count($recent)])) {
            return;
        }

        Notifier::send(Settings::CHANNEL_SECURITY, 'files.scope_v2_adopted', $embed);
    }

    private static function notifyDangerousUploads(array $files): void
    {
        $embed = Embed::make(I18n::t(static fn (): string => __('🚨 File thực thi xuất hiện trong uploads', 'laca')), Embed::COLOR_DANGER)
            ->description(I18n::block(static fn (): string => __('Thư mục uploads chỉ chứa ảnh/tài liệu — file PHP/script ở đây gần như chắc chắn là **webshell/mã độc**. Xoá ngay và kiểm tra log hosting.', 'laca')), true)
            ->field(I18n::t(static fn (): string => __('File', 'laca')), self::formatList($files), false, true);
        Notifier::send(Settings::CHANNEL_SECURITY, 'files.dangerous_upload', $embed);
    }

    private static function notifyChanges(array $added, array $modified, array $deleted): void
    {
        $total = count($added) + count($modified) + count($deleted);
        $embed = Embed::make(
            sprintf(I18n::t(static fn (): string => __('🚨 %1$d file bị thay đổi ngoài luồng', 'laca')), $total),
            Embed::COLOR_DANGER
        )->description(I18n::block(static fn (): string => __('Thay đổi KHÔNG đến từ Git deploy, File Editor hay cập nhật plugin/theme trong WP — tức là sửa trực tiếp trên hosting (cPanel File Manager, FTP, SSH) hoặc **mã độc**. WordPress không biết ai sửa: xem log hosting (cPanel → Raw Access / FTP) theo thời điểm bên dưới.', 'laca')), true);

        if ($added) {
            $embed->field(sprintf(I18n::t(static fn (): string => __('➕ Thêm mới (%1$d)', 'laca')), count($added)), self::formatList($added), false, true);
        }
        if ($modified) {
            $embed->field(sprintf(I18n::t(static fn (): string => __('✏️ Bị sửa (%1$d)', 'laca')), count($modified)), self::formatList($modified), false, true);
        }
        if ($deleted) {
            $embed->field(sprintf(I18n::t(static fn (): string => __('🗑️ Bị xoá (%1$d)', 'laca')), count($deleted)), self::formatList($deleted), false, true);
        }

        $repo = defined('LACA_GITHUB_REPO') ? LACA_GITHUB_REPO : get_option('laca_github_repo', '');
        $pullWorkflowUrl = !empty($repo) ? "https://github.com/{$repo}/actions/workflows/pull-production.yml" : '';
        $hintText = !empty($pullWorkflowUrl)
            ? I18n::t(static fn (): string => sprintf(
                /* translators: %s: đường dẫn workflow kéo thay đổi từ production */
                __('💡 Gợi ý: [Chạy workflow "Kéo thay đổi từ production"](%s) để tạo PR.', 'laca'),
                esc_url($pullWorkflowUrl)
            ))
            : I18n::t(static fn (): string => __('💡 Gợi ý: Chạy workflow "Kéo thay đổi từ production" trên GitHub Actions (hoặc "wp laca pull-files") để tạo PR.', 'laca'));

        $embed->field(I18n::t(static fn (): string => __('Khắc phục', 'laca')), $hintText, false);

        Notifier::send(Settings::CHANNEL_SECURITY, 'files.changed', $embed);
    }

    /**
     * @param array<int,array{path:string,size?:int,mtime?:int}> $files
     */
    private static function formatList(array $files): string
    {
        $lines = [];
        foreach (array_slice($files, 0, self::LIST_LIMIT) as $file) {
            $meta = [];
            if (isset($file['size'])) {
                $meta[] = size_format($file['size']);
            }
            if (!empty($file['mtime'])) {
                $meta[] = wp_date('d/m H:i', $file['mtime']);
            }
            $lines[] = Embed::code($file['path']) . ($meta ? ' · ' . implode(' · ', $meta) : '');
        }
        if (count($files) > self::LIST_LIMIT) {
            $lines[] = sprintf(I18n::t(static fn (): string => __('… và %1$d file khác', 'laca')), count($files) - self::LIST_LIMIT);
        }
        return Embed::truncate(implode("\n", $lines), Embed::LIMIT_FIELD_VALUE);
    }
}
