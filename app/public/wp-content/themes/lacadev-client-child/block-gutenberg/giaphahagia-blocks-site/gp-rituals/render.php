<?php
/**
 * Render block lacadev/gp-rituals.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
	exit;
}

$eyebrow = trim((string) ($attributes['eyebrow'] ?? ''));
$title = trim((string) ($attributes['title'] ?? ''));
if ($title === '') {
	$title = __('Các ngày lễ trọng', 'laca');
}

$items = isset($attributes['items']) && is_array($attributes['items'])
	? $attributes['items']
	: [];

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$lotus = function_exists('laca_gp_lotus_svg')
	? '<span class="gp-motif-lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => 30]) . '</span>'
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-rituals<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<?php if ($eyebrow !== '') : ?>
			<p class="gp-eyebrow gp-home-rituals__eyebrow"><?php echo wp_kses_post($eyebrow); ?></p>
		<?php endif; ?>

		<div class="gp-sec-title">
			<?php echo $lotus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<h2 class="gp-sec-title__heading"><?php echo wp_kses_post($title); ?></h2>
		</div>

		<?php if (!empty($items)) : ?>
			<div class="gp-home-rituals__grid">
				<?php foreach ($items as $item) : ?>
					<?php
					if (!is_array($item)) {
						continue;
					}
					$itemTitle = (string) ($item['title'] ?? '');
					$itemWhen = (string) ($item['when'] ?? '');
					$itemDesc = (string) ($item['desc'] ?? '');
					?>
					<article class="gp-ritual-card">
						<?php echo $lotus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<?php if ($itemTitle !== '') : ?>
							<h3 class="gp-ritual-card__title"><?php echo wp_kses_post($itemTitle); ?></h3>
						<?php endif; ?>
						<?php if ($itemWhen !== '') : ?>
							<p class="gp-ritual-card__when"><?php echo wp_kses_post($itemWhen); ?></p>
						<?php endif; ?>
						<?php if ($itemDesc !== '') : ?>
							<p class="gp-ritual-card__desc"><?php echo wp_kses_post($itemDesc); ?></p>
						<?php endif; ?>
					</article>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>
	</div>
</section>
