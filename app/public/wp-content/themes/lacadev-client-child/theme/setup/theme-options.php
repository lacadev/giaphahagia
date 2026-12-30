<?php
/**
 * Theme Options — menu "Laca Theme" (slug app-theme-options.php).
 *
 * Dùng Carbon Fields cho cấu hình thương hiệu, giao diện, dòng họ, liên hệ, chân trang.
 * Site chỉ sử dụng tiếng Việt nên không dùng hậu tố ngôn ngữ trên tên field.
 *
 * @package LacaDevClientChild
 */

use Carbon_Fields\Container\Container;
use Carbon_Fields\Field\Field;

if (!defined('ABSPATH')) {
	exit;
}

Container::make('theme_options', __('Laca Theme', 'laca'))
	->set_page_file('app-theme-options.php')
	->set_page_menu_position(3.1)
	->add_tab(__('Thương hiệu', 'laca'), [
		Field::make('html', 'branding_intro', __('Giới thiệu mục Thương hiệu', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Thương hiệu dòng họ', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Thiết lập logo và ảnh đại diện mặc định dùng chung cho toàn bộ trang tin và trang giới thiệu dòng họ.', 'laca') . '</p></div>'),

		Field::make('image', 'logo', __('Logo chính (nền sáng)', 'laca'))
			->set_width(33.33)
			->set_help_text(__('Hiển thị trên thanh tiêu đề nền sáng. Để trống sẽ hiển thị tên dòng họ dạng chữ.', 'laca')),
		Field::make('image', 'logo_white', __('Logo trắng (nền tối)', 'laca'))
			->set_width(33.33)
			->set_help_text(__('Hiển thị ở chân trang nền đỏ thẫm.', 'laca')),
		Field::make('image', 'default_image', __('Ảnh mặc định cho bài viết', 'laca'))
			->set_width(33.33)
			->set_help_text(__('Dùng khi bài viết tin tức chưa có ảnh đại diện riêng.', 'laca')),
	])

	->add_tab(__('Giao diện', 'laca'), [
		Field::make('html', 'layout_intro', __('Giới thiệu mục Giao diện', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Khung giao diện trang web', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Chọn kiểu khung tràn rộng (Fluid) hoặc cố định chiều rộng căn giữa (Boxed) áp dụng mặc định cho toàn trang.', 'laca') . '</p></div>'),

		Field::make('select', 'layout_container_mode', __('Chế độ khung giao diện', 'laca'))
			->set_options([
				'fluid' => __('Fluid (Toàn chiều rộng + lề chuẩn)', 'laca'),
				'boxed' => __('Boxed (Cố định chiều rộng tối đa, căn giữa)', 'laca'),
			])
			->set_default_value('fluid')
			->set_help_text(__('Mặc định dùng Fluid. Từng trang riêng lẻ vẫn có thể ghi đè trong cột bên phải trình soạn thảo.', 'laca')),
	])

	->add_tab(__('Dòng họ', 'laca'), [
		Field::make('html', 'clan_intro', __('Giới thiệu mục Dòng họ', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Thông tin dòng họ', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Tên dòng họ, khẩu hiệu, nhà thờ họ và ngày giỗ tổ sẽ hiển thị đồng bộ ở đầu trang, chân trang và trang liên hệ.', 'laca') . '</p></div>'),

		Field::make('text', 'clan_name', __('Tên dòng họ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: Họ Hà', 'laca'))
			->set_help_text(__('Nếu để trống sẽ lấy theo tên website trong Cài đặt → Tổng quan.', 'laca')),
		Field::make('text', 'clan_motto', __('Câu khẩu hiệu', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: Uống nước nhớ nguồn', 'laca')),
		Field::make('text', 'ancestral_hall_name', __('Tên nhà thờ họ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: Nhà thờ họ Hà', 'laca')),
		Field::make('text', 'ancestral_anniversary', __('Ngày giỗ tổ (âm lịch)', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: Mùng 10 tháng 3 âm lịch', 'laca')),
		Field::make('textarea', 'footer_note', __('Ghi chú cuối trang', 'laca'))
			->set_rows(3)
			->set_help_text(__('Đoạn ghi chú ngắn hiển thị dưới chân trang (tuỳ chọn).', 'laca')),
		Field::make('checkbox', 'giapha_public_view', __('Cho phép khách xem gia phả không cần đăng nhập', 'laca'))
			->set_option_value('yes')
			->set_default_value(true)
			->set_help_text(__('Tắt để chỉ thành viên đã đăng nhập mới xem được.', 'laca')),
	])

	->add_tab(__('Liên hệ', 'laca'), [
		Field::make('html', 'contact_intro', __('Giới thiệu mục Liên hệ', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Thông tin liên hệ ban liên lạc & nhà thờ họ', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Địa chỉ, điện thoại, email, bản đồ và liên kết mạng xã hội hiển thị tại chân trang, nút nổi và trang Liên hệ. Kênh nào bỏ trống sẽ tự động ẩn.', 'laca') . '</p></div>'),

		Field::make('text', 'address', __('Địa chỉ nhà thờ họ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('Nhập địa chỉ nhà thờ họ', 'laca')),
		Field::make('text', 'ancestral_hall_location', __('Vị trí nhà thờ họ trên bản đồ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: 16.0544, 108.2022', 'laca'))
			->set_help_text(__('Dán toạ độ (VD 16.0544, 108.2022) hoặc link Google Maps dạng dài. Để trống thì không hiện nhà thờ họ trên bản đồ.', 'laca')),
		Field::make('select', 'map_provider', __('Nhà cung cấp bản đồ', 'laca'))
			->set_width(50)
			->set_options([
				'osm'    => __('OpenStreetMap (miễn phí, mặc định)', 'laca'),
				'google' => __('Google Maps (cần API key)', 'laca'),
			])
			->set_default_value('osm'),
		Field::make('text', 'google_maps_api_key', __('Google Maps API Key', 'laca'))
			->set_width(50)
			->set_conditional_logic([
				[
					'field' => 'map_provider',
					'value' => 'google',
				],
			])
			->set_help_text(__('Giới hạn key theo HTTP referrer giaphahagia.io.vn/* trong Google Cloud và bật Maps JavaScript API.', 'laca')),
		Field::make('text', 'hour_working', __('Giờ tiếp khách / mở cửa nhà thờ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: Chủ nhật, 8:00–11:00', 'laca')),

		Field::make('text', 'phone_number', __('Số điện thoại chính', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: 0900 000 000', 'laca')),
		Field::make('text', 'email', __('Địa chỉ email liên hệ', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', __('VD: lienhe@example.test', 'laca')),

		Field::make('complex', 'phone_numbers', __('Danh sách số điện thoại ban liên lạc', 'laca'))
			->set_layout('tabbed-vertical')
			->add_fields([
				Field::make('text', 'name', __('Tên liên hệ / chức vụ', 'laca'))->set_width(50),
				Field::make('text', 'phone', __('Số điện thoại', 'laca'))->set_width(50),
			])
			->set_header_template('<% if (name) { %><%- name %><% } %>'),

		Field::make('textarea', 'googlemap', __('Mã nhúng bản đồ Google Maps (iframe)', 'laca'))
			->set_rows(4)
			->set_help_text(__('Dán thẻ iframe từ Google Maps → Chia sẻ → Nhúng bản đồ (tuỳ chọn).', 'laca')),

		Field::make('separator', 'contact_socials_sep', __('Mạng xã hội & kênh kết nối', 'laca')),
		Field::make('text', 'facebook', __('Liên kết Facebook', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', 'https://facebook.com/...'),
		Field::make('text', 'youtube', __('Liên kết YouTube', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', 'https://youtube.com/...'),
		Field::make('text', 'tiktok', __('Liên kết TikTok', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', 'https://tiktok.com/...'),
		Field::make('text', 'zalo', __('Liên kết Zalo', 'laca'))
			->set_width(50)
			->set_attribute('placeholder', 'https://zalo.me/...'),
	])

	->add_tab(__('Chân trang', 'laca'), [
		Field::make('html', 'footer_intro', __('Giới thiệu mục Chân trang', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Liên kết nhanh ở chân trang', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Các cột liên kết bổ sung bên cạnh menu chân trang (Giao diện → Menu → Footer Menu). Tên dòng họ, địa chỉ, điện thoại, email được tự động lấy từ tab Dòng họ và Liên hệ.', 'laca') . '</p></div>'),

		Field::make('complex', 'footer_links_col1', __('Cột liên kết 1', 'laca'))
			->set_width(50)
			->set_layout('tabbed-vertical')
			->add_fields([
				Field::make('text', 'name', __('Tên hiển thị', 'laca'))->set_width(50),
				Field::make('text', 'url', __('Đường dẫn', 'laca'))
					->set_width(50)
					->set_attribute('placeholder', '/gioi-thieu/'),
			])
			->set_header_template('<% if (name) { %><%- name %><% } %>'),

		Field::make('complex', 'footer_links_col2', __('Cột liên kết 2', 'laca'))
			->set_width(50)
			->set_layout('tabbed-vertical')
			->add_fields([
				Field::make('text', 'name', __('Tên hiển thị', 'laca'))->set_width(50),
				Field::make('text', 'url', __('Đường dẫn', 'laca'))
					->set_width(50)
					->set_attribute('placeholder', '/lien-he/'),
			])
			->set_header_template('<% if (name) { %><%- name %><% } %>'),
	])

	->add_tab(__('Block Marketplace', 'laca'), [
		Field::make('html', 'block_marketplace', __('Kho Block Gutenberg', 'laca'))
			->set_html(static function () {
				return class_exists('\App\Settings\BlockMarketplace')
					? \App\Settings\BlockMarketplace::renderPage()
					: '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:14px 16px;color:#991b1b">' . esc_html__('Không tìm thấy class BlockMarketplace.', 'laca') . '</div>';
			}),
	])

	->add_tab(__('Scripts', 'laca'), [
		Field::make('html', 'scripts_intro', __('Giới thiệu mục Scripts', 'laca'))
			->set_html('<div style="background:#fbf7ef;border:1px solid #e7dccb;border-radius:6px;padding:14px 16px;margin:8px 0"><p style="margin:0 0 6px;font-weight:600;color:#2a211b">' . esc_html__('Mã nhúng Header / Footer', 'laca') . '</p><p style="margin:0;font-size:13px;color:#6b5d52">' . esc_html__('Chèn mã theo dõi vào phần đầu hoặc cuối trang công khai (ví dụ Google Analytics). Chỉ dán mã từ nguồn tin cậy.', 'laca') . '</p></div>'),

		Field::make('header_scripts', 'crb_header_script', __('Mã chèn vào Header', 'laca')),
		Field::make('footer_scripts', 'crb_footer_script', __('Mã chèn vào Footer', 'laca')),
	]);
