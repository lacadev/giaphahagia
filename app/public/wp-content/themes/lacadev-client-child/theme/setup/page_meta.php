<?php
/**
 * Carbon Fields custom field cho post type "page" — cho phép admin chọn
 * ẩn breadcrumb ở từng trang riêng lẻ (mặc định vẫn hiển thị).
 *
 * @package LacaDevClientChild
 */

use Carbon_Fields\Container;
use Carbon_Fields\Field;

if (!defined('ABSPATH')) {
	exit;
}

add_action('carbon_fields_register_fields', function () {
	Container::make('post_meta', __('Breadcrumb', 'laca'))
		->set_context('side')
		->set_priority('default')
		->where('post_type', '=', 'page')
		->add_fields([
			Field::make('checkbox', 'hide_breadcrumb', __('Ẩn breadcrumb trên trang này', 'laca'))
				->set_option_value('yes')
				->set_help_text(__('Mặc định breadcrumb vẫn hiển thị — đánh dấu vào đây nếu muốn ẩn riêng cho trang này.', 'laca')),
		]);
});
