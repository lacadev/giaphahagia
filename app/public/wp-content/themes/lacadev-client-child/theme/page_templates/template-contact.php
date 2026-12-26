<?php
/**
 * Template Name: Trang Liên hệ
 *
 * App Layout: layouts/app.php
 *
 * Giữ tương thích ngược cho trang đang chọn template này; tái dùng renderer chung `laca_gp_render_contact_body()`.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

if (function_exists('wp_enqueue_style')) {
	wp_enqueue_style('block-gp-contact');
}
?>

<div class="contact-page-template">
	<?php get_template_part('template-parts/page-hero'); ?>

	<section class="contact-section">
		<div class="container-fluid">
			<?php
			while (have_posts()):
				the_post();
				$intro_content = trim((string) get_the_content());
				if ($intro_content !== ''):
					?>
					<div class="contact-page-template__intro entry-content">
						<?php the_content(); ?>
					</div>
					<?php
				endif;
			endwhile;

			if (function_exists('laca_gp_render_contact_body')) {
				echo laca_gp_render_contact_body(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			}
			?>
		</div>
	</section>
</div>
