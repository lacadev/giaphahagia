<?php
/**
 * Child Theme Asset Enqueue
 *
 * Parent theme đã enqueue toàn bộ assets chính.
 * File này chỉ nạp CSS/JS riêng của child theme.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Enqueue child theme frontend assets.
 * Chạy SAU parent's app_action_theme_enqueue_assets() nhờ priority cao hơn.
 */
function child_enqueue_frontend_assets()
{
    $child_dir_uri = dirname(get_stylesheet_directory_uri());

    // CSS build từ resources/styles/child.scss → dist/styles/child.css
    $child_dist_css = CHILD_DIST_DIR . 'styles' . DIRECTORY_SEPARATOR . 'child.css';
    if (file_exists($child_dist_css)) {
        wp_enqueue_style(
            'child-dist-css',
            $child_dir_uri . '/dist/styles/child.css',
            ['theme-css-bundle'], // load sau parent CSS
            filemtime($child_dist_css)
        );
    }

    // JS build từ resources/scripts/theme/index.js → dist/child.js
    $child_dist_js = CHILD_DIST_DIR . 'child.js';
    if (file_exists($child_dist_js)) {
        wp_enqueue_script(
            'child-theme-js',
            $child_dir_uri . '/dist/child.js',
            ['theme-js-bundle'], // load sau parent JS
            filemtime($child_dist_js),
            true // in footer
        );
    }
}
add_action('wp_enqueue_scripts', 'child_enqueue_frontend_assets', 20); // priority 20 — sau parent (10)

/**
 * Áp dụng cỡ chữ (100/115/130%) và chế độ tương phản cao từ localStorage TRƯỚC khi trình duyệt vẽ (tránh nháy).
 */
function child_print_a11y_init_script()
{
    if (is_admin()) {
        return;
    }
    echo '<script>(function(){try{var s=parseInt(localStorage.getItem("gp_font_scale")||"100",10);if(s===115||s===130){document.documentElement.style.fontSize=s+"%"}if(localStorage.getItem("gp_high_contrast")==="1"){document.documentElement.classList.add("gp-high-contrast")}}catch(e){}})()</script>' . "\n";
}
add_action('wp_head', 'child_print_a11y_init_script', 1);

/**
 * Enqueue CSS bổ sung cho các form phụ trên wp-login.php (đăng ký, quên mật khẩu, đặt lại mật khẩu).
 * Chạy SAU CSS login của parent (handle: theme-login-css-bundle).
 */
function child_enqueue_login_assets()
{
    $child_dir_uri  = dirname(get_stylesheet_directory_uri());
    $login_css_path = CHILD_DIST_DIR . 'styles' . DIRECTORY_SEPARATOR . 'login-child.css';

    if (file_exists($login_css_path)) {
        $deps = wp_style_is('theme-login-css-bundle', 'registered') ? ['theme-login-css-bundle'] : [];
        wp_enqueue_style(
            'child-login-css',
            $child_dir_uri . '/dist/styles/login-child.css',
            $deps,
            (string) filemtime($login_css_path)
        );
    }
}
add_action('login_enqueue_scripts', 'child_enqueue_login_assets', 20);

/**
 * Enqueue CSS nền chung của child theme vào iframe trình soạn thảo Gutenberg (chỉ trong wp-admin).
 * Không tải ngoài frontend (frontend đã có dist/styles/child.css).
 */
function child_enqueue_editor_block_assets()
{
    if (!is_admin()) {
        return;
    }

    $child_dir_uri   = dirname(get_stylesheet_directory_uri());
    $editor_css_path = CHILD_DIST_DIR . 'styles' . DIRECTORY_SEPARATOR . 'editor-child.css';

    if (file_exists($editor_css_path)) {
        wp_enqueue_style(
            'child-editor-css',
            $child_dir_uri . '/dist/styles/editor-child.css',
            [],
            (string) filemtime($editor_css_path)
        );
    }
}
add_action('enqueue_block_assets', 'child_enqueue_editor_block_assets', 20);

/**
 * Sửa nhãn/placeholder cho form đăng ký (?action=register) chạy SAU script login của parent.
 * Không đụng trang đăng nhập hay trang quên mật khẩu.
 */
function child_login_register_labels_script()
{
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Chỉ đọc tham số action hiển thị của wp-login.php
    $action = isset($_GET['action']) ? sanitize_key(wp_unslash((string) $_GET['action'])) : '';
    if ($action !== 'register') {
        return;
    }

    $strings = [
        'userLabel'        => __('Tên đăng nhập', 'laca'),
        'userPlaceholder'  => __('Ví dụ: nguyenvana', 'laca'),
        'emailLabel'       => __('Email', 'laca'),
        'emailPlaceholder' => __('email@vidu.com', 'laca'),
        'loginLink'        => __('Đăng nhập', 'laca'),
    ];
    ?>
    <script>
    (function () {
        var cfg = <?php echo wp_json_encode($strings); ?>;
        function applyRegisterLabels() {
            if (!document.getElementById('registerform')) {
                return;
            }
            var userLabel = document.querySelector('label[for="user_login"]');
            if (userLabel && cfg.userLabel) {
                if (userLabel.firstChild && userLabel.firstChild.nodeType === 3) {
                    userLabel.firstChild.textContent = cfg.userLabel;
                } else {
                    userLabel.textContent = cfg.userLabel;
                }
            }
            var userInput = document.getElementById('user_login');
            if (userInput && cfg.userPlaceholder) {
                userInput.setAttribute('placeholder', cfg.userPlaceholder);
            }
            var emailLabel = document.querySelector('label[for="user_email"]');
            if (emailLabel && cfg.emailLabel) {
                if (emailLabel.firstChild && emailLabel.firstChild.nodeType === 3) {
                    emailLabel.firstChild.textContent = cfg.emailLabel;
                } else {
                    emailLabel.textContent = cfg.emailLabel;
                }
            }
            var emailInput = document.getElementById('user_email');
            if (emailInput && cfg.emailPlaceholder) {
                emailInput.setAttribute('placeholder', cfg.emailPlaceholder);
            }
            var firstNavLink = document.querySelector('#nav a');
            if (
                firstNavLink &&
                cfg.loginLink &&
                firstNavLink.getAttribute('href') &&
                firstNavLink.getAttribute('href').indexOf('lostpassword') === -1
            ) {
                firstNavLink.textContent = cfg.loginLink;
            }
        }
        function scheduleApply() {
            applyRegisterLabels();
            window.setTimeout(applyRegisterLabels, 0);
        }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', scheduleApply);
        } else {
            scheduleApply();
        }
        window.addEventListener('load', applyRegisterLabels);
    })();
    </script>
    <?php
}
add_action('login_footer', 'child_login_register_labels_script', 999);
