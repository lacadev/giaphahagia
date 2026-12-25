<?php
/**
 * App Layout: layouts/app.php
 *
 * Default page template.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

if (!is_front_page() && is_page()):
	get_template_part('template-parts/page-hero');
endif;

if (is_front_page()):
	while (have_posts()):
		the_post();
		the_content();
	endwhile;
else:
	?>
	<div class="gp-page-body">
		<div class="entry-content gp-prose">
			<?php
			while (have_posts()):
				the_post();
				the_content();
			endwhile;
			?>
		</div>
	</div>
	<?php
endif;
