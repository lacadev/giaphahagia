<?php
if (!defined('ABSPATH')) {
	exit;
}

/**
 * Theme header partial — Laca Theme (site gia phả).
 *
 * @package LacaDevClientChild
 */

$clan_name = function_exists('getOption') ? trim((string) getOption('clan_name')) : '';
if ($clan_name === '') {
	$clan_name = (string) get_bloginfo('name');
}

$giapha_public_view = class_exists(\App\GiaPha\Auth\PublicAccess::class)
	&& \App\GiaPha\Auth\PublicAccess::isEnabled();

$favicon_uri = dirname(get_stylesheet_directory_uri()) . '/resources/images/favicon/';
$favicon_dir = CHILD_RESOURCES_DIR . 'images' . DIRECTORY_SEPARATOR . 'favicon' . DIRECTORY_SEPARATOR;
?><!DOCTYPE html>
<html <?php language_attributes(); ?> data-theme="light">

<head>
	<meta http-equiv="Content-Type" content="<?php bloginfo('html_type'); ?>; charset=<?php bloginfo('charset'); ?>" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0">
	<link rel="profile" href="http://gmpg.org/xfn/11" />
	<link rel="pingback" href="<?php bloginfo('pingback_url'); ?>" />
	<?php wp_head(); ?>

	<?php if (!has_site_icon()): ?>
		<?php if (file_exists($favicon_dir . 'favicon.svg')): ?>
			<link rel="icon" type="image/svg+xml" href="<?php echo esc_url($favicon_uri . 'favicon.svg'); ?>">
		<?php endif; ?>
		<?php if (file_exists($favicon_dir . 'favicon-96x96.png')): ?>
			<link rel="icon" type="image/png" sizes="96x96" href="<?php echo esc_url($favicon_uri . 'favicon-96x96.png'); ?>">
		<?php endif; ?>
		<?php if (file_exists($favicon_dir . 'favicon.ico')): ?>
			<link rel="shortcut icon" href="<?php echo esc_url($favicon_uri . 'favicon.ico'); ?>">
		<?php endif; ?>
		<?php if (file_exists($favicon_dir . 'apple-touch-icon.png')): ?>
			<link rel="apple-touch-icon" sizes="180x180" href="<?php echo esc_url($favicon_uri . 'apple-touch-icon.png'); ?>">
		<?php endif; ?>
		<?php if (file_exists($favicon_dir . 'site.webmanifest')): ?>
			<link rel="manifest" href="<?php echo esc_url($favicon_uri . 'site.webmanifest'); ?>">
		<?php endif; ?>
	<?php endif; ?>
</head>

