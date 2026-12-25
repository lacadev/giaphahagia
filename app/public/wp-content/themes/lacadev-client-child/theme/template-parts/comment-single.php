<?php
/**
 * Single Comment Template.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$comment     = $args['comment'] ?? null;
$depth       = $args['depth'] ?? 1;
$passed_args = $args['args'] ?? [];

if (!$comment) {
	return;
}

$tag       = (isset($passed_args['style']) && 'div' === $passed_args['style']) ? 'div' : 'li';
$add_below = 'div-comment';
?>
<<?php echo esc_attr($tag); ?> <?php comment_class(empty($passed_args['has_children']) ? 'custom-comment' : 'parent custom-comment'); ?> id="comment-<?php comment_ID(); ?>">
	<article id="div-comment-<?php comment_ID(); ?>" class="comment-body">
		<header class="comment-meta">
			<div class="comment-author vcard">
				<?php
				$avatar_size = isset($passed_args['avatar_size']) ? (int) $passed_args['avatar_size'] : 48;
				if ($avatar_size > 0) {
					echo get_avatar($comment, $avatar_size);
				}
				?>
				<span class="author-name"><?php echo wp_kses_post(get_comment_author_link($comment)); ?></span>
			</div>

			<div class="comment-metadata">
				<a href="<?php echo esc_url(get_comment_link($comment, $passed_args)); ?>">
					<time datetime="<?php comment_time('c'); ?>">
						<?php
						printf(
							/* translators: %s: khoảng thời gian trước */
							esc_html__('%s trước', 'laca'),
							esc_html(human_time_diff(get_comment_time('U'), current_time('timestamp')))
						);
						?>
					</time>
				</a>
			</div>
		</header>

		<?php if ('0' === (string) $comment->comment_approved): ?>
			<p class="comment-awaiting-moderation"><?php esc_html_e('Bình luận của bạn đang chờ duyệt.', 'laca'); ?></p>
		<?php endif; ?>

		<div class="comment-content">
			<?php comment_text(); ?>
		</div>

		<div class="comment-actions">
			<?php
			comment_reply_link(
				array_merge(
					$passed_args,
					[
						'add_below' => $add_below,
						'depth'     => $depth,
						'max_depth' => $passed_args['max_depth'] ?? 5,
						'before'    => '<div class="reply">',
						'after'     => '</div>',
					]
				)
			);
			?>
		</div>
	</article>
