<?php
/**
 * Page Hero dùng chung cho trang con, bài viết và trang chuyên mục.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$title   = '';
$excerpt = '';

if (is_archive()) {
	if (is_post_type_archive()) {
		$title = (string) post_type_archive_title('', false);
	} elseif (is_category()) {
		$title = (string) single_cat_title('', false);
	} elseif (is_tag()) {
		$title = (string) single_tag_title('', false);
	} else {
		$title = (string) get_the_archive_title();
	}
	$excerpt = (string) get_the_archive_description();
} elseif (is_home()) {
	$title         = (string) single_post_title('', false);
	$posts_page_id = (int) get_option('page_for_posts');
	if ($posts_page_id > 0) {
		if ($title === '') {
			$title = (string) get_the_title($posts_page_id);
		}
		if (has_excerpt($posts_page_id)) {
			$excerpt = (string) get_the_excerpt($posts_page_id);
		}
	}
	if ($title === '') {
		$title = __('Tin tức', 'laca');
	}
} else {
	$title = (string) get_the_title();
	if (has_excerpt()) {
		$excerpt = (string) get_the_excerpt();
	}
}

$hide_breadcrumb = is_page()
	&& function_exists('carbon_get_post_meta')
	&& (bool) carbon_get_post_meta(get_the_ID(), 'hide_breadcrumb');
?>

<div class="page-hero">
	<?php if (function_exists('laca_gp_drum_svg')): ?>
		<span class="page-hero__drum" aria-hidden="true">
			<?php echo laca_gp_drum_svg(['size' => 360, 'rings' => 3]); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
		</span>
	<?php endif; ?>
	<div class="container-fluid page-hero__inner">
		<div class="hero-content">
			<?php if (!$hide_breadcrumb && (function_exists('laca_seo_breadcrumbs') || function_exists('rank_math_the_breadcrumbs'))): ?>
				<div class="page-hero__breadcrumb">
					<?php
					if (function_exists('laca_seo_breadcrumbs')) {
						laca_seo_breadcrumbs();
					} elseif (function_exists('rank_math_the_breadcrumbs')) {
						rank_math_the_breadcrumbs();
					}
					?>
				</div>
			<?php endif; ?>

			<h1 class="page-title"><?php echo esc_html($title); ?></h1>

			<?php
			if (is_singular('post')):
				$post_id   = get_the_ID();
				$post_cats = get_the_terms($post_id, 'category');
				$cat_obj   = null;
				if (!empty($post_cats) && !is_wp_error($post_cats)) {
					$filtered = array_filter($post_cats, static fn($c) => (int) $c->term_id !== 1);
					if (!empty($filtered)) {
						$cat_obj = reset($filtered);
					}
				}
				$post_obj     = get_post();
				$word_count   = $post_obj ? str_word_count(wp_strip_all_tags($post_obj->post_content)) : 0;
				$reading_time = max(1, (int) ceil($word_count / 200));
				?>
				<div class="page-hero__meta">
					<?php if ($cat_obj): ?>
						<a href="<?php echo esc_url(get_term_link($cat_obj)); ?>" class="page-hero__meta-cat">
							<?php echo esc_html($cat_obj->name); ?>
						</a>
					<?php endif; ?>
					<span class="page-hero__meta-item">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
						<?php echo esc_html(get_the_date()); ?>
					</span>
					<span class="page-hero__meta-item">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
						<?php
						printf(
							/* translators: %d: số phút đọc */
							esc_html__('%d phút đọc', 'laca'),
							(int) $reading_time
						);
						?>
					</span>
				</div>
			<?php elseif ($excerpt !== ''): ?>
				<div class="page-excerpt">
					<?php echo wp_kses_post($excerpt); ?>
				</div>
			<?php endif; ?>
		</div>
	</div>
</div>
