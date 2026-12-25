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
