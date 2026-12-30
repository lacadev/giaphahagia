<?php
/**
 * Quản lý tài nguyên CSS/JS cho SPA Gia phả, tách biệt hoàn toàn khỏi CSS/JS của theme.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Frontend;

use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Services\GeoParse;
use ReflectionFunction;
use Throwable;

if (!defined('ABSPATH')) {
    exit;
}

final class AppAssets
{
    public const HANDLE = 'giapha-app';

    /**
     * Gỡ các hook wp_head / wp_footer của parent theme có thể chèn CSS critical,
     * preload theme hoặc Service Worker trên route /gia-pha/*.
     */
    public static function stripThemeHooks(): void
    {
        remove_action('wp_footer', ['ThemePerformance', 'register_service_worker']);
        remove_action('wp_footer', ['ThemePerformance', 'add_performance_monitoring']);
        remove_action('wp_head', 'print_emoji_detection_script', 7);
        remove_action('wp_print_styles', 'print_emoji_styles');
        remove_action('wp_enqueue_scripts', 'wp_enqueue_emoji_styles');
        remove_action('wp_enqueue_scripts', 'wp_enqueue_global_styles');
        remove_action('wp_footer', 'wp_enqueue_global_styles', 1);
        remove_action('wp_enqueue_scripts', 'wp_enqueue_classic_theme_styles');
        remove_action('wp_body_open', 'wp_global_styles_render_svg_filters');

        self::removeAnonymousHookByFile('wp_head', 1, 'lacadev-client/theme/setup/assets.php');
        self::removeAnonymousHookByFile('wp_head', 10, 'lacadev-client/theme/setup/seo.php');
    }

    /**
     * Dequeue toàn bộ style/script của theme & block, chỉ nạp bundle dist/giapha/*.
     */
    public static function enqueue(): void
    {
        if (!AppRoute::isAppRequest()) {
            return;
        }

        $wpStyles = wp_styles();
        foreach ((array) $wpStyles->queue as $handle) {
            wp_dequeue_style($handle);
        }

        $wpScripts = wp_scripts();
        foreach ((array) $wpScripts->queue as $handle) {
            wp_dequeue_script($handle);
        }

        $distDir = CHILD_DIST_DIR . 'giapha' . DIRECTORY_SEPARATOR;
        $distUri = dirname(get_stylesheet_directory_uri()) . '/dist/giapha/';

        $cssPath = $distDir . 'app.css';
        if (is_readable($cssPath)) {
            wp_enqueue_style(
                self::HANDLE,
                $distUri . 'app.css',
                [],
                (string) filemtime($cssPath)
            );
        }

        $jsPath    = $distDir . 'app.js';
        $assetPath = $distDir . 'app.asset.php';
        $deps      = [];
        $version   = is_readable($jsPath) ? (string) filemtime($jsPath) : '1';

        if (is_readable($assetPath)) {
            $asset = require $assetPath;
            if (is_array($asset) && !empty($asset['dependencies']) && is_array($asset['dependencies'])) {
                $deps = $asset['dependencies'];
            }
        }

        if (is_readable($jsPath)) {
            wp_enqueue_script(
                self::HANDLE,
                $distUri . 'app.js',
                $deps,
                $version,
                [
                    'in_footer' => true,
                    'strategy'  => 'defer',
                ]
            );
        }
    }

    /**
     * Cấu hình không nhạy cảm truyền cho SPA qua thuộc tính data-config trên #giapha-root.
     *
     * @return array<string, mixed>
     */
    public static function getConfig(): array
    {
        $basePath = (string) wp_parse_url(home_url('/gia-pha'), PHP_URL_PATH);
        $basePath = '/' . trim($basePath, '/');
        if ($basePath === '/') {
            $basePath = '/gia-pha';
        }

        $jsPath    = CHILD_DIST_DIR . 'giapha' . DIRECTORY_SEPARATOR . 'app.js';
        $version   = is_readable($jsPath) ? (string) filemtime($jsPath) : '0';
        $assetsUrl = dirname(get_stylesheet_directory_uri()) . '/dist/giapha/public/';

        $getOpt = static function (string $key): string {
            if (function_exists('getOption')) {
                return trim((string) getOption($key));
            }
            if (function_exists('carbon_get_theme_option')) {
                return trim((string) carbon_get_theme_option($key));
            }
            return '';
        };

        $contactEmail = $getOpt('email');
        $contactPhone = $getOpt('phone_number');
        $registerUrl  = (bool) get_option('users_can_register')
            ? esc_url_raw(wp_registration_url())
            : '';

        $rawMapProvider = sanitize_text_field($getOpt('map_provider'));
        $googleMapsKey  = sanitize_text_field($getOpt('google_maps_api_key'));
        $mapProvider    = ($rawMapProvider === 'google' && $googleMapsKey !== '') ? 'google' : 'osm';
        $hallCoords     = GeoParse::parse($getOpt('ancestral_hall_location'));
        $hallName       = sanitize_text_field($getOpt('ancestral_hall_name'));
        if ($hallName === '') {
            $hallName = __('Nhà thờ họ', 'laca');
        }
        $hallConfig = $hallCoords !== null ? [
            'name'    => $hallName,
            'address' => sanitize_text_field($getOpt('address')),
            'hours'   => sanitize_text_field($getOpt('hour_working')),
            'phone'   => sanitize_text_field($contactPhone),
            'lat'     => $hallCoords['lat'],
            'lng'     => $hallCoords['lng'],
        ] : null;

        return [
            'restUrl'      => esc_url_raw(rest_url('giapha/v1/')),
            'nonce'        => wp_create_nonce('wp_rest'),
            'ajaxUrl'      => esc_url_raw(admin_url('admin-ajax.php')),
            'basePath'     => $basePath,
            'homeUrl'      => esc_url_raw(home_url('/')),
            'loginUrl'     => esc_url_raw(wp_login_url()),
            'logoutUrl'    => esc_url_raw(wp_logout_url(home_url('/'))),
            'registerUrl'  => $registerUrl,
            'assetsUrl'    => esc_url_raw($assetsUrl),
            'siteName'     => (string) get_bloginfo('name'),
            'contactEmail' => $contactEmail,
            'contactPhone' => $contactPhone,
            'isLoggedIn'   => is_user_logged_in(),
            'publicView'   => PublicAccess::isEnabled(),
            'locale'       => 'vi',
            'version'      => $version,
            'map'          => [
                'provider'  => $mapProvider,
                'googleKey' => $mapProvider === 'google' ? $googleMapsKey : '',
                'hall'      => $hallConfig,
            ],
        ];
    }

    /**
     * Gỡ closure ẩn danh trên một hook cụ thể theo đuôi đường dẫn file nguồn.
     */
    private static function removeAnonymousHookByFile(string $hookName, int $priority, string $fileSuffix): void
    {
        global $wp_filter;

        if (!isset($wp_filter[$hookName]) || !isset($wp_filter[$hookName]->callbacks[$priority])) {
            return;
        }

        $normalizedSuffix = str_replace('\\', '/', $fileSuffix);

        foreach ($wp_filter[$hookName]->callbacks[$priority] as $key => $callback) {
            $fn = $callback['function'] ?? null;
            if (!($fn instanceof \Closure)) {
                continue;
            }
            try {
                $ref      = new ReflectionFunction($fn);
                $fileName = str_replace('\\', '/', (string) $ref->getFileName());
                if ($fileName !== '' && substr($fileName, -strlen($normalizedSuffix)) === $normalizedSuffix) {
                    unset($wp_filter[$hookName]->callbacks[$priority][$key]);
                }
            } catch (Throwable $e) {
                continue;
            }
        }
    }
}
