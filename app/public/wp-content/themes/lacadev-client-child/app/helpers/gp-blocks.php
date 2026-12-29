<?php
/**
 * Helper PHP dùng chung cho các block thuộc bucket giaphahagia-blocks-site.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('laca_gp_align_margin_css')) {
    /**
     * Quy đổi contentAlign ('left'|'center'|'right') sang giá trị margin-inline.
     */
    function laca_gp_align_margin_css(string $align): string
    {
        if ($align === 'left') {
            return '0 auto 0 0';
        }
        if ($align === 'right') {
            return '0 0 0 auto';
        }
        return '0 auto';
    }
}

if (!function_exists('laca_gp_block_maxwidth_style')) {
    /**
     * Sinh chuỗi inline style `--mw-*` và `--align-margin-*` cho div `.gp-block__maxwidth`.
     *
     * @param array<string, mixed> $attributes
     */
    function laca_gp_block_maxwidth_style(array $attributes): string
    {
        $mwPc     = isset($attributes['maxWidth']) ? max(20, min(100, (int) $attributes['maxWidth'])) : 100;
        $mwTablet = isset($attributes['maxWidthTablet']) ? max(20, min(100, (int) $attributes['maxWidthTablet'])) : 100;
        $mwMobile = isset($attributes['maxWidthMobile']) ? max(20, min(100, (int) $attributes['maxWidthMobile'])) : 100;

        $alignPc     = sanitize_key((string) ($attributes['contentAlign'] ?? 'center'));
        $alignTablet = sanitize_key((string) ($attributes['contentAlignTablet'] ?? 'center'));
        $alignMobile = sanitize_key((string) ($attributes['contentAlignMobile'] ?? 'center'));

        $mwPcCss = (function_exists('laca_mw_pc_value') && !is_admin() && !wp_is_json_request())
            ? laca_mw_pc_value((float) $mwPc)
            : $mwPc . '%';

        return sprintf(
            '--mw-pc:%s;--mw-tablet:%d%%;--mw-mobile:%d%%;--align-margin-pc:%s;--align-margin-tablet:%s;--align-margin-mobile:%s;',
            $mwPcCss,
            $mwTablet,
            $mwMobile,
            laca_gp_align_margin_css($alignPc),
            laca_gp_align_margin_css($alignTablet),
            laca_gp_align_margin_css($alignMobile)
        );
    }
}

