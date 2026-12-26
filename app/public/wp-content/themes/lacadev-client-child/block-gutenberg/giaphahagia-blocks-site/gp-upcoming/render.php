<?php
/**
 * Render block lacadev/gp-upcoming.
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

$cardHtml = class_exists(PublicShortcodes::class)
	? PublicShortcodes::renderUpcomingAnniversaries([
		'count'    => isset($attributes['count']) ? (int) $attributes['count'] : 3,
		'heading'  => (string) ($attributes['heading'] ?? ''),
		'moreText' => (string) ($attributes['moreText'] ?? ''),
		'moreUrl'  => (string) ($attributes['moreUrl'] ?? ''),
	])
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-upcoming-section<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<?php echo $cardHtml; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
</section>
