<?php
/**
 * Render block lacadev/gp-hero.
 *
 * @var array<string, mixed> $attributes
 * @var string               $content
 */

if (!defined('ABSPATH')) {
	exit;
}

$eyebrow       = trim((string) ($attributes['eyebrow'] ?? ''));
$title         = trim((string) ($attributes['title'] ?? ''));
$lead          = trim((string) ($attributes['lead'] ?? ''));
$primaryText   = trim((string) ($attributes['primaryText'] ?? ''));
$primaryUrl    = trim((string) ($attributes['primaryUrl'] ?? '/gia-pha/'));
$secondaryText = trim((string) ($attributes['secondaryText'] ?? ''));
$secondaryUrl  = trim((string) ($attributes['secondaryUrl'] ?? '/gioi-thieu/'));
$mwStyle       = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-hero gp-home-hero--split<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-home-hero__grid">
			<div class="gp-home-hero__intro">
				<?php if ($eyebrow !== ''): ?>
					<p class="gp-eyebrow"><?php echo wp_kses_post($eyebrow); ?></p>
				<?php endif; ?>

				<?php if ($title !== ''): ?>
					<h1 class="gp-home-hero__title"><?php echo wp_kses_post($title); ?></h1>
				<?php endif; ?>

				<?php if ($lead !== ''): ?>
					<p class="gp-home-hero__lead"><?php echo wp_kses_post($lead); ?></p>
				<?php endif; ?>

				<?php if ($primaryText !== '' || $secondaryText !== ''): ?>
					<div class="gp-home-hero__actions">
						<?php if ($primaryText !== ''): ?>
							<a class="btn-pill btn-pill--primary" href="<?php echo esc_url($primaryUrl ?: '/gia-pha/'); ?>">
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/></svg>
								<span><?php echo wp_kses_post($primaryText); ?></span>
							</a>
						<?php endif; ?>
						<?php if ($secondaryText !== ''): ?>
							<a class="btn-pill btn-pill--outline" href="<?php echo esc_url($secondaryUrl ?: '/gioi-thieu/'); ?>">
								<?php echo wp_kses_post($secondaryText); ?>
							</a>
						<?php endif; ?>
					</div>
				<?php endif; ?>
			</div>

			<div class="gp-home-hero__altar">
				<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
		</div>
	</div>
</section>