if (!function_exists('laca_gp_render_contact_body')) {
    /**
     * Render chung phần thân trang Liên hệ (thẻ thông tin ban liên lạc + bản đồ + form).
     * Dùng chung cho cả block `lacadev/gp-contact` lẫn `template-contact.php` (không lặp markup).
     *
     * @param array<string, mixed> $args
     */
    function laca_gp_render_contact_body(array $args = []): string
    {
        $infoTitle = trim((string) ($args['infoTitle'] ?? ''));
        if ($infoTitle === '') {
            $infoTitle = __('Thông tin ban liên lạc', 'laca');
        }
        $showMap  = array_key_exists('showMap', $args) ? (bool) $args['showMap'] : true;
        $showForm = array_key_exists('showForm', $args) ? (bool) $args['showForm'] : true;

        $getOpt = static function (string $key): mixed {
            return function_exists('getOption')
                ? getOption($key)
                : (function_exists('carbon_get_theme_option') ? carbon_get_theme_option($key) : '');
        };

        $hall_name    = trim((string) $getOpt('ancestral_hall_name'));
        $address      = trim((string) $getOpt('address'));
        $phone        = trim((string) $getOpt('phone_number'));
        $email        = trim((string) $getOpt('email'));
        $hour_working = trim((string) $getOpt('hour_working'));
        $googlemap    = trim((string) $getOpt('googlemap'));
        $hotlines     = $getOpt('phone_numbers');
        $hotlines     = is_array($hotlines) ? array_filter($hotlines, static fn($r) => !empty($r['phone'])) : [];

        $socials = array_filter([
            'facebook' => ['label' => 'Facebook', 'url' => trim((string) $getOpt('facebook'))],
            'youtube'  => ['label' => 'YouTube', 'url' => trim((string) $getOpt('youtube'))],
            'tiktok'   => ['label' => 'TikTok', 'url' => trim((string) $getOpt('tiktok'))],
            'zalo'     => ['label' => 'Zalo', 'url' => trim((string) $getOpt('zalo'))],
        ], static fn(array $s): bool => $s['url'] !== '' && $s['url'] !== '#');

        $allowed_iframe = [
            'iframe' => [
                'src'             => true,
                'width'           => true,
                'height'          => true,
                'style'           => true,
                'allowfullscreen' => true,
                'loading'         => true,
                'referrerpolicy'  => true,
                'title'           => true,
            ],
        ];

        $gridClass = $showForm ? 'contact-grid' : 'contact-grid contact-grid--single';

        ob_start();
        ?>
        <div class="<?php echo esc_attr($gridClass); ?>">
            <div class="contact-info">
                <div class="contact-card">
                    <h2 class="contact-card__title"><?php echo esc_html($infoTitle); ?></h2>

                    <ul class="contact-info__list">
                        <?php if ($hall_name !== ''): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php esc_html_e('Nhà thờ họ', 'laca'); ?></span>
                                <strong class="contact-info__value"><?php echo esc_html($hall_name); ?></strong>
                            </li>
                        <?php endif; ?>

                        <?php if ($address !== ''): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php esc_html_e('Địa chỉ', 'laca'); ?></span>
                                <span class="contact-info__value"><?php echo esc_html($address); ?></span>
                            </li>
                        <?php endif; ?>

                        <?php if ($phone !== ''): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php esc_html_e('Điện thoại', 'laca'); ?></span>
                                <a class="contact-info__value" href="tel:<?php echo esc_attr(preg_replace('/[^0-9+]/', '', $phone)); ?>">
                                    <?php echo esc_html($phone); ?>
                                </a>
                            </li>
                        <?php endif; ?>

                        <?php foreach ($hotlines as $line): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php echo esc_html((string) ($line['name'] ?: __('Ban liên lạc', 'laca'))); ?></span>
                                <a class="contact-info__value" href="tel:<?php echo esc_attr(preg_replace('/[^0-9+]/', '', (string) $line['phone'])); ?>">
                                    <?php echo esc_html((string) $line['phone']); ?>
                                </a>
                            </li>
                        <?php endforeach; ?>

                        <?php if ($email !== ''): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php esc_html_e('Email', 'laca'); ?></span>
                                <a class="contact-info__value" href="mailto:<?php echo esc_attr($email); ?>">
                                    <?php echo esc_html($email); ?>
                                </a>
                            </li>
                        <?php endif; ?>

                        <?php if ($hour_working !== ''): ?>
                            <li class="contact-info__item">
                                <span class="contact-info__label"><?php esc_html_e('Giờ tiếp khách', 'laca'); ?></span>
                                <span class="contact-info__value"><?php echo esc_html($hour_working); ?></span>
                            </li>
                        <?php endif; ?>
                    </ul>

                    <?php if (!empty($socials)): ?>
                        <div class="contact-info__socials">
                            <?php foreach ($socials as $social): ?>
                                <a
                                    href="<?php echo esc_url($social['url']); ?>"
                                    class="btn-pill btn-pill--sm btn-pill--outline"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <?php echo esc_html($social['label']); ?>
                                </a>
                            <?php endforeach; ?>
                        </div>
                    <?php endif; ?>
                </div>

                <?php if ($showMap && $googlemap !== ''): ?>
                    <div class="contact-map">
                        <?php echo wp_kses($googlemap, $allowed_iframe); ?>
                    </div>
                <?php endif; ?>
            </div>

            <?php if ($showForm): ?>
                <div class="contact-form-wrapper">
                    <div class="contact-card">
                        <h2 class="contact-card__title"><?php esc_html_e('Gửi lời nhắn cho dòng họ', 'laca'); ?></h2>
                        <?php
                        $contact_form_html = do_shortcode('[laca_contact_form]');
                        if ($contact_form_html !== '' && $contact_form_html !== '[laca_contact_form]') {
                            echo $contact_form_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
                        } else {
                            ?>
                            <p class="contact-form-wrapper__fallback">
                                <?php
                                if ($email !== '') {
                                    printf(
                                        /* translators: %s: địa chỉ email liên hệ */
                                        esc_html__('Quý con cháu có thể gửi thông tin đóng góp qua email %s hoặc liên hệ trực tiếp với ban liên lạc.', 'laca'),
                                        '<a href="mailto:' . esc_attr($email) . '">' . esc_html($email) . '</a>'
                                    );
                                } else {
                                    esc_html_e('Quý con cháu vui lòng liên hệ trực tiếp với ban liên lạc dòng họ để được hỗ trợ.', 'laca');
                                }
                                ?>
                            </p>
                            <?php
                        }
                        ?>
                    </div>
                </div>
            <?php endif; ?>
        </div>
        <?php
        return (string) ob_get_clean();
    }
}

if (!function_exists('laca_gp_child_block_style_ver')) {
    /**
     * Parent lấy ?ver của style block từ hash JS (index.asset.php) → sửa chỉ SCSS thì ver không đổi, cache phát CSS cũ.
     * Thay ?ver bằng filemtime thực của file CSS build thuộc block trong child theme (GP-18b).
     */
    function laca_gp_child_block_style_ver(string $src, string $handle): string
    {
        // WP Emerge đặt style.css trong .../lacadev-client-child/theme/ nên bỏ hậu tố /theme để khớp thư mục gốc child theme.
        $childRootUri   = rtrim((string) preg_replace('#/theme/?$#', '', get_stylesheet_directory_uri()), '/');
        $childBlocksUri = $childRootUri . '/block-gutenberg/';
        $srcNoQuery     = (string) strtok($src, '?');
        if (strpos($srcNoQuery, $childBlocksUri) !== 0) {
            return $src;
        }

        if (
            substr($srcNoQuery, -strlen('/build/style-index.css')) !== '/build/style-index.css' &&
            substr($srcNoQuery, -strlen('/build/index.css')) !== '/build/index.css'
        ) {
            return $src;
        }

        $childRootDir = rtrim((string) preg_replace('#/theme/?$#', '', wp_normalize_path(get_stylesheet_directory())), '/');
        $blocksRoot   = realpath($childRootDir . '/block-gutenberg');
        if ($blocksRoot === false) {
            return $src;
        }
        $blocksRootNorm = trailingslashit(wp_normalize_path($blocksRoot));

        $relPath  = substr($srcNoQuery, strlen($childRootUri));
        $candPath = wp_normalize_path($childRootDir . $relPath);
        $realFile = realpath($candPath);
        if (
            $realFile === false ||
            strpos(wp_normalize_path($realFile), $blocksRootNorm) !== 0 ||
            !is_file($realFile)
        ) {
            return $src;
        }

        $mtime = filemtime($realFile);
        if ($mtime === false) {
            return $src;
        }

        return add_query_arg('ver', (string) $mtime, remove_query_arg('ver', $src));
    }

    add_filter('style_loader_src', 'laca_gp_child_block_style_ver', 10, 2);
}
