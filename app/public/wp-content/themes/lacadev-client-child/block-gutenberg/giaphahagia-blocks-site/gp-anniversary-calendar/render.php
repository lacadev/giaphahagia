<?php
/**
 * Render block lacadev/gp-anniversary-calendar.
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Frontend\PublicShortcodes;

if (!defined('ABSPATH')) {
	exit;
}

$showUndated = !isset($attributes['showUndated']) || (bool) $attributes['showUndated'];

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$calendarHtml = class_exists(PublicShortcodes::class)
	? PublicShortcodes::renderAnniversaryCalendar(['showUndated' => $showUndated])
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-anniversary-calendar<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<?php echo $calendarHtml; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
</section>
