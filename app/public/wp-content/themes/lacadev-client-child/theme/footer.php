<?php
/**
 * Theme footer partial — Laca Theme (site gia phả).
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

if (!function_exists('laca_footer_social_icon')) {
	function laca_footer_social_icon(string $name): string
	{
		$icons = [
			'facebook' => '<path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z"></path>',
			'tiktok'   => '<path d="M16.6 5.82A4.28 4.28 0 0 1 15.83 3h-3.3v13.6a2.6 2.6 0 1 1-1.83-2.48V10.7a5.8 5.8 0 1 0 5.13 5.76V9.4a7.5 7.5 0 0 0 4.17 1.27V7.4a4.27 4.27 0 0 1-3.4-1.58z"></path>',
			'youtube'  => '<path d="M22 12s0-3.2-.4-4.7a2.5 2.5 0 0 0-1.8-1.8C18.3 5 12 5 12 5s-6.3 0-7.8.5a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.7a2.5 2.5 0 0 0 1.8 1.8C5.7 19 12 19 12 19s6.3 0 7.8-.5a2.5 2.5 0 0 0 1.8-1.8c.4-1.5.4-4.7.4-4.7z" fill="none" stroke="currentColor" stroke-width="2"></path><polygon points="10 15 15 12 10 9 10 15"></polygon>',
			'zalo'     => '<rect x="2" y="2" width="20" height="20" rx="4" ry="4" fill="none" stroke="currentColor" stroke-width="2"></rect><path d="M6.5 16.5h5M8 16.5V9l-3 4M13 9h4M15 9v7.5M13 13h3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"></path>',
		];

		if (!isset($icons[$name])) {
			return '';
		}

		return '<svg class="footer__social-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' . $icons[$name] . '</svg>';
	}
}

$getOpt = static function (string $key): mixed {
	return function_exists('getOption') ? getOption($key) : (function_exists('carbon_get_theme_option') ? carbon_get_theme_option($key) : '');
};

$clan_name    = trim((string) $getOpt('clan_name'));
$site_name    = (string) get_bloginfo('name');
$display_name = $clan_name !== '' ? $clan_name : $site_name;
$clan_motto   = trim((string) $getOpt('clan_motto'));
$hall_name    = trim((string) $getOpt('ancestral_hall_name'));
$anniversary  = trim((string) $getOpt('ancestral_anniversary'));
$footer_note  = trim((string) $getOpt('footer_note'));
$address      = trim((string) $getOpt('address'));
$phone        = trim((string) $getOpt('phone_number'));
$email        = trim((string) $getOpt('email'));

$footer_links_col1 = $getOpt('footer_links_col1');
$footer_links_col1 = is_array($footer_links_col1) ? array_filter($footer_links_col1, static fn($i) => !empty($i['name']) && !empty($i['url']) && trim((string) $i['url']) !== '#') : [];
$footer_links_col2 = $getOpt('footer_links_col2');
$footer_links_col2 = is_array($footer_links_col2) ? array_filter($footer_links_col2, static fn($i) => !empty($i['name']) && !empty($i['url']) && trim((string) $i['url']) !== '#') : [];

$social_urls = array_filter([
	'facebook' => trim((string) $getOpt('facebook')),
	'youtube'  => trim((string) $getOpt('youtube')),
	'tiktok'   => trim((string) $getOpt('tiktok')),
	'zalo'     => trim((string) $getOpt('zalo')),
], static fn(string $u): bool => $u !== '' && $u !== '#');

$logo_white_id  = function_exists('carbon_get_theme_option') ? carbon_get_theme_option('logo_white') : 0;
$logo_white_url = $logo_white_id ? wp_get_attachment_image_url($logo_white_id, 'full') : '';
?>

<footer class="footer" role="contentinfo">
	<div class="container-fluid">
		<div class="footer__grid">
			<div class="footer__brand">
				<a href="<?php echo esc_url(home_url('/')); ?>" class="footer__logo-link">
					<?php if ($logo_white_url): ?>
						<img src="<?php echo esc_url($logo_white_url); ?>" alt="<?php echo esc_attr($display_name); ?>" class="footer__logo-img" width="160" height="40">
					<?php else: ?>
						<span class="footer__brand-mark">
							<?php if (function_exists('laca_gp_seal_svg')): ?>
								<span class="footer__brand-seal" aria-hidden="true">
									<?php echo laca_gp_seal_svg(['size' => 40]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
								</span>
							<?php endif; ?>
							<span class="footer__brand-text">
								<b class="footer__brand-title"><?php esc_html_e('Hà Gia', 'laca'); ?></b>
								<small class="footer__brand-sub"><?php esc_html_e('DÒNG HỌ HÀ', 'laca'); ?></small>
							</span>
						</span>
					<?php endif; ?>
				</a>
				<?php if ($clan_motto !== ''): ?>
					<p class="footer__motto"><?php echo esc_html($clan_motto); ?></p>
				<?php endif; ?>
				<?php if ($anniversary !== ''): ?>
					<p class="footer__anniversary">
						<?php
						printf(
							/* translators: %s: ngày giỗ tổ âm lịch */
							esc_html__('Ngày giỗ tổ: %s', 'laca'),
							esc_html($anniversary)
						);
						?>
					</p>
				<?php endif; ?>
				<?php if ($footer_note !== ''): ?>
					<p class="footer__note"><?php echo esc_html($footer_note); ?></p>
				<?php endif; ?>
			</div>

			<div class="footer__contact">
				<h2 class="footer__heading"><?php esc_html_e('Nhà thờ họ & Liên hệ', 'laca'); ?></h2>
				<ul class="footer__contact-list">
					<?php if ($hall_name !== ''): ?>
						<li><strong><?php echo esc_html($hall_name); ?></strong></li>
					<?php endif; ?>
					<?php if ($address !== ''): ?>
						<li><?php echo esc_html($address); ?></li>
					<?php endif; ?>
					<?php if ($phone !== ''): ?>
						<li>
							<span><?php esc_html_e('Điện thoại:', 'laca'); ?></span>
							<a href="tel:<?php echo esc_attr(preg_replace('/[^0-9+]/', '', $phone)); ?>"><?php echo esc_html($phone); ?></a>
						</li>
					<?php endif; ?>
					<?php if ($email !== ''): ?>
						<li>
							<span><?php esc_html_e('Email:', 'laca'); ?></span>
							<a href="mailto:<?php echo esc_attr($email); ?>"><?php echo esc_html($email); ?></a>
						</li>
					<?php endif; ?>
				</ul>
				<?php if (!empty($social_urls)): ?>
					<div class="footer__socials">
						<?php foreach ($social_urls as $network => $url): ?>
							<a
								href="<?php echo esc_url($url); ?>"
								class="footer__social-link footer__social-link--<?php echo esc_attr($network); ?>"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="<?php echo esc_attr(ucfirst($network)); ?>"
							>
								<?php echo laca_footer_social_icon($network); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
							</a>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>

			<div class="footer__links">
				<h2 class="footer__heading"><?php esc_html_e('Liên kết nhanh', 'laca'); ?></h2>
				<?php if (has_nav_menu('footer-menu')): ?>
					<nav class="footer__nav" aria-label="<?php esc_attr_e('Menu chân trang', 'laca'); ?>">
						<?php
						wp_nav_menu([
							'theme_location' => 'footer-menu',
							'container'      => false,
							'items_wrap'     => '<ul class="%2$s">%3$s</ul>',
							'menu_class'     => 'footer__menu-list',
							'fallback_cb'    => false,
						]);
						?>
					</nav>
				<?php endif; ?>

				<?php if (!empty($footer_links_col1) || !empty($footer_links_col2)): ?>
					<div class="footer__extra-cols">
						<?php foreach ([$footer_links_col1, $footer_links_col2] as $col): ?>
							<?php if (!empty($col)): ?>
								<ul class="footer__extra-list">
									<?php foreach ($col as $link): ?>
										<li>
											<a href="<?php echo esc_url((string) $link['url']); ?>">
												<?php echo esc_html((string) $link['name']); ?>
											</a>
										</li>
									<?php endforeach; ?>
								</ul>
							<?php endif; ?>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>
		</div>

		<div class="footer__bottom">
			<p class="footer__copyright">
				&copy; <?php echo esc_html(gmdate('Y')); ?> <?php echo esc_html($site_name); ?>.
			</p>
			<p class="footer__credit">
				<?php
				$lacadev_link = '<a href="https://lacadev.com" target="_blank" rel="noopener" class="footer__credit-link">lacadev.com</a>';
				printf(
					/* translators: %s: liên kết đơn vị xây dựng trang web */
					esc_html__('Xây dựng bởi %s', 'laca'),
					$lacadev_link // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				);
				?>
			</p>
		</div>
	</div>
</footer>

<?php
$floating_zalo  = $social_urls['zalo'] ?? '';
$has_float_info = ($phone !== '' || $floating_zalo !== '');
?>
<div id="floating-contact-group" class="floating-contact-group<?php echo $has_float_info ? ' is-hidden' : ''; ?>">
	<a
		id="floating-back-to-top"
		class="floating-contact-btn"
		href="#header"
		aria-label="<?php esc_attr_e('Lên đầu trang', 'laca'); ?>"
	>
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<polyline points="18 15 12 9 6 15"></polyline>
		</svg>
	</a>
	<?php if ($phone !== ''): ?>
		<a
			id="floating-phone"
			class="floating-contact-btn"
			href="tel:<?php echo esc_attr(preg_replace('/[^0-9+]/', '', $phone)); ?>"
			aria-label="<?php esc_attr_e('Gọi điện liên hệ', 'laca'); ?>"
		>
			<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path>
			</svg>
		</a>
	<?php endif; ?>
	<?php if ($floating_zalo !== ''): ?>
		<a
			id="floating-zalo"
			class="floating-contact-btn"
			target="_blank"
			rel="noopener noreferrer"
			href="<?php echo esc_url($floating_zalo); ?>"
			aria-label="<?php esc_attr_e('Liên hệ qua Zalo', 'laca'); ?>"
		>
			<?php echo laca_footer_social_icon('zalo'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</a>
	<?php endif; ?>
</div>
<?php if ($has_float_info): ?>
	<button
		type="button"
		id="floating-contact-toggle"
		class="floating-contact-toggle"
		title="<?php esc_attr_e('Liên hệ nhanh', 'laca'); ?>"
		aria-label="<?php esc_attr_e('Mở danh sách liên hệ nhanh', 'laca'); ?>"
		aria-expanded="false"
		aria-controls="floating-contact-group"
	>
		<svg class="floating-contact-toggle__icon-open" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
		</svg>
		<svg class="floating-contact-toggle__icon-close" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
			<line x1="18" y1="6" x2="6" y2="18"></line>
			<line x1="6" y1="6" x2="18" y2="18"></line>
		</svg>
	</button>
<?php endif; ?>

</div><!-- /.wrapper -->

<?php wp_footer(); ?>
</body>
</html>
