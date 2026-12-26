<?php
/**
 * Child Theme Hooks
 *
 * Đăng ký các actions và filters riêng của child theme.
 * Parent theme hooks vẫn chạy bình thường — chỉ thêm/ghi đè ở đây.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
    exit;
}

// =============================================================================
// HẠ TẦNG BLOCK DÙNG CHUNG (starter)
// =============================================================================

// Helper chế độ khung block (laca_block_layout_class: fluid/boxed/inherit).
require_once CHILD_APP_DIR . 'helpers/layout-mode.php';

// Helper kiểu chữ block: biến CSS cỡ chữ PC/Tablet/Mobile và whitelist thẻ tiêu đề.
require_once CHILD_APP_DIR . 'helpers/block-typography.php';

// Helper quy đổi maxWidth (%) trên PC sang px theo khung chuẩn 1920px.
require_once CHILD_APP_DIR . 'helpers/block-max-width.php';

// Helper render ảnh trong block với srcset, sizes và width/height chuẩn.
require_once CHILD_APP_DIR . 'helpers/block-image-render.php';

// Helper sinh SVG hoa văn trống đồng, hoa sen, dải răng lược & logo ấn triện (dùng chung).
require_once CHILD_APP_DIR . 'helpers/motifs.php';

// Helper PHP dùng chung cho các block giaphahagia-blocks-site (maxWidth, căn lề, liên hệ).
require_once CHILD_APP_DIR . 'helpers/gp-blocks.php';

// Danh sách Google Fonts hỗ trợ tiếng Việt + helper build URL (khớp block-gutenberg/utils/google-fonts-vi.js).
require_once CHILD_APP_DIR . 'helpers/google-fonts-vi.php';

// Gắn 'path' cho style của block custom (block-block-*) để WordPress core tự inline thay vì thêm request <link>.
$laca_inline_block_styles = function () {
    $wp_styles = wp_styles();
    foreach ($wp_styles->registered as $handle => $style) {
        if (strpos($handle, 'block-block-') !== 0 || !is_string($style->src) || $wp_styles->get_data($handle, 'path')) {
            continue;
        }
        $path = str_replace(content_url(), WP_CONTENT_DIR, strtok($style->src, '?'));
        if (is_readable($path)) {
            $wp_styles->add_data($handle, 'path', $path);
        }
    }
};
add_action('wp_enqueue_scripts', $laca_inline_block_styles, 999);
add_action('wp_footer', $laca_inline_block_styles, 0);

// Nâng giới hạn tổng CSS inline của WordPress core lên 100KB để trang nhiều block custom vẫn inline đủ.
add_filter('styles_inline_size_limit', function () {
    return 100000;
});

// =============================================================================
// CHILD HOOKS — thêm hooks riêng của site bên dưới
// =============================================================================

// Breadcrumb: đổi "Home" thành "Trang chủ" và dấu phân cách "/".
add_filter('laca_seo/frontend/breadcrumb/items', function ($crumbs) {
    if (!empty($crumbs[0][0]) && strtolower((string) $crumbs[0][0]) === 'home') {
        $crumbs[0][0] = __('Trang chủ', 'laca');
    }
    return $crumbs;
});

add_filter('laca_seo/frontend/breadcrumb/html', function ($html) {
    return str_replace([' - ', ' &gt; '], ' / ', (string) $html);
});

// Mục "Tin tức" (page_for_posts) chỉ đánh dấu active trên ngữ cảnh blog.
add_filter('wp_nav_menu_objects', function ($sorted_menu_items) {
    $isBlogContext = is_home() || is_category() || is_tag() || is_author() || is_date() || is_singular('post');
    if (!$isBlogContext) {
        $blog_page_id = (int) get_option('page_for_posts');
        if ($blog_page_id > 0) {
            foreach ($sorted_menu_items as $item) {
                if ((int) $item->object_id === $blog_page_id || $item->url === get_permalink($blog_page_id)) {
                    $item->current               = false;
                    $item->current_item_parent   = false;
                    $item->current_item_ancestor = false;
                    $item->classes               = array_diff((array) $item->classes, [
                        'actived-menu',
                        'current-menu-item',
                        'current-menu-parent',
                        'current-menu-ancestor',
                        'current_page_item',
                        'current_page_parent',
                        'current_page_ancestor',
                    ]);
                }
            }
        }
    }
    return $sorted_menu_items;
}, 20);

// Chuyển các stylesheet không chặn render sang tải bất đồng bộ khi đã có Critical CSS.
add_filter('lacadev_async_style_handles', function ($handles) {
    return array_merge((array) $handles, [
        'child-dist-css',
        'wp-block-library',
    ]);
});

// Critical CSS riêng theo loại trang (home / single / page).
add_filter('lacadev_critical_css_path', function ($path, $dist_path) {
    if (is_front_page()) {
        $type = 'home';
    } elseif (is_singular('post')) {
        $type = 'single';
    } else {
        $type = 'page';
    }

    $typed_path = $dist_path . 'styles/critical-' . $type . '.css';
    return file_exists($typed_path) ? $typed_path : $path;
}, 10, 2);

// Preload đúng 2 font cốt lõi (Be Vietnam Pro 400 tiếng Việt và Quicksand 700) từ dist/manifest.json.
add_filter('lacadev_preload_fonts', function ($fonts) {
    $manifestPath = CHILD_DIST_DIR . 'manifest.json';
    if (!is_readable($manifestPath)) {
        return [];
    }

    static $resolved = null;
    if ($resolved !== null) {
        return $resolved;
    }

    $manifest = json_decode((string) file_get_contents($manifestPath), true);
    if (!is_array($manifest)) {
        $resolved = [];
        return $resolved;
    }

    $targets  = ['be-vietnam-pro-400-vietnamese.woff2', 'Quicksand-Bold.woff2'];
    $resolved = [];
    foreach ($targets as $target) {
        foreach ($manifest as $key => $val) {
            if (is_string($val) && str_contains((string) $key, $target)) {
                $resolved[] = ltrim($val, '/');
                break;
            }
        }
    }

    return $resolved;
});

// Không thêm preconnect/dns-prefetch bên ngoài (font đã tự host).
add_filter('lacadev_resource_hints', function () {
    return [];
}, 10, 2);

// Ẩn panel đóng của Core Accordion block trước khi Interactivity API chạy (tránh CLS).
add_action('wp_enqueue_scripts', function () {
    wp_add_inline_style(
        'wp-block-accordion-panel',
        '.wp-block-accordion-heading:has(.wp-block-accordion-heading__toggle[aria-expanded="false"])+.wp-block-accordion-panel{display:none}'
    );
}, 20);

// Chuyển jQuery xuống footer và loại bỏ jquery-migrate ở frontend.
add_action('wp_default_scripts', function ($scripts) {
    if (!is_admin() && !is_customize_preview() && isset($scripts->registered['jquery'])) {
        $jquery = $scripts->registered['jquery'];
        if ($jquery->deps) {
            $jquery->deps = array_diff($jquery->deps, ['jquery-migrate']);
        }
    }
});

add_action('wp_enqueue_scripts', function () {
    if (!is_admin() && !is_customize_preview()) {
        wp_scripts()->add_data('jquery', 'group', 1);
        wp_scripts()->add_data('jquery-core', 'group', 1);
        wp_scripts()->add_data('jquery-migrate', 'group', 1);
        wp_script_add_data('jquery-core', 'strategy', 'defer');
    }
}, 1);

// Dequeue comment-reply khi trang không mở bình luận theo luồng.
add_action('wp_enqueue_scripts', function () {
    if (is_admin() || is_customize_preview()) {
        return;
    }
    if (!is_singular() || !comments_open() || !get_option('thread_comments')) {
        wp_dequeue_script('comment-reply');
    }
}, 99);

// Gỡ script emoji ở frontend nếu parent chưa gỡ (parent chỉ gỡ khi bật tùy chọn Optimize).
add_action('init', function () {
    if (has_action('wp_head', 'print_emoji_detection_script')) {
        remove_action('wp_head', 'print_emoji_detection_script', 7);
    }
    if (has_action('wp_print_styles', 'print_emoji_styles')) {
        remove_action('wp_print_styles', 'print_emoji_styles');
    }
    remove_action('wp_enqueue_scripts', 'wp_enqueue_emoji_styles');
}, 20);

// =============================================================================
// ỨNG DỤNG GIA PHẢ (/gia-pha/*)
// =============================================================================

require_once CHILD_APP_DIR . 'src/GiaPha/autoload.php';
\App\GiaPha\Bootstrap::boot();