<body <?php body_class(); ?>>
	<?php
	if (function_exists('app_shim_wp_body_open')) {
		app_shim_wp_body_open();
	} else {
		wp_body_open();
	}
	?>

	<a class="skip-link screen-reader-text" href="#main_content">
		<?php esc_html_e('Chuyển đến nội dung chính', 'laca'); ?>
	</a>

	<?php
	// Chỉ in <h1> ẩn ở trang chủ khi nội dung trang chủ chưa có h1 (heading level 1 hoặc khối gp-home-hero).
	$front_has_h1 = false;
	if (is_front_page()) {
		$front_post = get_post();
		if ($front_post instanceof WP_Post) {
			if (str_contains($front_post->post_content, 'gp-home-hero') || str_contains($front_post->post_content, 'lacadev/gp-hero')) {
				$front_has_h1 = true;
			} elseif (has_block('core/heading', $front_post)) {
				$scanBlocks = static function (array $blocks) use (&$scanBlocks): bool {
					foreach ($blocks as $block) {
						if (($block['blockName'] ?? '') === 'core/heading' && (int) ($block['attrs']['level'] ?? 2) === 1) {
							return true;
						}
						if (!empty($block['innerBlocks']) && $scanBlocks($block['innerBlocks'])) {
							return true;
						}
					}
					return false;
				};
				$front_has_h1 = $scanBlocks(parse_blocks($front_post->post_content));
			}
		}
	}
	if (is_front_page() && !$front_has_h1):
		echo '<h1 class="site-name screen-reader-text">' . esc_html($clan_name) . '</h1>';
	endif;
	?>

	<div class="wrapper">
		<?php if (!is_404()): ?>
			<header class="header" id="header">
				<div class="container-fluid">
					<div class="header__inner">

						<div class="header__logo">
							<a href="<?php echo esc_url(home_url('/')); ?>" class="header__logo-link">
								<?php
								$logo_id  = function_exists('carbon_get_theme_option') ? carbon_get_theme_option('logo') : 0;
								$logo_url = $logo_id ? wp_get_attachment_image_url($logo_id, 'full') : '';

								if ($logo_url):
									$logo_meta = wp_get_attachment_metadata($logo_id);
									$logo_w    = !empty($logo_meta['width']) ? (int) $logo_meta['width'] : 0;
									$logo_h    = !empty($logo_meta['height']) ? (int) $logo_meta['height'] : 0;
									?>
									<img
										src="<?php echo esc_url($logo_url); ?>"
										<?php if ($logo_w && $logo_h): ?>width="<?php echo esc_attr((string) $logo_w); ?>" height="<?php echo esc_attr((string) $logo_h); ?>"<?php endif; ?>
										class="header__logo-img"
										alt="<?php echo esc_attr($clan_name); ?>"
									>
								<?php else: ?>
									<span class="header__brand">
										<?php if (function_exists('laca_gp_seal_svg')): ?>
											<span class="header__brand-seal" aria-hidden="true">
												<?php echo laca_gp_seal_svg(['size' => 40]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
											</span>
										<?php endif; ?>
										<span class="header__brand-text">
											<b class="header__brand-title"><?php esc_html_e('Hà Gia', 'laca'); ?></b>
											<small class="header__brand-sub"><?php esc_html_e('DÒNG HỌ HÀ', 'laca'); ?></small>
										</span>
									</span>
								<?php endif; ?>
							</a>
						</div>

						<nav class="header__nav header__nav--center" aria-label="<?php esc_attr_e('Menu chính', 'laca'); ?>">
							<?php
							$nav_args = [
								'theme_location' => 'main-menu',
								'container'      => false,
								'items_wrap'     => '<ul class="%2$s">%3$s</ul>',
								'menu_class'     => 'header__menu-list',
								'fallback_cb'    => false,
							];
							if (class_exists('Laca_Menu_Walker')) {
								$nav_args['walker'] = new Laca_Menu_Walker();
							}
							wp_nav_menu($nav_args);
							?>
						</nav>

						<div class="header__right">
							<div class="gp-a11y">
								<button
									type="button"
									class="header__icon-btn gp-a11y__btn"
									data-gp-a11y-toggle
									aria-label="<?php esc_attr_e('Cỡ chữ và độ tương phản', 'laca'); ?>"
									aria-expanded="false"
									aria-haspopup="true"
								>Aa</button>
								<div class="gp-a11y__panel" data-gp-a11y-panel hidden role="region" aria-label="<?php esc_attr_e('Tuỳ chỉnh hiển thị cho người lớn tuổi', 'laca'); ?>">
									<div class="gp-a11y__label"><?php esc_html_e('Cỡ chữ', 'laca'); ?></div>
									<div class="gp-a11y__sizes">
										<button type="button" class="gp-a11y__opt is-active" data-gp-font-scale="100">100%</button>
										<button type="button" class="gp-a11y__opt" data-gp-font-scale="115">115%</button>
										<button type="button" class="gp-a11y__opt" data-gp-font-scale="130">130%</button>
									</div>
									<button type="button" class="gp-a11y__contrast" data-gp-contrast-toggle aria-pressed="false">
										<?php esc_html_e('Tương phản cao', 'laca'); ?>
									</button>
								</div>
							</div>

							<button
								type="button"
								class="header__icon-btn"
								id="btn-search-open"
								aria-label="<?php esc_attr_e('Mở tìm kiếm', 'laca'); ?>"
								aria-haspopup="dialog"
								aria-controls="header-search"
							>
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
									<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
									<path d="M21 21L16.65 16.65" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
								</svg>
							</button>

							<?php
							$gp_can_manage_notifs = class_exists(\App\GiaPha\Auth\Capabilities::class)
								&& \App\GiaPha\Auth\Capabilities::can(\App\GiaPha\Auth\Capabilities::CAP_MANAGE);
							if ($gp_can_manage_notifs) :
								$gp_notif_review_url = home_url('/gia-pha/dashboard/cho-duyet');
								$gp_notif_i18n       = [
									/* translators: %d: số mục cần xử lý (số ít) */
									'bellAriaSingular' => _n('Thông báo, %d mục cần xử lý', 'Thông báo, %d mục cần xử lý', 1, 'laca'),
									/* translators: %d: số mục cần xử lý (số nhiều) */
									'bellAriaPlural'   => _n('Thông báo, %d mục cần xử lý', 'Thông báo, %d mục cần xử lý', 2, 'laca'),
									/* translators: %d: số mục cần xử lý (số ít) */
									'subSingular'      => _n('%d mục cần xử lý', '%d mục cần xử lý', 1, 'laca'),
									/* translators: %d: số mục cần xử lý (số nhiều) */
									'subPlural'        => _n('%d mục cần xử lý', '%d mục cần xử lý', 2, 'laca'),
									'emptyText'        => __('Không có mục nào cần xử lý', 'laca'),
									'errorText'        => __('Không tải được thông báo', 'laca'),
									'retry'            => __('Thử lại', 'laca'),
									/* translators: %d: tổng số mục đang chờ xử lý */
									'viewAll'          => __('Xem tất cả %d mục', 'laca'),
								];
								?>
								<div
									class="gp-notif"
									data-gp-notif
									data-api="<?php echo esc_url(rest_url('giapha/v1/notifications')); ?>"
									data-seen-api="<?php echo esc_url(rest_url('giapha/v1/notifications/seen')); ?>"
									data-nonce="<?php echo esc_attr(wp_create_nonce('wp_rest')); ?>"
									data-ajax-url="<?php echo esc_url(admin_url('admin-ajax.php')); ?>"
									data-review-url="<?php echo esc_url($gp_notif_review_url); ?>"
									data-locale="<?php echo esc_attr(determine_locale()); ?>"
									data-i18n="<?php echo esc_attr((string) wp_json_encode($gp_notif_i18n, JSON_UNESCAPED_UNICODE)); ?>"
								>
									<button
										type="button"
										class="header__icon-btn gp-notif__btn"
										data-gp-notif-toggle
										aria-label="<?php echo esc_attr(sprintf(_n('Thông báo, %d mục cần xử lý', 'Thông báo, %d mục cần xử lý', 0, 'laca'), 0)); ?>"
										aria-haspopup="dialog"
										aria-expanded="false"
										aria-controls="gp-notif-panel"
									>
										<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
											<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
										</svg>
										<span class="gp-notif__badge" data-gp-notif-badge hidden></span>
									</button>
									<div
										class="gp-notif__panel"
										id="gp-notif-panel"
										data-gp-notif-panel
										hidden
										role="dialog"
										aria-label="<?php esc_attr_e('Thông báo', 'laca'); ?>"
									>
										<div class="gp-notif__head">
											<div class="gp-notif__head-text">
												<strong class="gp-notif__title"><?php esc_html_e('Thông báo', 'laca'); ?></strong>
												<span class="gp-notif__sub" data-gp-notif-sub></span>
											</div>
											<a href="<?php echo esc_url($gp_notif_review_url); ?>" class="gp-notif__head-link">
												<?php esc_html_e('Mở trang duyệt', 'laca'); ?>
											</a>
										</div>
										<div class="gp-notif__body" data-gp-notif-body></div>
										<div class="gp-notif__footer" data-gp-notif-footer hidden></div>
									</div>
								</div>
							<?php endif; ?>

							<div class="header__auth">
								<?php if (is_user_logged_in()): ?>
									<a href="<?php echo esc_url(home_url('/gia-pha/')); ?>" class="btn-pill btn-pill--sm btn-pill--primary header__cta">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>
										<span class="header__cta-label"><?php esc_html_e('Vào gia phả', 'laca'); ?></span>
									</a>
									<a href="<?php echo esc_url(wp_logout_url(home_url('/'))); ?>" class="header__logout-link">
										<?php esc_html_e('Đăng xuất', 'laca'); ?>
									</a>
								<?php elseif ($giapha_public_view): ?>
									<a href="<?php echo esc_url(home_url('/gia-pha/')); ?>" class="btn-pill btn-pill--sm btn-pill--primary header__cta">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>
										<span class="header__cta-label"><?php esc_html_e('Vào gia phả', 'laca'); ?></span>
									</a>
								<?php else: ?>
									<a href="<?php echo esc_url(wp_login_url(home_url('/gia-pha/'))); ?>" class="btn-pill btn-pill--sm btn-pill--primary header__cta">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/></svg>
										<span class="header__cta-label"><?php esc_html_e('Đăng nhập', 'laca'); ?></span>
									</a>
								<?php endif; ?>
							</div>
						</div>

						<button
							type="button"
							class="header__hamburger"
							id="btn-hamburger"
							aria-label="<?php esc_attr_e('Mở menu điều hướng', 'laca'); ?>"
							aria-expanded="false"
							aria-controls="header-overlay"
						>
							<span></span>
							<span></span>
							<span></span>
						</button>

					</div>
				</div>

				<!-- Overlay menu di động (Esc + focus trap bởi overlay-a11y.js) -->
				<div class="header__overlay" id="header-overlay" role="dialog" aria-modal="true" aria-label="<?php esc_attr_e('Menu điều hướng', 'laca'); ?>" aria-hidden="true">
					<div class="header__overlay-backdrop"></div>
					<div class="header__overlay-panel">
						<button
							type="button"
							class="header__overlay-close"
							id="btn-overlay-close"
							aria-label="<?php esc_attr_e('Đóng menu', 'laca'); ?>"
						>
							<span></span>
							<span></span>
						</button>
						<nav class="header__overlay-nav" aria-label="<?php esc_attr_e('Menu di động', 'laca'); ?>">
							<?php
							$mobile_nav_args = [
								'theme_location' => 'main-menu',
								'container'      => false,
								'items_wrap'     => '<ul class="%2$s">%3$s</ul>',
								'menu_class'     => 'header__overlay-menu-list',
								'fallback_cb'    => false,
							];
							if (class_exists('Laca_Menu_Walker')) {
								$mobile_nav_args['walker'] = new Laca_Menu_Walker();
							}
							wp_nav_menu($mobile_nav_args);
							?>
							<div class="header__overlay-auth">
								<?php if (is_user_logged_in()): ?>
									<a href="<?php echo esc_url(home_url('/gia-pha/')); ?>" class="btn-pill btn-pill--primary">
										<?php esc_html_e('Vào gia phả', 'laca'); ?>
									</a>
									<a href="<?php echo esc_url(wp_logout_url(home_url('/'))); ?>" class="header__overlay-logout">
										<?php esc_html_e('Đăng xuất', 'laca'); ?>
									</a>
								<?php elseif ($giapha_public_view): ?>
									<a href="<?php echo esc_url(home_url('/gia-pha/')); ?>" class="btn-pill btn-pill--primary">
										<?php esc_html_e('Vào gia phả', 'laca'); ?>
									</a>
									<a href="<?php echo esc_url(wp_login_url(home_url('/gia-pha/'))); ?>" class="btn-pill btn-pill--outline">
										<?php esc_html_e('Đăng nhập', 'laca'); ?>
									</a>
								<?php else: ?>
									<a href="<?php echo esc_url(wp_login_url(home_url('/gia-pha/'))); ?>" class="btn-pill btn-pill--primary">
										<?php esc_html_e('Đăng nhập', 'laca'); ?>
									</a>
								<?php endif; ?>
							</div>
						</nav>
					</div>
				</div>

				<!-- Popup tìm kiếm (Esc + focus trap bởi search-popup.js) -->
				<div class="header__popup" id="header-search" role="dialog" aria-modal="true" aria-labelledby="header-search-title" aria-hidden="true">
					<div class="header__popup-backdrop"></div>
					<div class="header__popup-panel">
						<div class="header__popup-head">
							<h2 class="header__popup-title" id="header-search-title"><?php esc_html_e('Tìm kiếm', 'laca'); ?></h2>
							<button type="button" class="header__popup-close" id="btn-search-close">
								<?php esc_html_e('Đóng', 'laca'); ?>
							</button>
						</div>
						<form role="search" method="get" action="<?php echo esc_url(home_url('/')); ?>" class="header__search-form">
							<label for="header-search-input" class="screen-reader-text"><?php esc_html_e('Từ khóa tìm kiếm', 'laca'); ?></label>
							<input
								type="search"
								name="s"
								id="header-search-input"
								placeholder="<?php esc_attr_e('Nhập từ khóa tìm kiếm…', 'laca'); ?>"
								value="<?php echo esc_attr(get_search_query()); ?>"
							>
							<button type="submit" aria-label="<?php esc_attr_e('Tìm kiếm', 'laca'); ?>">
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
									<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
									<path d="M21 21L16.65 16.65" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
								</svg>
							</button>
						</form>
						<div
							class="header__search-results"
							id="header-search-results"
							aria-live="polite"
							data-loading-text="<?php esc_attr_e('Đang tìm kiếm…', 'laca'); ?>"
							data-error-text="<?php esc_attr_e('Không thể tải kết quả tìm kiếm. Vui lòng thử lại.', 'laca'); ?>"
						></div>
					</div>
				</div>
			</header>
		<?php endif; ?>
