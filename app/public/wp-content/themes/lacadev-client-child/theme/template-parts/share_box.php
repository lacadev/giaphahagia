<?php
/**
 * Khối chia sẻ bài viết (dùng link thật + data-share-popup cho share-popup.js).
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
	exit;
}

$share_url   = rawurlencode((string) get_permalink());
$share_title = rawurlencode((string) get_the_title());
$fb_url      = 'https://www.facebook.com/sharer/sharer.php?u=' . $share_url;
$x_url       = 'https://twitter.com/intent/tweet?url=' . $share_url . '&text=' . $share_title;
?>
<div class="share-post-clean">
	<span class="share-label"><?php esc_html_e('Chia sẻ bài viết:', 'laca'); ?></span>
	<ul class="social-share-links">
		<li class="facebook">
			<a
				href="<?php echo esc_url($fb_url); ?>"
				data-share-popup
				target="_blank"
				rel="noopener noreferrer"
				aria-label="<?php esc_attr_e('Chia sẻ lên Facebook', 'laca'); ?>"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<path d="M12 2C6.477 2 2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.879V14.89h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.989C18.343 21.129 22 16.99 22 12c0-5.523-4.477-10-10-10z"/>
				</svg>
			</a>
		</li>
		<li class="twitter">
			<a
				href="<?php echo esc_url($x_url); ?>"
				data-share-popup
				target="_blank"
				rel="noopener noreferrer"
				aria-label="<?php esc_attr_e('Chia sẻ lên X', 'laca'); ?>"
			>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
				</svg>
			</a>
		</li>
	</ul>
</div>
