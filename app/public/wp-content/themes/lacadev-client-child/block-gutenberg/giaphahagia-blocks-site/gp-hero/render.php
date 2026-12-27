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

$eyebrow           = trim((string) ($attributes['eyebrow'] ?? ''));
$title             = trim((string) ($attributes['title'] ?? ''));
$lead              = trim((string) ($attributes['lead'] ?? ''));
$primaryText       = trim((string) ($attributes['primaryText'] ?? ''));
$primaryUrl        = trim((string) ($attributes['primaryUrl'] ?? '/gia-pha/members?view=list'));
$secondaryText     = trim((string) ($attributes['secondaryText'] ?? ''));
$secondaryUrl      = trim((string) ($attributes['secondaryUrl'] ?? '/gia-pha/members?view=tree'));
$showSearch        = !isset($attributes['showSearch']) || (bool) $attributes['showSearch'];
$searchLabel       = trim((string) ($attributes['searchLabel'] ?? ''));
if ($searchLabel === '') {
	$searchLabel = __('Tìm người trong gia phả', 'laca');
}
$searchPlaceholder = trim((string) ($attributes['searchPlaceholder'] ?? ''));
if ($searchPlaceholder === '') {
	$searchPlaceholder = __('Nhập họ tên cần tìm (có hoặc không dấu)…', 'laca');
}
$searchActionUrl   = home_url('/gia-pha/members');
$mwStyle           = function_exists('laca_gp_block_maxwidth_style')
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
							<a class="btn-pill btn-pill--primary" href="<?php echo esc_url($primaryUrl ?: '/gia-pha/members?view=list'); ?>">
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
								<span><?php echo wp_kses_post($primaryText); ?></span>
							</a>
						<?php endif; ?>
						<?php if ($secondaryText !== ''): ?>
							<a class="btn-pill btn-pill--outline" href="<?php echo esc_url($secondaryUrl ?: '/gia-pha/members?view=tree'); ?>">
								<?php echo wp_kses_post($secondaryText); ?>
							</a>
						<?php endif; ?>
					</div>
				<?php endif; ?>

				<?php if ($showSearch): ?>
					<form class="gp-home-hero__search" role="search" method="get" action="<?php echo esc_url($searchActionUrl); ?>">
						<input type="hidden" name="view" value="list">
						<label class="gp-home-hero__search-label" for="gp-hero-search-q">
							<?php echo esc_html($searchLabel); ?>
						</label>
						<div class="gp-home-hero__search-row">
							<input
								id="gp-hero-search-q"
								class="gp-home-hero__search-input"
								type="search"
								name="q"
								placeholder="<?php echo esc_attr($searchPlaceholder); ?>"
								autocomplete="off"
							>
							<button type="submit" class="btn-pill btn-pill--primary gp-home-hero__search-btn">
								<?php esc_html_e('Tìm', 'laca'); ?>
							</button>
						</div>
					</form>
				<?php endif; ?>
			</div>

			<div class="gp-home-hero__altar">
				<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			</div>
		</div>
	</div>
</section>
