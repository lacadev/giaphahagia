<?php

/**
 * Kiểu chữ dùng chung cho block: cỡ chữ PC/Tablet/Mobile + thẻ tiêu đề.
 * Cặp với block-gutenberg/utils/typography.js và mixin customFontSize
 * (resources/styles/theme/abstracts/_typography.scss).
 */

if (!defined('ABSPATH')) {
	exit;
}

if (!function_exists('laca_block_font_size_vars')) {
	/**
	 * Chuỗi biến CSS cỡ chữ cho attribute style của root block.
	 *
	 * @param array $attributes Attributes của block.
	 * @param array $fields     [tên biến (vd 'stats-number') => tên attribute PC (vd 'numberFontSize')];
	 *                          attribute Tablet/Mobile = tên PC + 'Tablet' / 'Mobile'.
	 * @return string vd "--fs-stats-number-pc:48px;" — chỉ có tier đã đặt (> 0).
	 */
	function laca_block_font_size_vars(array $attributes, array $fields): string
	{
		$style = '';
		foreach ($fields as $name => $attr) {
			foreach (['pc' => '', 'tablet' => 'Tablet', 'mobile' => 'Mobile'] as $device => $suffix) {
				$value = $attributes[$attr . $suffix] ?? 0;
				$size = is_numeric($value) ? (int) $value : 0;
				if ($size > 0) {
					$style .= '--fs-' . sanitize_key($name) . '-' . $device . ':' . min(200, $size) . 'px;';
				}
			}
		}
		return $style;
	}
}

if (!function_exists('laca_block_heading_tag')) {
	/**
	 * Thẻ tiêu đề đã whitelist — giá trị nằm trong post_content nên không tin trực tiếp.
	 *
	 * @param mixed  $value   Giá trị attribute (vd 'h3').
	 * @param string $default Thẻ mặc định khi giá trị không hợp lệ.
	 * @param bool   $allow_h1 Chỉ block hero đầu trang mới cho chọn h1.
	 */
	function laca_block_heading_tag($value, string $default = 'h2', bool $allow_h1 = false): string
	{
		$allowed = ['h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div'];
		if ($allow_h1) {
			$allowed[] = 'h1';
		}
		return in_array($value, $allowed, true) ? $value : $default;
	}
}
