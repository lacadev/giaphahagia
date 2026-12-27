<?php
/**
 * Render block lacadev/gp-cta.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
	exit;
}

$title = (string) ($attributes['title'] ?? __('Tra cứu cây gia phả trực tuyến', 'laca'));
$desc = (string) ($attributes['desc'] ?? __('Tìm cha ông, xem cách xưng hô giữa hai người trong họ.', 'laca'));
$buttonText = (string) ($attributes['buttonText'] ?? __('Danh sách thành viên', 'laca'));
$buttonUrl = (string) ($attributes['buttonUrl'] ?? '/gia-pha/members?view=list');
$showDrum = !isset($attributes['showDrum']) || (bool) $attributes['showDrum'];

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$drum = ($showDrum && function_exists('laca_gp_drum_svg'))
	? '<span class="gp-motif-drum" aria-hidden="true">' . laca_gp_drum_svg(['size' => 420, 'rings' => 3]) . '</span>'
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-cta<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-home-cta__box">
			<?php echo $drum; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<div class="gp-home-cta__inner">
				<?php if ($title !== '') : ?>
					<h2 class="gp-home-cta__title"><?php echo wp_kses_post($title); ?></h2>
				<?php endif; ?>
				<?php if ($desc !== '') : ?>
					<p class="gp-home-cta__desc"><?php echo wp_kses_post($desc); ?></p>
				<?php endif; ?>
				<?php if ($buttonText !== '' && $buttonUrl !== '') : ?>
					<div class="gp-home-cta__actions">
						<a class="btn-pill btn-pill--white" href="<?php echo esc_url($buttonUrl); ?>">
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>
							<span><?php echo esc_html(wp_strip_all_tags($buttonText)); ?></span>
						</a>
					</div>
				<?php endif; ?>
			</div>
		</div>
	</div>
</section>
