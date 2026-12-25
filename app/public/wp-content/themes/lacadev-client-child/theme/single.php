<?php
/**
 * App Layout: layouts/app.php
 *
 * Single blog post template — nội dung rộng tối đa ~760px, dùng theResponsivePostThumbnail().
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

get_template_part('template-parts/page-hero');
?>

<div class="gp-single-page">
	<div class="container-fluid">
		<?php while (have_posts()): the_post(); ?>
			<article id="post-<?php the_ID(); ?>" <?php post_class('gp-single-article'); ?>>
				<?php if (has_post_thumbnail()): ?>
					<figure class="gp-single-article__featured">
						<?php
						if (function_exists('theResponsivePostThumbnail')) {
							theResponsivePostThumbnail('full', [
								'class'         => 'gp-single-article__img',
								'fetchpriority' => 'high',
								'loading'       => 'eager',
							]);
						} else {
							the_post_thumbnail('large', ['class' => 'gp-single-article__img']);
						}
						?>
					</figure>
				<?php endif; ?>

				<div class="entry-content gp-single-article__content">
					<?php the_content(); ?>
				</div>

				<footer class="gp-single-article__footer">
					<?php get_template_part('template-parts/share_box'); ?>
				</footer>
			</article>

			<?php
			$cur_cats = wp_get_post_categories(get_the_ID());
			if (!empty($cur_cats)):
				$related_query = new WP_Query([
					'category__in'           => $cur_cats,
					'post__not_in'           => [get_the_ID()],
					'posts_per_page'         => 3,
					'no_found_rows'          => true,
					'update_post_meta_cache' => true,
					'update_post_term_cache' => true,
				]);
				if ($related_query->have_posts()):
					?>
					<section class="gp-related-posts" aria-labelledby="gp-related-heading">
						<h2 id="gp-related-heading" class="gp-related-posts__title">
							<?php esc_html_e('Bài viết liên quan', 'laca'); ?>
						</h2>
						<div class="laca-news-list__grid">
							<?php
							while ($related_query->have_posts()):
								$related_query->the_post();
								get_template_part('template-parts/loop', 'post');
							endwhile;
							wp_reset_postdata();
							?>
						</div>
					</section>
					<?php
				endif;
			endif;

			if (comments_open() || get_comments_number()):
				comments_template();
			endif;
			?>
		<?php endwhile; ?>
	</div>
</div>
