<?php
/**
 * Menu quản trị cấp 1 "Gia phả" trong wp-admin (GP-09 R3):
 * - Thư viện ảnh (quản lý album, thêm/sửa/sắp xếp/đổi bìa/chuyển/xoá ảnh, quản lý phân loại)
 * - Ảnh chờ duyệt (badge số album chờ, duyệt/bỏ từng ảnh/từ chối)
 * - Mở ứng dụng gia phả (/gia-pha/)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Admin;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\SettingsRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class GiaPhaAdminMenu
{
    public const SLUG_GALLERY = 'giapha-gallery';
    public const SLUG_PENDING = 'giapha-gallery-pending';

    private static string $hookGallery = '';
    private static string $hookPending = '';

    public static function register(): void
    {
        if (!is_admin()) {
            return;
        }
        add_action('admin_menu', [self::class, 'addMenus']);
        add_action('admin_enqueue_scripts', [self::class, 'enqueueAssets']);
    }

    public static function addMenus(): void
    {
        $pendingCount = GalleryAlbumRepository::countAllPendingGroups();
        $badgeHtml    = $pendingCount > 0
            ? sprintf(
                ' <span class="awaiting-mod count-%1$d"><span class="pending-count" aria-hidden="true">%1$d</span><span class="screen-reader-text">%2$s</span></span>',
                $pendingCount,
                esc_html(
                    sprintf(
                        /* translators: %d: số album ảnh đang chờ duyệt */
                        _n('%d album chờ duyệt', '%d album chờ duyệt', $pendingCount, 'laca'),
                        $pendingCount
                    )
                )
            )
            : '';

        $topLabel = __('Gia phả', 'laca') . $badgeHtml;

        self::$hookGallery = (string) add_menu_page(
            __('Thư viện ảnh dòng họ', 'laca'),
            $topLabel,
            Capabilities::CAP_MANAGE,
            self::SLUG_GALLERY,
            [self::class, 'renderAlbumsPage'],
            'dashicons-groups',
            26
        );

        add_submenu_page(
            self::SLUG_GALLERY,
            __('Thư viện ảnh dòng họ', 'laca'),
            __('Thư viện ảnh', 'laca'),
            Capabilities::CAP_MANAGE,
            self::SLUG_GALLERY,
            [self::class, 'renderAlbumsPage']
        );

        self::$hookPending = (string) add_submenu_page(
            self::SLUG_GALLERY,
            __('Ảnh chờ duyệt', 'laca'),
            __('Ảnh chờ duyệt', 'laca') . $badgeHtml,
            Capabilities::CAP_MANAGE,
            self::SLUG_PENDING,
            [self::class, 'renderPendingPage']
        );

        global $submenu;
        if (isset($submenu[self::SLUG_GALLERY]) && is_array($submenu[self::SLUG_GALLERY])) {
            $submenu[self::SLUG_GALLERY][] = [
                __('Mở ứng dụng gia phả', 'laca') . ' ↗',
                Capabilities::CAP_MANAGE,
                home_url('/gia-pha/'),
            ];
        }
    }

    public static function enqueueAssets(string $hookSuffix): void
    {
        $isGallery = ($hookSuffix !== '' && $hookSuffix === self::$hookGallery);
        $isPending = ($hookSuffix !== '' && $hookSuffix === self::$hookPending);
        if (!$isGallery && !$isPending) {
            return;
        }
        if (!Capabilities::can(Capabilities::CAP_MANAGE)) {
            return;
        }

        $themeRoot = dirname(get_stylesheet_directory());
        $distDir   = defined('CHILD_DIST_DIR')
            ? CHILD_DIST_DIR . 'admin-gallery' . DIRECTORY_SEPARATOR
            : $themeRoot . '/dist/admin-gallery/';
        $distUri   = dirname(get_stylesheet_directory_uri()) . '/dist/admin-gallery/';
        $assetFile = $distDir . 'index.asset.php';
        $scriptUri = $distUri . 'index.js';
        $stylePath = $distDir . 'index.css';
        $styleUri  = $distUri . 'index.css';

        $asset = file_exists($assetFile) ? require $assetFile : [
            'dependencies' => ['wp-element', 'wp-components', 'wp-api-fetch', 'wp-i18n'],
            'version'      => '1.0.0',
        ];

        $deps    = is_array($asset['dependencies'] ?? null) ? $asset['dependencies'] : [];
        $version = is_string($asset['version'] ?? null) ? $asset['version'] : '1.0.0';

        wp_enqueue_style('wp-components');
        if (file_exists($stylePath)) {
            wp_enqueue_style('giapha-admin-gallery', $styleUri, ['wp-components'], $version);
        }

        wp_enqueue_script('giapha-admin-gallery', $scriptUri, $deps, $version, true);

        if (function_exists('wp_set_script_translations')) {
            wp_set_script_translations('giapha-admin-gallery', 'laca', $themeRoot . '/theme/languages');
        }

        $settings         = SettingsRepository::get();
        $publicGalleryUrl = home_url('/thu-vien-anh/');
        $galleryPage      = get_page_by_path('thu-vien-anh');
        if ($galleryPage instanceof \WP_Post) {
            $perm = get_permalink($galleryPage);
            if (is_string($perm) && $perm !== '') {
                $publicGalleryUrl = $perm;
            }
        }

        wp_localize_script('giapha-admin-gallery', 'giaphaAdminGallery', [
            'mode'             => $isPending ? 'pending' : 'albums',
            'restRoot'         => esc_url_raw(rest_url('giapha/v1')),
            'nonce'            => wp_create_nonce('wp_rest'),
            'albumsUrl'        => admin_url('admin.php?page=' . self::SLUG_GALLERY),
            'pendingUrl'       => admin_url('admin.php?page=' . self::SLUG_PENDING),
            'spaUrl'           => home_url('/gia-pha/'),
            'spaPendingUrl'    => home_url('/gia-pha/dashboard/cho-duyet?tab=photos'),
            'publicGalleryUrl' => $publicGalleryUrl,
            'categories'       => $settings['gallery_categories'],
            'ttlDays'          => (int) ($settings['gallery_pending_ttl_days'] ?? 14),
            'pendingCount'     => GalleryAlbumRepository::countAllPendingGroups(),
        ]);
    }

    public static function renderAlbumsPage(): void
    {
        if (!Capabilities::can(Capabilities::CAP_MANAGE)) {
            wp_die(esc_html__('Bạn không có quyền truy cập trang quản lý thư viện ảnh.', 'laca'), 403);
        }
        echo '<div class="wrap giapha-admin-gallery-wrap"><div id="giapha-admin-gallery-root"></div></div>';
    }

    public static function renderPendingPage(): void
    {
        if (!Capabilities::can(Capabilities::CAP_MANAGE)) {
            wp_die(esc_html__('Bạn không có quyền duyệt ảnh thư viện.', 'laca'), 403);
        }
        echo '<div class="wrap giapha-admin-gallery-wrap"><div id="giapha-admin-gallery-root"></div></div>';
    }
}
