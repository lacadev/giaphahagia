<?php
/**
 * Quản lý quy trình duyệt tài khoản mới qua email & link một lần có chữ ký SHA-256.
 *
 * Ported concept from giapha-os utils/approval*.ts & migrations
 * revoke_approval_link_on_lock / lock_blocks_approval
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use WP_User;

if (!defined('ABSPATH')) {
    exit;
}

final class ApprovalService
{
    public const META_TOKEN_HASH = 'giapha_approval_token_hash';
    public const META_EXPIRES    = 'giapha_approval_expires';
    public const META_USED_AT    = 'giapha_approval_used_at';
    public const QUERY_PARAM     = 'giapha_approve';
    public const NONCE_ACTION    = 'giapha_approve_user';
    public const TOKEN_TTL       = 7 * DAY_IN_SECONDS;

    /**
     * Sinh token ngẫu nhiên 32 byte cho user pending; chỉ lưu SHA-256 hash vào user meta.
     */
    public static function createToken(int $userId): string
    {
        $raw  = bin2hex(random_bytes(32));
        $hash = hash('sha256', $raw);
        $exp  = time() + self::TOKEN_TTL;

        update_user_meta($userId, self::META_TOKEN_HASH, $hash);
        update_user_meta($userId, self::META_EXPIRES, (string) $exp);
        delete_user_meta($userId, self::META_USED_AT);

        return $raw;
    }

    /**
     * Thu hồi link duyệt (gọi khi khoá tài khoản — revoke_approval_link_on_lock).
     */
    public static function revokeToken(int $userId): void
    {
        if ($userId <= 0) {
            return;
        }
        delete_user_meta($userId, self::META_TOKEN_HASH);
        delete_user_meta($userId, self::META_EXPIRES);
    }

    /**
     * Gửi email thông báo cho toàn bộ quản trị viên đang active khi có tài khoản mới chờ duyệt.
     * Bọc switch_to_locale() theo locale của từng admin (quy tắc i18n toàn cục).
     */
    public static function notifyAdmins(int $userId): void
    {
        $target = get_userdata($userId);
        if (!$target instanceof WP_User) {
            return;
        }
        if (AccountStatus::getStatus($userId) !== AccountStatus::STATUS_PENDING) {
            return;
        }

        $admins = self::getActiveAdmins();
        if ($admins === []) {
            return;
        }

        $token      = self::createToken($userId);
        $approveUrl = add_query_arg(self::QUERY_PARAM, $token, home_url('/'));
        $siteName   = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
        $email      = (string) $target->user_email;
        $name       = (string) ($target->display_name ?: $target->user_login);

        foreach ($admins as $admin) {
            if (!is_email($admin->user_email)) {
                continue;
            }

            $adminLocale = get_user_locale($admin);
            $switched    = false;
            if ($adminLocale !== '') {
                $switched = switch_to_locale($adminLocale);
            }

            $subject = sprintf(
                /* translators: 1: tên website, 2: email tài khoản chờ duyệt */
                __('[%1$s] Tài khoản mới chờ duyệt: %2$s', 'laca'),
                $siteName,
                $email
            );

            $body = implode("\n\n", [
                __('Có một tài khoản mới đăng ký và đang chờ quản trị viên phê duyệt để truy cập ứng dụng gia phả:', 'laca'),
                sprintf(
                    /* translators: 1: tên hiển thị, 2: địa chỉ email */
                    __('Họ tên / Tên đăng nhập: %1$s (%2$s)', 'laca'),
                    $name,
                    $email
                ),
                sprintf(
                    /* translators: %s: liên kết xác nhận duyệt tài khoản */
                    __('Mở liên kết sau để xác nhận duyệt tài khoản (hiệu lực 7 ngày, dùng một lần): %s', 'laca'),
                    $approveUrl
                ),
                sprintf(
                    /* translators: %s: đường dẫn trang quản lý người dùng */
                    __('Hoặc quản lý trực tiếp tại: %s', 'laca'),
                    home_url('/gia-pha/dashboard/users')
                ),
            ]);

            wp_mail($admin->user_email, $subject, $body);

            if ($switched) {
                restore_previous_locale();
            }
        }
    }

    /**
     * Xác nhận và duyệt tài khoản từ token (dùng trong POST handler và unit test).
     *
     * @return array{ok: bool, code: string, message: string, user_id?: int}
     */
    public static function approveByToken(string $token, int $actingAdminId): array
    {
        if (!Capabilities::can(Capabilities::CAP_MANAGE, $actingAdminId)) {
            return [
                'ok'      => false,
                'code'    => 'forbidden',
                'message' => __('Bạn không có quyền phê duyệt tài khoản.', 'laca'),
            ];
        }

        $lookup = self::findUserByToken($token);
        if (!$lookup['ok']) {
            return $lookup;
        }

        /** @var WP_User $target */
        $target = $lookup['user'];
        $uid    = (int) $target->ID;

        AccountStatus::setStatus($uid, AccountStatus::STATUS_ACTIVE);
        update_user_meta($uid, self::META_USED_AT, gmdate('Y-m-d\TH:i:s\Z'));
        delete_user_meta($uid, self::META_TOKEN_HASH);
        delete_user_meta($uid, self::META_EXPIRES);

        return [
            'ok'      => true,
            'code'    => 'approved',
            'user_id' => $uid,
            'message' => sprintf(
                /* translators: %s: email tài khoản vừa được duyệt */
                __('Đã phê duyệt tài khoản %s. Người dùng có thể đăng nhập và sử dụng gia phả ngay bây giờ.', 'laca'),
                (string) $target->user_email
            ),
        ];
    }

    /**
     * Handler template_redirect cho /?giapha_approve=<token>.
     * GET chỉ hiện trang xác nhận kèm form POST + nonce (không duyệt ngay ở GET);
     * POST mới thực hiện kích hoạt tài khoản.
     */
    public static function handleApprovalRequest(): void
    {
        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- GET hiển thị form xác nhận có nonce; POST kiểm nonce bên dưới.
        $rawToken = isset($_GET[self::QUERY_PARAM]) ? sanitize_text_field(wp_unslash((string) $_GET[self::QUERY_PARAM])) : '';
        if ($rawToken === '') {
            return;
        }

        nocache_headers();
        header('X-Robots-Tag: noindex, nofollow');

        if (!is_user_logged_in()) {
            $parts      = wp_parse_url(home_url());
            $scheme     = is_array($parts) && isset($parts['scheme']) ? (string) $parts['scheme'] : 'https';
            $host       = is_array($parts) && isset($parts['host']) ? (string) $parts['host'] : '';
            $port       = is_array($parts) && isset($parts['port']) ? ':' . (string) $parts['port'] : '';
            $requestUri = isset($_SERVER['REQUEST_URI']) ? (string) wp_unslash($_SERVER['REQUEST_URI']) : '/';
            $currentUrl = $host !== '' ? "{$scheme}://{$host}{$port}{$requestUri}" : home_url('/');
            wp_safe_redirect(wp_login_url($currentUrl));
            exit;
        }

        if (!Capabilities::can(Capabilities::CAP_MANAGE)) {
            self::renderHtmlPage(
                __('Không có quyền truy cập', 'laca'),
                __('Chỉ quản trị viên đang hoạt động mới có thể phê duyệt tài khoản.', 'laca'),
                403
            );
            exit;
        }

        if (strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST') {
            $nonce = isset($_POST['_wpnonce']) ? sanitize_text_field(wp_unslash((string) $_POST['_wpnonce'])) : '';
            if (!wp_verify_nonce($nonce, self::NONCE_ACTION)) {
                self::renderHtmlPage(
                    __('Phiên xác nhận đã hết hạn', 'laca'),
                    __('Mã bảo mật không hợp lệ hoặc đã hết hạn. Vui lòng tải lại trang và thử lại.', 'laca'),
                    403
                );
                exit;
            }

            $result = self::approveByToken($rawToken, get_current_user_id());
            self::renderHtmlPage(
                $result['ok'] ? __('Đã phê duyệt tài khoản', 'laca') : __('Không thể phê duyệt', 'laca'),
                $result['message'],
                $result['ok'] ? 200 : 400
            );
            exit;
        }

        // GET: kiểm tra token và hiển thị form POST xác nhận
        $lookup = self::findUserByToken($rawToken);
        if (!$lookup['ok']) {
            self::renderHtmlPage(__('Liên kết không còn hiệu lực', 'laca'), $lookup['message'], 400);
            exit;
        }

        /** @var WP_User $target */
        $target   = $lookup['user'];
        $action   = add_query_arg(self::QUERY_PARAM, $rawToken, home_url('/'));
        $nonceFld = wp_nonce_field(self::NONCE_ACTION, '_wpnonce', true, false);
        $summary  = sprintf(
            /* translators: 1: tên hiển thị, 2: địa chỉ email */
            __('Xác nhận kích hoạt tài khoản %1$s (%2$s) truy cập ứng dụng gia phả?', 'laca'),
            (string) ($target->display_name ?: $target->user_login),
            (string) $target->user_email
        );

        $formHtml = '<form method="post" action="' . esc_url($action) . '" style="margin-top:20px;">'
            . $nonceFld
            . '<button type="submit" style="padding:10px 18px;border:0;border-radius:8px;background:#2f6f4e;color:#fff;font-size:15px;font-weight:600;cursor:pointer;">'
            . esc_html__('Xác nhận duyệt tài khoản', 'laca')
            . '</button></form>';

        self::renderHtmlPage(__('Phê duyệt tài khoản mới', 'laca'), $summary, 200, $formHtml);
        exit;
    }

    /**
     * @return array{ok: bool, code: string, message: string, user?: WP_User}
     */
    public static function findUserByToken(string $rawToken): array
    {
        if (!preg_match('/^[0-9a-f]{64}$/i', $rawToken)) {
            return [
                'ok'      => false,
                'code'    => 'invalid',
                'message' => __('Liên kết phê duyệt không hợp lệ hoặc đã được sử dụng.', 'laca'),
            ];
        }

        $hash  = hash('sha256', strtolower($rawToken));
        $users = get_users([
            'meta_key'   => self::META_TOKEN_HASH,
            'meta_value' => $hash,
            'number'     => 1,
        ]);

        if (!is_array($users) || empty($users) || !($users[0] instanceof WP_User)) {
            return [
                'ok'      => false,
                'code'    => 'not_found',
                'message' => __('Liên kết phê duyệt không hợp lệ, đã hết hạn hoặc đã bị thu hồi.', 'laca'),
            ];
        }

        $target = $users[0];
        $uid    = (int) $target->ID;

        $usedAt = (string) get_user_meta($uid, self::META_USED_AT, true);
        if ($usedAt !== '') {
            return [
                'ok'      => false,
                'code'    => 'used',
                'message' => __('Liên kết phê duyệt này đã được sử dụng trước đó.', 'laca'),
            ];
        }

        $expires = (int) get_user_meta($uid, self::META_EXPIRES, true);
        if ($expires <= 0 || $expires < time()) {
            return [
                'ok'      => false,
                'code'    => 'expired',
                'message' => __('Liên kết phê duyệt đã hết hạn. Vui lòng duyệt trực tiếp trong trang Quản lý người dùng.', 'laca'),
            ];
        }

        $status = AccountStatus::getStatus($uid);
        if ($status === AccountStatus::STATUS_LOCKED) {
            // lock_blocks_approval: tài khoản đã bị khoá thì link duyệt không được mở khoá.
            return [
                'ok'      => false,
                'code'    => 'locked',
                'message' => __('Tài khoản này đang bị khoá nên không thể phê duyệt qua liên kết email.', 'laca'),
            ];
        }

        if ($status !== AccountStatus::STATUS_PENDING) {
            return [
                'ok'      => false,
                'code'    => 'already_active',
                'message' => __('Tài khoản này đã được kích hoạt trước đó.', 'laca'),
            ];
        }

        return [
            'ok'      => true,
            'code'    => 'valid',
            'message' => '',
            'user'    => $target,
        ];
    }

    /**
     * @return WP_User[]
     */
    private static function getActiveAdmins(): array
    {
        global $wpdb;
        $capKey   = $wpdb->get_blog_prefix() . 'capabilities';
        $adminIds = $wpdb->get_col(
            $wpdb->prepare(
                "SELECT DISTINCT user_id FROM {$wpdb->usermeta}
                 WHERE meta_key = %s AND (meta_value LIKE %s OR meta_value LIKE %s)",
                $capKey,
                '%"administrator"%',
                '%"' . $wpdb->esc_like(Capabilities::ROLE_ADMIN) . '"%'
            )
        );
        if (!is_array($adminIds) || $adminIds === []) {
            return [];
        }

        $ids = array_values(array_unique(array_map('intval', $adminIds)));
        cache_users($ids);

        $out = [];
        foreach ($ids as $uid) {
            $u = get_userdata($uid);
            if (!$u instanceof WP_User || !AccountStatus::isActive((int) $u->ID)) {
                continue;
            }
            if (!user_can($u, 'manage_options') && !in_array(Capabilities::ROLE_ADMIN, (array) $u->roles, true)) {
                continue;
            }
            $out[] = $u;
        }

        return $out;
    }

    private static function renderHtmlPage(string $title, string $message, int $statusCode, string $extraHtml = ''): void
    {
        status_header($statusCode);
        header('Content-Type: text/html; charset=UTF-8');
        $usersUrl = home_url('/gia-pha/dashboard/users');

        echo '<!doctype html><html ' . get_language_attributes() . '><head><meta charset="utf-8">'
            . '<meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="robots" content="noindex,nofollow">'
            . '<title>' . esc_html($title) . '</title></head>'
            . '<body style="font-family:system-ui,-apple-system,sans-serif;background:#e4e9df;color:#1f291e;margin:0;padding:24px;display:flex;min-height:100vh;align-items:center;justify-content:center;box-sizing:border-box;">'
            . '<main style="background:#f4f6f0;border:1px solid #cbd5c5;border-radius:12px;padding:32px;max-width:480px;width:100%;box-sizing:border-box;">'
            . '<h1 style="margin:0 0 12px;font-size:22px;">' . esc_html($title) . '</h1>'
            . '<p style="margin:0;line-height:1.6;color:#4b5346;">' . esc_html($message) . '</p>'
            . $extraHtml
            . '<p style="margin:24px 0 0;"><a href="' . esc_url($usersUrl) . '" style="color:#2f6f4e;font-weight:600;text-decoration:none;">'
            . esc_html__('Mở trang Quản lý người dùng →', 'laca')
            . '</a></p></main></body></html>';
    }
}
