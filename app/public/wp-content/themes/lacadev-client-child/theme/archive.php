<?php
/**
 * App Layout: layouts/app.php
 *
 * Archive / Tin tức template.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

global $wp_query;

$current_post_type = get_post_type() ?: 'post';

if (!empty($wp_query->posts)) {
	update_post_caches($wp_query->posts, $current_post_type, true, true);
	update_object_term_cache(wp_list_pluck($wp_query->posts, 'ID'), $current_post_type);
}
?>

<div class="archive-post laca-news-list-archive">
	<?php get_template_part('template-parts/page-hero'); ?>

	<div class="container-fluid">
		<?php
		$archive_cats = get_categories([
			'hide_empty' => true,
			'exclude'    => [1],
		]);
		if (!empty($archive_cats)):
			$cur_cat_id     = is_category() ? get_queried_object_id() : 0;
			$posts_page_id  = (int) get_option('page_for_posts');
			$posts_page_url = $posts_page_id > 0 ? get_permalink($posts_page_id) : home_url('/');
			?>
			<nav class="gp-archive-categories" aria-label="<?php esc_attr_e('Lọc theo chuyên mục', 'laca'); ?>">
				<a href="<?php echo esc_url($posts_page_url); ?>" class="gp-archive-cat-pill<?php echo !$cur_cat_id ? ' is-active' : ''; ?>">
					<?php esc_html_e('Tất cả', 'laca'); ?>
				</a>
				<?php foreach ($archive_cats as $ac): ?>
					<a href="<?php echo esc_url(get_category_link($ac->term_id)); ?>" class="gp-archive-cat-pill<?php echo $cur_cat_id === (int) $ac->term_id ? ' is-active' : ''; ?>">
						<?php echo esc_html($ac->name); ?>
					</a>
				<?php endforeach; ?>
			</nav>
		<?php endif; ?>

		<?php if (have_posts()): ?>
			<div id="archive-grid" class="laca-news-list__grid" aria-live="polite" aria-atomic="true">
				<?php
				while (have_posts()):
					the_post();
					get_template_part('template-parts/loop', 'post');
				endwhile;
				?>
			</div>

			<div id="archive-pagination">
				<?php
				if (function_exists('thePagination')) {
					thePagination();
				} else {
					the_posts_pagination();
				}
				?>
			</div>
		<?php else: ?>
			<div class="laca-news-list__empty">
				<p><?php esc_html_e('Chưa có bài viết nào trong chuyên mục này.', 'laca'); ?></p>
			</div>
		<?php endif; ?>
	</div>
</div>
