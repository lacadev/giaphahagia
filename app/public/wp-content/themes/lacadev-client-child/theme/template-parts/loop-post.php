<?php
/**
 * Thẻ bài viết / trang dùng chung cho archive, bài liên quan và kết quả tìm kiếm.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$post_id    = get_the_ID();
$post_url   = (string) get_permalink($post_id);
$post_title = (string) get_the_title($post_id);

$cats     = get_post_type($post_id) === 'post' ? get_the_terms($post_id, 'category') : false;
$cat_name = '';
$cat_link = '';
if (!empty($cats) && !is_wp_error($cats)) {
	$filtered_cats = array_filter($cats, static fn($c) => (int) $c->term_id !== 1);
	if (!empty($filtered_cats)) {
		$first_cat = reset($filtered_cats);
		$cat_name  = (string) $first_cat->name;
		$link      = get_term_link($first_cat);
		if (!is_wp_error($link)) {
			$cat_link = (string) $link;
		}
	}
}

$excerpt_raw = has_excerpt($post_id)
	? get_the_excerpt($post_id)
	: wp_strip_all_tags(get_the_content('', false, $post_id));
$excerpt = wp_trim_words($excerpt_raw, 22, '…');

$has_thumb   = has_post_thumbnail($post_id);
$default_img = function_exists('getOption') ? getOption('default_image') : 0;
?>
<article class="laca-news-list__item">
	<a href="<?php echo esc_url($post_url); ?>" class="laca-news-list__thumb-link" tabindex="-1" aria-hidden="true">
		<div class="laca-news-list__thumb">
			<?php if ($has_thumb || !empty($default_img)): ?>
				<?php
				if (function_exists('theResponsivePostThumbnail')) {
					theResponsivePostThumbnail('tablet', [
						'class'    => 'laca-news-list__img',
						'loading'  => 'lazy',
						'decoding' => 'async',
						'alt'      => '',
					]);
				} else {
					echo wp_get_attachment_image($has_thumb ? get_post_thumbnail_id($post_id) : (int) $default_img, 'medium_large', false, [
						'class'    => 'laca-news-list__img',
						'loading'  => 'lazy',
						'decoding' => 'async',
						'alt'      => '',
					]);
				}
				?>
			<?php else: ?>
				<div class="laca-news-list__img-placeholder" aria-hidden="true">
					<?php
					if (function_exists('laca_gp_lotus_svg')) {
						echo laca_gp_lotus_svg(['size' => 56]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
					}
					?>
				</div>
			<?php endif; ?>
		</div>
	</a>

	<div class="laca-news-list__content">
		<div class="laca-news-list__meta">
			<?php if ($cat_name !== '' && $cat_link !== ''): ?>
				<a href="<?php echo esc_url($cat_link); ?>" class="laca-news-list__cat"><?php echo esc_html($cat_name); ?></a>
			<?php endif; ?>
			<time class="laca-news-list__date" datetime="<?php echo esc_attr(get_the_date('c', $post_id)); ?>">
				<?php echo esc_html(get_the_date('', $post_id)); ?>
			</time>
		</div>

		<h2 class="laca-news-list__item-title">
			<a href="<?php echo esc_url($post_url); ?>"><?php echo esc_html($post_title); ?></a>
		</h2>

		<?php if ($excerpt !== ''): ?>
			<p class="laca-news-list__excerpt"><?php echo esc_html($excerpt); ?></p>
		<?php endif; ?>
	</div>
</article>
