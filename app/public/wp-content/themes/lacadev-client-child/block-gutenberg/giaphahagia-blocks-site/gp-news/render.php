<?php
/**
 * Render block lacadev/gp-news.
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Frontend\PublicShortcodes;

if (!defined('ABSPATH')) {
	exit;
}

$title = trim((string) ($attributes['title'] ?? ''));
if ($title === '') {
	$title = __('Tin tức & hoạt động', 'laca');
}

$moreText = trim((string) ($attributes['moreText'] ?? ''));
if ($moreText === '') {
	$moreText = __('Tất cả tin', 'laca');
}

$moreUrl = trim((string) ($attributes['moreUrl'] ?? '/tin-tuc/'));
$count = max(1, min(6, (int) ($attributes['count'] ?? 3)));

$mwStyle = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$lotus = function_exists('laca_gp_lotus_svg')
	? '<span class="gp-motif-lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => 30]) . '</span>'
	: '';
$newsHtml = class_exists(PublicShortcodes::class)
	? PublicShortcodes::renderLatestNews(['count' => $count])
	: '';

$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-news<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-sec-title">
			<?php echo $lotus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<h2 class="gp-sec-title__heading"><?php echo esc_html($title); ?></h2>
			<?php if ($moreUrl !== '') : ?>
				<a class="gp-sec-title__more" href="<?php echo esc_url($moreUrl); ?>">
					<?php echo esc_html($moreText); ?>
					<span aria-hidden="true">&rarr;</span>
				</a>
			<?php endif; ?>
		</div>
		<?php echo $newsHtml; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	</div>
</section>
