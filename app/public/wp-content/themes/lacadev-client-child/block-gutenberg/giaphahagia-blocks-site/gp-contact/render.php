<?php
/**
 * Render block lacadev/gp-contact.
 *
 * @var array<string, mixed> $attributes
 */

if (!defined('ABSPATH')) {
	exit;
}

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$bodyHtml = function_exists('laca_gp_render_contact_body')
	? laca_gp_render_contact_body([
		'infoTitle' => (string) ($attributes['infoTitle'] ?? ''),
		'showMap'   => !isset($attributes['showMap']) || (bool) $attributes['showMap'],
		'showForm'  => !isset($attributes['showForm']) || (bool) $attributes['showForm'],
	])
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-contact<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<?php echo $bodyHtml; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
</section>
