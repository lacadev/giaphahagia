<?php
/**
 * App shell HTML tối giản cho SPA Gia phả (/gia-pha/*).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Frontend\AppAssets;

if (!defined('ABSPATH')) {
    exit;
}

// Chỉ đánh dấu cache offline cho khách chưa đăng nhập (tránh lưu HTML chứa nonce người đăng nhập).
if (!is_user_logged_in() && PublicAccess::isEnabled() && !headers_sent()) {
    header('X-GP-Offline-Cacheable: 1');
}

$config      = AppAssets::getConfig();
$favicon_uri = dirname(get_stylesheet_directory_uri()) . '/resources/images/favicon/';
$favicon_dir = CHILD_RESOURCES_DIR . 'images' . DIRECTORY_SEPARATOR . 'favicon' . DIRECTORY_SEPARATOR;
?><!doctype html>
<html <?php language_attributes(); ?> data-theme="light">
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <meta name="theme-color" content="#8a1c1c">
    <title><?php echo esc_html(sprintf(/* translators: %s: tên trang web */ __('Gia phả — %s', 'laca'), get_bloginfo('name'))); ?></title>
    <?php if (file_exists($favicon_dir . 'favicon.svg')): ?>
        <link rel="icon" type="image/svg+xml" href="<?php echo esc_url($favicon_uri . 'favicon.svg'); ?>">
    <?php endif; ?>
    <?php if (file_exists($favicon_dir . 'favicon-96x96.png')): ?>
        <link rel="icon" type="image/png" sizes="96x96" href="<?php echo esc_url($favicon_uri . 'favicon-96x96.png'); ?>">
    <?php endif; ?>
    <?php if (file_exists($favicon_dir . 'apple-touch-icon.png')): ?>
        <link rel="apple-touch-icon" sizes="180x180" href="<?php echo esc_url($favicon_uri . 'apple-touch-icon.png'); ?>">
    <?php endif; ?>
    <?php if (file_exists($favicon_dir . 'site.webmanifest')): ?>
        <link rel="manifest" href="<?php echo esc_url($favicon_uri . 'site.webmanifest'); ?>">
    <?php endif; ?>
    <script>(function(){try{var t=localStorage.getItem('vui-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t;var s=parseInt(localStorage.getItem('gp_font_scale')||'100',10);if(s===115||s===130){document.documentElement.style.fontSize=s+'%'}if(localStorage.getItem('gp_high_contrast')==='1'){document.documentElement.classList.add('gp-high-contrast')}}catch(e){}})()</script>
    <?php wp_head(); ?>
</head>
<body class="giapha-app relative font-sans antialiased">
    <div id="giapha-root" data-config="<?php echo esc_attr(wp_json_encode($config)); ?>"></div>
    <noscript>
        <p><?php esc_html_e('Vui lòng bật JavaScript để sử dụng ứng dụng Gia phả.', 'laca'); ?></p>
    </noscript>
    <?php wp_footer(); ?>
</body>
</html>
