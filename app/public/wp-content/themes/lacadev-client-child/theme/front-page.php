<?php
/**
 * App Layout: layouts/app.php
 *
 * Front Page template — chỉ render nội dung block (bố cục được dựng từ các section trong trình soạn thảo).
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}
?>

<div class="entry-content gp-home">
	<?php
	while (have_posts()):
		the_post();
		the_content();
	endwhile;
	?>
</div>
