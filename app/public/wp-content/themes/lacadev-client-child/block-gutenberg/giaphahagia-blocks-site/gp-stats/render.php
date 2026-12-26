<?php
/**
 * Render block lacadev/gp-stats.
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Frontend\PublicShortcodes;

if (!defined('ABSPATH')) {
	exit;
}

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$items = isset($attributes['items']) && is_array($attributes['items'])
	? $attributes['items']
	: [];

$statsHtml = class_exists(PublicShortcodes::class)
	? PublicShortcodes::renderStats(['items' => $items])
	: '';

if ($statsHtml === '') {
	return;
}

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-stats<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<?php echo $statsHtml; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
</section>
