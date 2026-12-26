<?php
/**
 * Lớp chống spam/bot dùng chung cho mọi biểu mẫu khách (GP-08 P3.1, mục 14):
 *  1. Honeypot ẩn phải rỗng
 *  2. Thời gian điền form >= 3 giây (kiểm tra bằng form_token ký HMAC)
 *  3. Google reCAPTCHA v3 qua cấu hình Laca Admin (Laca_Recaptcha::config())
 *  4. Giới hạn tần suất theo ip_hash (SHA-256 + salt, không lưu IP thô)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Security;

use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Services\MediaStorage;
use WP_Error;
use WP_REST_Request;

if (!defined('ABSPATH')) {
    exit;
}

final class GuestGuard
{
    public const MIN_ELAPSED_SECONDS = 3;
    public const MAX_ELAPSED_SECONDS = 7200;

    /**
     * Đọc cấu hình reCAPTCHA từ parent (Laca_Recaptcha::config()) nếu có.
     *
     * @return array{site_key: string, secret_key: string, score: float, configured: bool}
     */
    public static function getRecaptchaConfig(): array
    {
        if (class_exists('Laca_Recaptcha') && method_exists('Laca_Recaptcha', 'config')) {
            $cfg       = \Laca_Recaptcha::config();
            $siteKey   = trim((string) ($cfg['site_key'] ?? ''));
            $secretKey = trim((string) ($cfg['secret_key'] ?? ''));
            $score     = isset($cfg['score']) && is_numeric($cfg['score']) ? (float) $cfg['score'] : 0.5;
            return [
                'site_key'   => $siteKey,
                'secret_key' => $secretKey,
                'score'      => max(0.0, min(1.0, $score)),
                'configured' => $siteKey !== '' && $secretKey !== '',
            ];
        }

        return [
            'site_key'   => '',
            'secret_key' => '',
            'score'      => 0.5,
            'configured' => false,
        ];
    }

    public static function isRecaptchaConfigured(): bool
    {
        return self::getRecaptchaConfig()['configured'];
    }

    /**
     * Nạp script Google reCAPTCHA v3 chỉ khi trang thật sự có form khách và đã có khoá.
     */
    public static function enqueueRecaptchaIfConfigured(): void
    {
        $cfg = self::getRecaptchaConfig();
        if (!$cfg['configured']) {
            return;
        }
        if (class_exists('Laca_Recaptcha') && method_exists('Laca_Recaptcha', 'enqueue')) {
            \Laca_Recaptcha::enqueue();
        }
    }

    /**
     * Sinh token thời gian ký HMAC cho form khách (`<ts>.<sig>`).
     */
    public static function issueFormToken(string $action, ?int $timestamp = null): string
    {
        $ts  = $timestamp ?? time();
        $act = sanitize_key($action);
        $sig = hash_hmac('sha256', "{$act}|{$ts}", MediaStorage::getSecret());
        return "{$ts}.{$sig}";
    }

    /**
     * Chuẩn hoá IP trước khi băm: IPv6 lấy tiền tố /64 (R12) để tránh xoay 64 bit sau vượt rate limit.
     */
    public static function normalizeIpForHash(string $ip): string
    {
        $trimmed = trim($ip);
        if ($trimmed !== '' && filter_var($trimmed, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            $packed = @inet_pton($trimmed);
            if ($packed !== false && strlen($packed) === 16) {
                $masked = substr($packed, 0, 8) . str_repeat("\0", 8);
                $text   = @inet_ntop($masked);
                if (is_string($text) && $text !== '') {
                    return $text . '/64';
                }
            }
        }
        return $trimmed;
    }

    /**
     * Băm địa chỉ IP kèm salt (64 ký tự hex, không bao giờ lưu IP thô).
     */
    public static function getIpHash(): string
    {
        $ip = '';
        if (class_exists(\App\Helpers\ClientIp::class)) {
            $ip = (string) \App\Helpers\ClientIp::get();
        } elseif (!empty($_SERVER['REMOTE_ADDR'])) {
            $ip = (string) $_SERVER['REMOTE_ADDR'];
        }
        $normalized = self::normalizeIpForHash($ip);
        $salt       = defined('AUTH_SALT') ? (string) AUTH_SALT : MediaStorage::getSecret();
        return hash('sha256', $normalized . '|' . $salt);
    }

    /**
     * Kiểm tra đầy đủ 4 lớp chống spam cho 1 request REST công khai.
     *
     * @param array<string, mixed> $options
     *   - rate_bucket: 'submissions'|'photos'|'reminder'
     *   - rate_weight: int (mặc định 1; ảnh dùng số ảnh tải lên)
     *   - skip_recaptcha_for_test: bool (chỉ nội bộ PHP test, không bao giờ bật từ REST)
     * @return array{ip_hash: string, captcha_score: ?float}|WP_Error
     */
    public static function verify(string $action, WP_REST_Request $request, array $options = [])
    {
        $act = sanitize_key($action);

        // 1. Honeypot
        $hp1 = trim((string) ($request->get_param('hp_website') ?? ''));
        $hp2 = trim((string) ($request->get_param('laca_hp_email') ?? ''));
        if ($hp1 !== '' || $hp2 !== '') {
            return new WP_Error(
                'giapha_spam',
                __('Yêu cầu không hợp lệ. Vui lòng thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        // 2. Thời gian điền form (>= 3s, <= 2h) qua form_token ký HMAC
        $formToken = trim((string) ($request->get_param('form_token') ?? ''));
        $timeCheck = self::verifyFormToken($act, $formToken);
        if ($timeCheck instanceof WP_Error) {
            return $timeCheck;
        }

        // 3. Giới hạn tần suất theo ip_hash
        $ipHash     = self::getIpHash();
        $bucket     = (string) ($options['rate_bucket'] ?? 'submissions');
        $weight     = max(1, (int) ($options['rate_weight'] ?? 1));
        $rateResult = self::checkAndConsumeRateLimit($ipHash, $bucket, $weight);
        if ($rateResult instanceof WP_Error) {
            return $rateResult;
        }

        // 4. Google reCAPTCHA v3 (chỉ kiểm khi admin đã cấu hình Site Key + Secret Key)
        $captchaScore = null;
        $cfg          = self::getRecaptchaConfig();
        if ($cfg['configured'] && empty($options['skip_recaptcha_for_test'])) {
            $token = trim((string) ($request->get_param('recaptcha_token') ?? $request->get_param('laca_recaptcha_response') ?? ''));
            $score = self::verifyRecaptchaToken($token, $act, $cfg);
            if ($score instanceof WP_Error) {
                return $score;
            }
            $captchaScore = $score;
        }

        return [
            'ip_hash'       => $ipHash,
            'captcha_score' => $captchaScore,
        ];
    }

    /**
     * @return true|WP_Error
     */
    public static function verifyFormToken(string $action, string $token)
    {
        if ($token === '' || strpos($token, '.') === false) {
            return new WP_Error(
                'giapha_form_token',
                __('Phiên biểu mẫu không hợp lệ. Vui lòng tải lại trang và thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        [$tsRaw, $sig] = explode('.', $token, 2);
        if (!ctype_digit($tsRaw) || $sig === '') {
            return new WP_Error(
                'giapha_form_token',
                __('Phiên biểu mẫu không hợp lệ. Vui lòng tải lại trang và thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        $ts       = (int) $tsRaw;
        $expected = hash_hmac('sha256', sanitize_key($action) . '|' . $ts, MediaStorage::getSecret());
        if (!hash_equals($expected, $sig)) {
            return new WP_Error(
                'giapha_form_token',
                __('Mã xác thực biểu mẫu không khớp. Vui lòng tải lại trang.', 'laca'),
                ['status' => 400]
            );
        }

        $elapsed = time() - $ts;
        if ($elapsed < self::MIN_ELAPSED_SECONDS) {
            return new WP_Error(
                'giapha_too_fast',
                __('Bạn gửi biểu mẫu quá nhanh. Vui lòng kiểm tra lại thông tin rồi thử lại.', 'laca'),
                ['status' => 400]
            );
        }
        if ($elapsed > self::MAX_ELAPSED_SECONDS) {
            return new WP_Error(
                'giapha_form_expired',
                __('Phiên biểu mẫu đã hết hạn. Vui lòng tải lại trang rồi gửi lại.', 'laca'),
                ['status' => 400]
            );
        }

        return true;
    }

    /**
     * Bộ đếm giới hạn tần suất nguyên tử (R12):
     * - Dùng `wp_cache_add` / `wp_cache_incr` khi bật persistent object cache.
     * - Dùng 1 câu SQL nguyên tử `INSERT ... ON DUPLICATE KEY UPDATE` trên `wp_options` (autoload='no') khi chạy DB thuần.
     *
     * @return true|WP_Error
     */
    public static function checkAndConsumeRateLimit(string $ipHash, string $bucket, int $weight = 1)
    {
        $settings = SettingsRepository::get();
        if ($bucket === 'photos') {
            $limit  = (int) ($settings['rate_limit_photos_per_day'] ?? 30);
            $window = DAY_IN_SECONDS;
        } else {
            $limit  = (int) ($settings['rate_limit_submissions_per_hour'] ?? 5);
            $window = HOUR_IN_SECONDS;
        }

        $key = 'gp_rl_' . sanitize_key($bucket) . '_' . substr($ipHash, 0, 24);
        $now = time();

        if (function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache()) {
            wp_cache_add($key, 0, 'giapha_rl', $window);
            $newVal = (int) wp_cache_incr($key, $weight, 'giapha_rl');
            if ($newVal > $limit) {
                return new WP_Error(
                    'giapha_rate_limited',
                    __('Bạn đã gửi quá số lượt cho phép trong khung thời gian hiện tại. Vui lòng thử lại sau.', 'laca'),
                    ['status' => 429]
                );
            }
            return true;
        }

        global $wpdb;
        $optName = '_gp_rl_' . sanitize_key($bucket) . '_' . substr($ipHash, 0, 24);
        $exp     = $now + $window;
        $initVal = $exp . ':' . $weight;

        $wpdb->query(
            $wpdb->prepare(
                "INSERT INTO {$wpdb->options} (option_name, option_value, autoload)
                 VALUES (%s, %s, 'no')
                 ON DUPLICATE KEY UPDATE option_value = IF(
                     CAST(SUBSTRING_INDEX(option_value, ':', 1) AS UNSIGNED) <= %d,
                     %s,
                     CONCAT(SUBSTRING_INDEX(option_value, ':', 1), ':', CAST(SUBSTRING_INDEX(option_value, ':', -1) AS UNSIGNED) + %d)
                 )",
                $optName,
                $initVal,
                $now,
                $initVal,
                $weight
            )
        );

        $raw   = (string) $wpdb->get_var($wpdb->prepare("SELECT option_value FROM {$wpdb->options} WHERE option_name = %s LIMIT 1", $optName));
        $parts = explode(':', $raw, 2);
        $count = isset($parts[1]) ? (int) $parts[1] : $weight;

        if ($count > $limit) {
            return new WP_Error(
                'giapha_rate_limited',
                __('Bạn đã gửi quá số lượt cho phép trong khung thời gian hiện tại. Vui lòng thử lại sau.', 'laca'),
                ['status' => 429]
            );
        }

        return true;
    }

    /**
     * Xoá bộ đếm rate limit của IP hiện tại (dùng trong test tự động).
     */
    public static function resetRateLimitForCurrentIp(string $bucket): void
    {
        $suffix  = sanitize_key($bucket) . '_' . substr(self::getIpHash(), 0, 24);
        $key     = 'gp_rl_' . $suffix;
        $optName = '_gp_rl_' . $suffix;
        delete_transient($key);
        wp_cache_delete($key, 'giapha_rl');
        global $wpdb;
        $wpdb->delete($wpdb->options, ['option_name' => $optName], ['%s']);
    }

    /**
     * @param array{site_key: string, secret_key: string, score: float, configured: bool} $cfg
     * @return float|WP_Error
     */
    private static function verifyRecaptchaToken(string $token, string $expectedAction, array $cfg)
    {
        if ($token === '') {
            return new WP_Error(
                'giapha_recaptcha_missing',
                __('Thiếu mã xác thực reCAPTCHA. Vui lòng tải lại trang và thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        $remoteIp = class_exists(\App\Helpers\ClientIp::class)
            ? (string) \App\Helpers\ClientIp::get()
            : (string) ($_SERVER['REMOTE_ADDR'] ?? '');

        $response = wp_remote_post('https://www.google.com/recaptcha/api/siteverify', [
            'timeout' => 10,
            'body'    => [
                'secret'   => $cfg['secret_key'],
                'response' => $token,
                'remoteip' => $remoteIp,
            ],
        ]);

        if (is_wp_error($response)) {
            return new WP_Error(
                'giapha_recaptcha_network',
                __('Không thể kết nối máy chủ xác thực reCAPTCHA. Vui lòng thử lại sau.', 'laca'),
                ['status' => 502]
            );
        }

        $decoded = json_decode((string) wp_remote_retrieve_body($response), true);
        if (!is_array($decoded) || empty($decoded['success'])) {
            return new WP_Error(
                'giapha_recaptcha_failed',
                __('Xác thực reCAPTCHA thất bại. Vui lòng thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        $score = isset($decoded['score']) && is_numeric($decoded['score']) ? (float) $decoded['score'] : 0.0;
        if ($score < $cfg['score']) {
            return new WP_Error(
                'giapha_recaptcha_low_score',
                __('Hệ thống nghi ngờ gửi tự động. Vui lòng tải lại trang và thử lại.', 'laca'),
                ['status' => 400]
            );
        }

        $respAction = isset($decoded['action']) ? (string) $decoded['action'] : '';
        if ($expectedAction !== '' && $respAction !== '' && $respAction !== $expectedAction) {
            return new WP_Error(
                'giapha_recaptcha_action',
                __('Phiên xác thực reCAPTCHA không khớp hành động.', 'laca'),
                ['status' => 400]
            );
        }

        $expectedHost = strtolower((string) wp_parse_url(home_url('/'), PHP_URL_HOST));
        $respHost     = strtolower((string) ($decoded['hostname'] ?? ''));
        if ($expectedHost !== '' && $respHost !== '' && $respHost !== $expectedHost) {
            return new WP_Error(
                'giapha_recaptcha_host',
                __('Phiên xác thực reCAPTCHA không khớp tên miền.', 'laca'),
                ['status' => 400]
            );
        }

        return round($score, 2);
    }
}
