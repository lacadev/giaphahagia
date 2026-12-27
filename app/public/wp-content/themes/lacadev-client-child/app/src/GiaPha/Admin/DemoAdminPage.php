<?php
/**
 * Trang Công cụ quản trị gỡ dữ liệu mẫu Gia phả (Công cụ → Dữ liệu mẫu Gia phả).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Admin;

use App\GiaPha\Demo\DemoSeeder;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class DemoAdminPage
{
    public const SLUG          = 'giapha-demo-data';
    public const ACTION        = 'giapha_demo_remove';
    public const NONCE_ACTION  = 'giapha_demo_remove_nonce';
    private const FLASH_PREFIX = 'giapha_demo_admin_flash_';

    public static function register(): void
    {
        if (!is_admin()) {
            return;
        }
        add_action('admin_menu', [self::class, 'addMenu']);
        add_action('admin_post_' . self::ACTION, [self::class, 'handlePost']);
    }

    public static function addMenu(): void
    {
        add_submenu_page(
            GiaPhaAdminMenu::SLUG_GALLERY,
            __('Dữ liệu mẫu Gia phả', 'laca'),
            __('Dữ liệu mẫu Gia phả', 'laca'),
            'manage_options',
            self::SLUG,
            [self::class, 'render']
        );
    }

    public static function handlePost(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('Bạn không có quyền thực hiện thao tác này.', 'laca'), 403);
        }

        check_admin_referer(self::NONCE_ACTION);

        $rawScope = isset($_POST['scope']) ? sanitize_key(wp_unslash((string) $_POST['scope'])) : DemoSeeder::SCOPE_GIAPHA;
        $scope    = $rawScope === DemoSeeder::SCOPE_ALL ? DemoSeeder::SCOPE_ALL : DemoSeeder::SCOPE_GIAPHA;
        $dryRun   = !empty($_POST['dry_run']) && (string) wp_unslash((string) $_POST['dry_run']) === '1';
        $backedUp = !empty($_POST['confirmed_backup']);

        if (!$backedUp) {
            self::setFlash([
                'type'    => 'error',
                'message' => __('Vui lòng tích xác nhận "Tôi đã sao lưu cơ sở dữ liệu" trước khi tiếp tục.', 'laca'),
            ]);
            self::redirectBack();
        }

        $result = DemoSeeder::remove($scope, $dryRun);
        if ($result instanceof WP_Error) {
            self::setFlash([
                'type'    => 'error',
                'message' => $result->get_error_message(),
            ]);
            self::redirectBack();
        }

        if ($dryRun) {
            $counts = (array) ($result['will_remove'] ?? []);
            $summary = self::formatCountsSummary($counts);
            $custom  = (int) ($result['persons_kept_custom'] ?? 0);
            $msg     = sprintf(
                /* translators: 1: phạm vi gỡ, 2: tóm tắt số lượng dự kiến gỡ */
                __('[Chạy thử — chưa ghi DB] Phạm vi %1$s dự kiến gỡ: %2$s.', 'laca'),
                $scope === DemoSeeder::SCOPE_GIAPHA ? __('Chỉ dữ liệu gia phả', 'laca') : __('Toàn bộ dữ liệu mẫu', 'laca'),
                $summary
            );
            if ($custom > 0) {
                $msg .= ' ' . sprintf(
                    /* translators: %d: số thành viên tự thêm */
                    __('Giữ lại %d thành viên tự thêm ngoài dữ liệu mẫu.', 'laca'),
                    $custom
                );
            }
            self::setFlash([
                'type'    => 'info',
                'message' => $msg,
            ]);
            self::redirectBack();
        }

        $summary = self::formatCountsSummary((array) $result);
        self::setFlash([
            'type'    => 'success',
            'message' => sprintf(
                /* translators: 1: phạm vi gỡ, 2: tóm tắt số lượng đã gỡ */
                __('Đã gỡ dữ liệu mẫu (%1$s): %2$s.', 'laca'),
                $scope === DemoSeeder::SCOPE_GIAPHA ? __('Chỉ dữ liệu gia phả', 'laca') : __('Toàn bộ dữ liệu mẫu', 'laca'),
                $summary
            ),
        ]);
        self::redirectBack();
    }

    public static function render(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('Bạn không có quyền truy cập trang này.', 'laca'), 403);
        }

        $status = DemoSeeder::status();
        $flash  = self::consumeFlash();
        $seeded = !empty($status['seeded']);
        $counts = (array) ($status['counts'] ?? []);

        $labels = [
            'persons'       => __('Thành viên mẫu', 'laca'),
            'relationships' => __('Quan hệ liên quan', 'laca'),
            'events'        => __('Sự kiện dòng họ mẫu', 'laca'),
            'gallery'       => __('Ảnh thư viện mẫu', 'laca'),
            'users'         => __('Tài khoản mẫu (demo-*)', 'laca'),
            'pages'         => __('Trang công khai mẫu', 'laca'),
            'posts'         => __('Bài viết mẫu', 'laca'),
            'categories'    => __('Chuyên mục mẫu', 'laca'),
            'menus'         => __('Menu mẫu', 'laca'),
        ];

        $confirmGiaPha = esc_js(__('Bạn chắc chắn muốn gỡ dữ liệu gia phả mẫu (thành viên, quan hệ, sự kiện, ảnh, tài khoản demo-*)? Hành động này không thể hoàn tác.', 'laca'));
        $confirmAll    = esc_js(__('Bạn chắc chắn muốn gỡ TOÀN BỘ dữ liệu mẫu gồm cả trang, bài viết, menu và khôi phục cấu hình cũ? Hành động này không thể hoàn tác.', 'laca'));
        ?>
        <div class="wrap">
            <h1><?php esc_html_e('Dữ liệu mẫu Gia phả', 'laca'); ?></h1>

            <?php if ($flash !== null): ?>
                <?php
                $noticeClass = $flash['type'] === 'error'
                    ? 'notice-error'
                    : ($flash['type'] === 'info' ? 'notice-info' : 'notice-success');
                ?>
                <div class="notice <?php echo esc_attr($noticeClass); ?> is-dismissible">
                    <p><?php echo esc_html((string) $flash['message']); ?></p>
                </div>
            <?php endif; ?>

            <?php if (!$seeded): ?>
                <div class="card" style="max-width:720px;margin-top:16px;">
                    <h2><?php esc_html_e('Không có dữ liệu mẫu', 'laca'); ?></h2>
                    <p><?php esc_html_e('Không tìm thấy manifest dữ liệu mẫu trên trang này. Hệ thống đang chạy với dữ liệu sạch hoặc dữ liệu thật.', 'laca'); ?></p>
                </div>
            <?php else: ?>
                <div class="card" style="max-width:820px;margin-top:16px;">
                    <h2><?php esc_html_e('Trạng thái dữ liệu mẫu hiện tại', 'laca'); ?></h2>
                    <?php if (!empty($status['seeded_at'])): ?>
                        <p>
                            <?php
                            printf(
                                /* translators: %s: thời điểm nạp dữ liệu mẫu */
                                esc_html__('Thời điểm nạp dữ liệu mẫu: %s', 'laca'),
                                '<code>' . esc_html((string) $status['seeded_at']) . '</code>'
                            );
                            ?>
                        </p>
                    <?php endif; ?>

                    <table class="widefat striped" style="margin-top:12px;">
                        <thead>
                            <tr>
                                <th><?php esc_html_e('Hạng mục', 'laca'); ?></th>
                                <th style="width:140px;text-align:right;"><?php esc_html_e('Số bản ghi', 'laca'); ?></th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach ($labels as $key => $label): ?>
                                <tr>
                                    <td><?php echo esc_html($label); ?></td>
                                    <td style="text-align:right;"><strong><?php echo esc_html((string) (int) ($counts[$key] ?? 0)); ?></strong></td>
                                </tr>
                            <?php endforeach; ?>
                        </tbody>
                    </table>

                    <p class="description" style="margin-top:12px;">
                        <?php esc_html_e('Lưu ý: Thành viên do bạn tự thêm ngoài dữ liệu mẫu vẫn được giữ lại, nhưng các quan hệ nối giữa người đó với thành viên mẫu sẽ bị gỡ khi thành viên mẫu bị xoá.', 'laca'); ?>
                    </p>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;max-width:820px;margin-top:16px;">
                    <div class="card" style="margin:0;">
                        <h2><?php esc_html_e('Gỡ dữ liệu gia phả mẫu (khuyên dùng khi lên thật)', 'laca'); ?></h2>
                        <p><?php esc_html_e('Chỉ gỡ thành viên, quan hệ, thông tin riêng tư, sự kiện, ảnh thư viện và các tài khoản demo-*. Giữ nguyên trang công khai, bài viết, menu, chuyên mục và Theme Options.', 'laca'); ?></p>
                        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" onsubmit="return window.confirm('<?php echo $confirmGiaPha; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>');">
                            <?php wp_nonce_field(self::NONCE_ACTION); ?>
                            <input type="hidden" name="action" value="<?php echo esc_attr(self::ACTION); ?>">
                            <input type="hidden" name="scope" value="<?php echo esc_attr(DemoSeeder::SCOPE_GIAPHA); ?>">
                            <p>
                                <label>
                                    <input type="checkbox" name="confirmed_backup" value="1" required>
                                    <?php esc_html_e('Tôi đã sao lưu cơ sở dữ liệu', 'laca'); ?>
                                </label>
                            </p>
                            <p>
                                <button type="submit" class="button button-primary">
                                    <?php esc_html_e('Gỡ dữ liệu gia phả mẫu', 'laca'); ?>
                                </button>
                            </p>
                        </form>
                    </div>

                    <div class="card" style="margin:0;">
                        <h2><?php esc_html_e('Gỡ toàn bộ dữ liệu mẫu', 'laca'); ?></h2>
                        <p><?php esc_html_e('Gỡ toàn bộ dữ liệu gia phả mẫu lẫn trang công khai, bài viết, menu, chuyên mục mẫu và khôi phục lại cấu hình trước khi nạp dữ liệu mẫu.', 'laca'); ?></p>
                        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" onsubmit="return window.confirm('<?php echo $confirmAll; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>');">
                            <?php wp_nonce_field(self::NONCE_ACTION); ?>
                            <input type="hidden" name="action" value="<?php echo esc_attr(self::ACTION); ?>">
                            <input type="hidden" name="scope" value="<?php echo esc_attr(DemoSeeder::SCOPE_ALL); ?>">
                            <p>
                                <label>
                                    <input type="checkbox" name="confirmed_backup" value="1" required>
                                    <?php esc_html_e('Tôi đã sao lưu cơ sở dữ liệu', 'laca'); ?>
                                </label>
                            </p>
                            <p>
                                <button type="submit" class="button button-secondary" style="color:#b42318;border-color:#b42318;">
                                    <?php esc_html_e('Gỡ toàn bộ dữ liệu mẫu', 'laca'); ?>
                                </button>
                            </p>
                        </form>
                    </div>
                </div>
            <?php endif; ?>
        </div>
        <?php
    }

    /**
     * @param array<string, mixed> $counts
     */
    private static function formatCountsSummary(array $counts): string
    {
        $parts = [];
        foreach ($counts as $k => $v) {
            $n = (int) $v;
            if ($n > 0) {
                $parts[] = $k . '=' . $n;
            }
        }
        return $parts !== [] ? implode(', ', $parts) : '0';
    }

    /**
     * @param array{type: string, message: string} $payload
     */
    private static function setFlash(array $payload): void
    {
        $uid = get_current_user_id();
        set_transient(self::FLASH_PREFIX . $uid, $payload, 60);
    }

    /**
     * @return array{type: string, message: string}|null
     */
    private static function consumeFlash(): ?array
    {
        $uid  = get_current_user_id();
        $data = get_transient(self::FLASH_PREFIX . $uid);
        if (!is_array($data) || empty($data['message'])) {
            return null;
        }
        delete_transient(self::FLASH_PREFIX . $uid);
        return [
            'type'    => (string) ($data['type'] ?? 'info'),
            'message' => (string) $data['message'],
        ];
    }

    private static function redirectBack(): void
    {
        wp_safe_redirect(admin_url('tools.php?page=' . self::SLUG));
        exit;
    }
}
