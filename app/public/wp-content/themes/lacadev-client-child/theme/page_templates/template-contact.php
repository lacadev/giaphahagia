<?php
/**
 * Template Name: Trang Liên hệ
 *
 * App Layout: layouts/app.php
 *
 * Bố cục 2 cột: thông tin liên hệ + bản đồ từ Laca Theme bên trái,
 * form liên hệ dùng shortcode [laca_contact_form] của parent theme bên phải.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$getOpt = static function (string $key): mixed {
	return function_exists('getOption') ? getOption($key) : (function_exists('carbon_get_theme_option') ? carbon_get_theme_option($key) : '');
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
	'youtube'  => ['label' => 'YouTube',  'url' => trim((string) $getOpt('youtube'))],
	'tiktok'   => ['label' => 'TikTok',   'url' => trim((string) $getOpt('tiktok'))],
	'zalo'     => ['label' => 'Zalo',     'url' => trim((string) $getOpt('zalo'))],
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
?>

<div class="contact-page-template">
	<?php get_template_part('template-parts/page-hero'); ?>

	<section class="contact-section">
		<div class="container-fluid">
			<?php
			while (have_posts()):
				the_post();
				$intro_content = trim((string) get_the_content());
				if ($intro_content !== ''):
					?>
					<div class="contact-page-template__intro entry-content">
						<?php the_content(); ?>
					</div>
					<?php
				endif;
			endwhile;
			?>

			<div class="contact-grid">
				<div class="contact-info">
					<div class="contact-card">
						<h2 class="contact-card__title"><?php esc_html_e('Thông tin ban liên lạc', 'laca'); ?></h2>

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
								<?php foreach ($socials as $key => $social): ?>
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

					<?php if ($googlemap !== ''): ?>
						<div class="contact-map">
							<?php echo wp_kses($googlemap, $allowed_iframe); ?>
						</div>
					<?php endif; ?>
				</div>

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
			</div>
		</div>
	</section>
</div>
