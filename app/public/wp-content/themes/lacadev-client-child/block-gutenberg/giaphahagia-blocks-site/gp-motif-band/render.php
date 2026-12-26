<?php
/**
 * Render block lacadev/gp-motif-band (dải răng lược tràn viền).
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Frontend\PublicShortcodes;

if (!defined('ABSPATH')) {
	exit;
}

$variant = sanitize_key((string) ($attributes['variant'] ?? 'dai'));
if ($variant !== 'dai') {
	$variant = 'dai';
}

if (class_exists(PublicShortcodes::class)) {
	echo PublicShortcodes::renderMotif(['variant' => $variant]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
} elseif (function_exists('laca_gp_band_svg')) {
	echo '<div class="gp-motif-band" aria-hidden="true">' . laca_gp_band_svg(['width' => 1400, 'height' => 14]) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
}
