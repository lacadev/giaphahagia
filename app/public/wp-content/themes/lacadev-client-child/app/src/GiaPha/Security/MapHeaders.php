<?php
/**
 * Cấu hình HTTP header phục vụ bản đồ & định vị GPS trong child theme (GP-21).
 *
 * - Mở Permissions-Policy `geolocation=(self)` qua filter `laca_permissions_policy` của parent
 *   (chỉ mở geolocation; giữ nguyên microphone/camera).
 * - Khi nhà cung cấp bản đồ thực tế là Google Maps (provider = google và có API key), bổ sung
 *   `https://maps.googleapis.com` và `https://maps.gstatic.com` vào `script-src` và `connect-src`
 *   của header `Content-Security-Policy` tại `send_headers` priority 20 vì parent theme
 *   (`lacadev-client/app/src/Settings/Security/SecurityHeaders.php`) hiện chưa có filter riêng
 *   cho 2 directive này.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Security;

if (!defined('ABSPATH') && PHP_SAPI !== 'cli') {
    exit;
}

final class MapHeaders
{
    /** @var string[] */
    private const GOOGLE_MAP_HOSTS = [
        'https://maps.googleapis.com',
        'https://maps.gstatic.com',
    ];

    public static function register(): void
    {
        add_filter('laca_permissions_policy', [self::class, 'filterPermissionsPolicy']);
        add_action('send_headers', [self::class, 'maybeAugmentCspHeader'], 20);
    }

    /**
     * Cho phép geolocation=(self) trên chính domain này để dùng nút "Lấy vị trí hiện tại" và "Vị trí của tôi".
     *
     * @param array<string, string> $features
     * @return array<string, string>
     */
    public static function filterPermissionsPolicy(array $features): array
    {
        return array_merge($features, ['geolocation' => '(self)']);
    }

    /**
     * Chỉ khi provider thực tế là Google Maps mới bổ sung host Google Maps vào header CSP do parent gửi ở priority 10.
     */
    public static function maybeAugmentCspHeader(): void
    {
        if (is_admin() || headers_sent() || !self::isGoogleProviderActive()) {
            return;
        }

        $cspValue = null;
        foreach (headers_list() as $line) {
            if (preg_match('/^Content-Security-Policy\s*:\s*(.+)$/i', $line, $m) === 1) {
                $cspValue = trim($m[1]);
            }
        }

        if ($cspValue === null || $cspValue === '') {
            return;
        }

        $updated = self::augmentCsp($cspValue);
        if ($updated !== $cspValue) {
            header('Content-Security-Policy: ' . $updated, true);
        }
    }

    /**
     * Hàm thuần chèn host Google Maps vào `script-src` và `connect-src` của chuỗi CSP mà không dựng lại toàn bộ policy.
     */
    public static function augmentCsp(string $csp): string
    {
        $result = trim($csp);
        if ($result === '') {
            return '';
        }

        foreach (['script-src', 'connect-src'] as $directive) {
            $pattern = '/(^|;\s*)(' . preg_quote($directive, '/') . ')(\s+[^;]*)?/i';
            if (preg_match($pattern, $result) === 1) {
                $result = (string) preg_replace_callback(
                    $pattern,
                    static function (array $m): string {
                        $prefix = $m[1];
                        $name   = $m[2];
                        $rest   = $m[3] ?? '';
                        $tokens = preg_split('/\s+/', trim($rest)) ?: [];
                        $lower  = array_map('strtolower', $tokens);

                        $toAdd = [];
                        foreach (self::GOOGLE_MAP_HOSTS as $host) {
                            if (!in_array(strtolower($host), $lower, true)) {
                                $toAdd[] = $host;
                            }
                        }

                        if ($toAdd === []) {
                            return $m[0];
                        }

                        $base = rtrim($rest);
                        return $prefix . $name . $base . ' ' . implode(' ', $toAdd);
                    },
                    $result,
                    1
                );
            } else {
                $result = rtrim($result, " \t\n\r\0\x0B;");
                $result .= '; ' . $directive . " 'self' " . implode(' ', self::GOOGLE_MAP_HOSTS) . ';';
            }
        }

        return $result;
    }

    /**
     * Kiểm tra nhà cung cấp bản đồ thực tế có phải Google Maps không.
     */
    public static function isGoogleProviderActive(): bool
    {
        $getOpt = static function (string $key): string {
            if (function_exists('getOption')) {
                return trim((string) getOption($key));
            }
            if (function_exists('carbon_get_theme_option')) {
                return trim((string) carbon_get_theme_option($key));
            }
            if (function_exists('get_option')) {
                return trim((string) get_option('_' . $key, ''));
            }
            return '';
        };

        $provider = $getOpt('map_provider');
        $apiKey   = sanitize_text_field($getOpt('google_maps_api_key'));

        return $provider === 'google' && $apiKey !== '';
    }
}
