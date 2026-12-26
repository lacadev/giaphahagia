<?php
/**
 * Lệnh WP-CLI quản lý dữ liệu mẫu gia phả: `wp giapha demo seed|status|remove`.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Demo;

use WP_CLI;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class DemoCommand
{
    /**
     * Nạp bộ dữ liệu mẫu họ Hà (chỉ chạy khi chưa có manifest và bảng gia phả đang trống).
     *
     * ## EXAMPLES
     *
     *     wp giapha demo seed
     *
     * @param array<int, string>   $args
     * @param array<string, mixed> $assocArgs
     */
    public function seed(array $args, array $assocArgs): void
    {
        $result = DemoSeeder::seed();
        if ($result instanceof WP_Error) {
            WP_CLI::error($result->get_error_message());
            return;
        }

        foreach ((array) ($result['warnings'] ?? []) as $warning) {
            WP_CLI::warning((string) $warning);
        }

        $counts = (array) ($result['counts'] ?? []);
        WP_CLI::log('Đã nạp dữ liệu mẫu họ Hà:');
        foreach ($counts as $key => $val) {
            WP_CLI::log(sprintf('  - %-15s: %d', (string) $key, (int) $val));
        }

        $users = (array) ($result['users'] ?? []);
        if ($users !== []) {
            WP_CLI::log('');
            WP_CLI::log('Tài khoản mẫu (mật khẩu CHỈ hiển thị một lần tại đây, không lưu lại):');
            foreach ($users as $u) {
                WP_CLI::log(sprintf(
                    '  - %-15s | %-13s | %-7s | %s',
                    (string) $u['login'],
                    (string) $u['role'],
                    (string) $u['status'],
                    (string) $u['password']
                ));
            }
        }

        WP_CLI::success('Hoàn tất nạp dữ liệu mẫu.');
    }

    /**
     * Kiểm tra trạng thái dữ liệu mẫu hiện có trên site.
     *
     * ## EXAMPLES
     *
     *     wp giapha demo status
     *
     * @param array<int, string>   $args
     * @param array<string, mixed> $assocArgs
     */
    public function status(array $args, array $assocArgs): void
    {
        $status = DemoSeeder::status();
        if (empty($status['seeded'])) {
            WP_CLI::log('Trạng thái dữ liệu mẫu: CHƯA NẠP (không có manifest).');
            foreach ((array) ($status['counts'] ?? []) as $k => $v) {
                WP_CLI::log(sprintf('  - DB %-13s: %d', (string) $k, (int) $v));
            }
            return;
        }

        WP_CLI::log(sprintf('Trạng thái dữ liệu mẫu: ĐÃ NẠP lúc %s', (string) ($status['seeded_at'] ?? '')));
        foreach ((array) ($status['counts'] ?? []) as $k => $v) {
            WP_CLI::log(sprintf('  - %-15s: %d', (string) $k, (int) $v));
        }
    }

    /**
     * Gỡ dữ liệu mẫu đã ghi trong manifest theo phạm vi (mặc định toàn bộ, hoặc chỉ gia phả).
     *
     * ## OPTIONS
     *
     * [--yes]
     * : Xác nhận gỡ dữ liệu mẫu. Bắt buộc phải truyền khi chạy gỡ thật.
     *
     * [--chi-gia-pha]
     * : Chỉ gỡ dữ liệu gia phả mẫu (thành viên, quan hệ, riêng tư, sự kiện, ảnh, tài khoản demo-*); giữ nguyên trang, bài viết, menu, chuyên mục và Theme Options.
     *
     * [--dry-run]
     * : Chỉ đếm và in dự kiến sẽ gỡ gì, không ghi cơ sở dữ liệu hay xoá tệp.
     *
     * ## EXAMPLES
     *
     *     wp giapha demo remove --yes --chi-gia-pha --dry-run
     *     wp giapha demo remove --yes --chi-gia-pha
     *     wp giapha demo remove --yes --dry-run
     *     wp giapha demo remove --yes
     *
     * @param array<int, string>   $args
     * @param array<string, mixed> $assocArgs
     */
    public function remove(array $args, array $assocArgs): void
    {
        $dryRun = !empty($assocArgs['dry-run']);
        $scope  = !empty($assocArgs['chi-gia-pha'])
            ? DemoSeeder::SCOPE_GIAPHA
            : DemoSeeder::SCOPE_ALL;

        if (!$dryRun && empty($assocArgs['yes'])) {
            WP_CLI::error('Vui lòng truyền cờ --yes để xác nhận gỡ bỏ dữ liệu mẫu (hoặc thêm --dry-run để xem trước).');
            return;
        }

        $result = DemoSeeder::remove($scope, $dryRun);
        if ($result instanceof WP_Error) {
            WP_CLI::error($result->get_error_message());
            return;
        }

        if ($dryRun) {
            WP_CLI::log(sprintf('[DRY-RUN] Phạm vi: %s (KHÔNG ghi cơ sở dữ liệu)', $scope));
            WP_CLI::log('Dự kiến sẽ gỡ:');
            foreach ((array) ($result['will_remove'] ?? []) as $k => $v) {
                WP_CLI::log(sprintf('  - %-15s: %d', (string) $k, (int) $v));
            }
            $kept = (array) ($result['kept'] ?? []);
            if ($kept !== []) {
                WP_CLI::log('Giữ lại trên site:');
                foreach ($kept as $k => $v) {
                    WP_CLI::log(sprintf('  - %-15s: %d', (string) $k, (int) $v));
                }
            }
            $customPersons = (int) ($result['persons_kept_custom'] ?? 0);
            if ($customPersons > 0) {
                WP_CLI::log(sprintf('Thành viên ngoài manifest được giữ lại: %d (lưu ý quan hệ nối với người mẫu sẽ bị gỡ).', $customPersons));
            }
            WP_CLI::success('Hoàn tất chạy thử (--dry-run), chưa có thay đổi nào.');
            return;
        }

        WP_CLI::log(sprintf('Đã gỡ bỏ dữ liệu mẫu theo manifest (phạm vi: %s):', $scope));
        foreach ($result as $k => $v) {
            WP_CLI::log(sprintf('  - %-15s: %d', (string) $k, (int) $v));
        }

        if ($scope === DemoSeeder::SCOPE_GIAPHA) {
            WP_CLI::success('Đã gỡ riêng dữ liệu gia phả mẫu, giữ nguyên trang/bài/menu/Theme Options và cập nhật manifest.');
        } else {
            WP_CLI::success('Đã khôi phục cấu hình cũ và xoá manifest dữ liệu mẫu.');
        }
    }

    /**
     * Sinh dữ liệu thử tải lớn (mặc định 2.000 người, 10–12 đời) lưu vào manifest riêng `giapha_scale_manifest`.
     *
     * ## OPTIONS
     *
     * [--so=<count>]
     * : Số thành viên cần sinh (mặc định 2000).
     *
     * @subcommand seed-scale
     * @param array<int, string>   $args
     * @param array<string, mixed> $assocArgs
     */
    public function seed_scale(array $args, array $assocArgs): void
    {
        $so  = isset($assocArgs['so']) ? (int) $assocArgs['so'] : 2000;
        $res = ScaleSeeder::seed($so);
        if ($res instanceof WP_Error) {
            WP_CLI::error($res->get_error_message());
            return;
        }
        WP_CLI::success(sprintf(
            'Đã sinh %d thành viên, %d quan hệ (%d đời) trong %d ms.',
            $res['persons'],
            $res['relationships'],
            $res['generations'],
            $res['elapsed_ms']
        ));
    }

    /**
     * Gỡ đúng dữ liệu thử tải trong `giapha_scale_manifest`.
     *
     * ## OPTIONS
     *
     * [--yes]
     * : Xác nhận gỡ dữ liệu thử tải.
     *
     * @subcommand remove-scale
     * @param array<int, string>   $args
     * @param array<string, mixed> $assocArgs
     */
    public function remove_scale(array $args, array $assocArgs): void
    {
        if (empty($assocArgs['yes'])) {
            WP_CLI::error('Vui lòng truyền cờ --yes để xác nhận gỡ dữ liệu thử tải.');
            return;
        }
        $res = ScaleSeeder::remove();
        if ($res instanceof WP_Error) {
            WP_CLI::error($res->get_error_message());
            return;
        }
        WP_CLI::success(sprintf('Đã gỡ %d thành viên và %d quan hệ thử tải.', $res['persons'], $res['relationships']));
    }
}
