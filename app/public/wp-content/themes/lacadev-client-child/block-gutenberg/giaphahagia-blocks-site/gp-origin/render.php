<?php
/**
 * Render block lacadev/gp-origin.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
	exit;
}

$eyebrow = (string) ($attributes['eyebrow'] ?? __('Cội nguồn', 'laca'));
$title = (string) ($attributes['title'] ?? __('Cội nguồn và truyền thống dòng họ', 'laca'));
$body = (string) ($attributes['content'] ?? '');
$buttonText = (string) ($attributes['buttonText'] ?? __('Đọc lịch sử dòng họ', 'laca'));
$buttonUrl = (string) ($attributes['buttonUrl'] ?? '/gioi-thieu/');
$coupletLine1 = (string) ($attributes['coupletLine1'] ?? '');
$coupletLine2 = (string) ($attributes['coupletLine2'] ?? '');
$coupletCaption = (string) ($attributes['coupletCaption'] ?? '');

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-intro<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-home-intro__grid">
			<div class="gp-home-intro__text">
				<?php if ($eyebrow !== '') : ?>
					<p class="gp-eyebrow"><?php echo wp_kses_post($eyebrow); ?></p>
				<?php endif; ?>

				<?php if ($title !== '') : ?>
					<h2 class="gp-home-intro__heading"><?php echo wp_kses_post($title); ?></h2>
				<?php endif; ?>

				<?php if ($body !== '') : ?>
					<div class="gp-home-intro__body"><?php echo wp_kses_post($body); ?></div>
				<?php endif; ?>

				<?php if ($buttonText !== '' && $buttonUrl !== '') : ?>
					<p class="gp-home-intro__action">
						<a class="btn-pill btn-pill--outline" href="<?php echo esc_url($buttonUrl); ?>">
							<?php echo esc_html(wp_strip_all_tags($buttonText)); ?>
							<span aria-hidden="true">&rarr;</span>
						</a>
					</p>
				<?php endif; ?>
			</div>

			<?php if ($coupletLine1 !== '' || $coupletLine2 !== '' || $coupletCaption !== '') : ?>
				<div class="gp-home-couplet">
					<?php if ($coupletLine1 !== '' || $coupletLine2 !== '') : ?>
						<p class="gp-home-couplet__poem">
							<?php
							echo wp_kses_post($coupletLine1);
							if ($coupletLine1 !== '' && $coupletLine2 !== '') {
								echo '<br>';
							}
							echo wp_kses_post($coupletLine2);
							?>
						</p>
					<?php endif; ?>
					<?php if ($coupletCaption !== '') : ?>
						<p class="gp-home-couplet__caption"><?php echo wp_kses_post($coupletCaption); ?></p>
					<?php endif; ?>
				</div>
			<?php endif; ?>
		</div>
	</div>
</section>
