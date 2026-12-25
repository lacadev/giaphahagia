<?php
/**
 * Độ rộng nội dung (maxWidth %) của block trên PC — quy % về px theo khung
 * chuẩn màn 1920px, để màn nhỏ hơn KHÔNG co nội dung theo tỉ lệ.
 *
 * Trước đây "--mw-pc: 50%" là 50% bề rộng khung hiện tại: 1920px → 860px
 * nhưng 1440px chỉ còn 620px dù vẫn thừa chỗ. Giờ 50% = tối đa 860px (50% của
 * 1720px = 1920 − 2×100px lề container), chỉ co khi khung thật sự hẹp hơn:
 * "min(100%, 860px)". Tablet/Mobile giữ nguyên %.
 *
 * Block lồng (vd CTA trong Tab) tính theo khung chuẩn của block cha: Tab 100%
 * → con 60% = tối đa 60% × 1720px; Tab 50% → con 60% = 60% × 860px. Như vậy
 * tỉ lệ bên trong giữ đúng như ở 1920px. Editor (edit.js) vẫn dùng % như cũ.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!defined('LACA_MW_REFERENCE_PX')) {
    // Bề rộng khung nội dung ở màn thiết kế 1920px (trừ lề container-gutter 100px × 2).
    define('LACA_MW_REFERENCE_PX', 1720);
}

if (!function_exists('laca_mw_pc_value')) {
    /**
     * Giá trị CSS cho --mw-pc từ % admin nhập: 100% giữ nguyên (tràn khung),
     * còn lại = min(100%, % × khung chuẩn).
     */
    function laca_mw_pc_value(float $percent, float $reference_px = LACA_MW_REFERENCE_PX): string
    {
        if ($percent >= 100 || $percent <= 0) {
            return '100%';
        }

        $px = round($percent * $reference_px / 100, 2);

        return 'min(100%, ' . $px . 'px)';
    }
}

if (!function_exists('laca_mw_pc_convert')) {
    /**
     * Đổi "--mw-pc: N%" ĐẦU TIÊN trong HTML (chính là div maxwidth của block
     * đang render — nằm trước nội dung block con) sang giá trị px ở trên.
     */
    function laca_mw_pc_convert(string $html, float $reference_px = LACA_MW_REFERENCE_PX): string
    {
        return (string) preg_replace_callback(
            '/--mw-pc:\s*(\d+(?:\.\d+)?)%/',
            static fn(array $m): string => '--mw-pc:' . laca_mw_pc_value((float) $m[1], $reference_px),
            $html,
            1
        );
    }
}

// Gắn khung chuẩn (px) cho từng block trước khi render: block cấp ngoài cùng =
// 1720px; block con = khung của cha × maxWidth PC của cha (nếu cha là block
// lacadev có maxWidth < 100). Block không có maxWidth (core, Tab Panel…) chỉ
// truyền nguyên khung xuống con.
add_filter('render_block_data', static function (array $parsed_block, array $source_block, $parent_block = null): array {
    $reference = (float) LACA_MW_REFERENCE_PX;

    if ($parent_block instanceof WP_Block) {
        $reference = (float) ($parent_block->parsed_block['lacaMwRef'] ?? LACA_MW_REFERENCE_PX);
        $parent_width = $parent_block->attributes['maxWidth'] ?? null;
        if (
            strpos((string) $parent_block->name, 'lacadev/') === 0
            && is_numeric($parent_width) && $parent_width > 0 && $parent_width < 100
        ) {
            $reference = $reference * (float) $parent_width / 100;
        }
    }

    $parsed_block['lacaMwRef'] = $reference;
    return $parsed_block;
}, 10, 3);

add_filter('render_block', static function (string $block_content, array $block): string {
    if (
        !isset($block['lacaMwRef'])
        || strpos((string) ($block['blockName'] ?? ''), 'lacadev/') !== 0
        || is_admin()
        || wp_is_json_request()
    ) {
        return $block_content;
    }
    return laca_mw_pc_convert($block_content, (float) $block['lacaMwRef']);
}, 10, 2);
