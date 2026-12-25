<?php
/**
 * Post Hero partial (dự phòng khi cần tiêu đề bài viết thu gọn).
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}
?>
<div class="post-hero">
	<div class="container">
		<h1 class="post-title"><?php echo esc_html(get_the_title()); ?></h1>
		<div class="post-meta">
			<span class="meta-item"><?php the_category(', '); ?></span>
			<span class="meta-separator" aria-hidden="true">&middot;</span>
			<span class="meta-item"><?php echo esc_html(get_the_date()); ?></span>
		</div>
	</div>
</div>
