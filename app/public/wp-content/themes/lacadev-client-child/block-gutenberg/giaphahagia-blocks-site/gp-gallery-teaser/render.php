<?php
/**
 * Render block lacadev/gp-gallery-teaser (Album ảnh mới trên trang chủ — GP-09 R4, GP-18, GP-18b).
 *
 * - Hiển thị số album đã duyệt mới nhất theo từng thiết bị (PC / Tablet / Mobile, 1–8): 1 ảnh bìa vuông + số ảnh còn lại ở góc.
 * - Lưới PC 3–4 cột (chọn trong editor), Tablet 3 cột, Mobile 2 cột.
 * - Bấm thẻ → /thu-vien-anh/?album=<id> (mở thẳng album trong trình xem).
 * - Khi chưa có album: ẩn hoàn toàn ngoài frontend; trong editor vẫn hiện gợi ý + link quản lý.
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Models\GalleryAlbumRepository;

if (!defined('ABSPATH')) {
	exit;
}

$title = trim((string) ($attributes['title'] ?? ''));
if ($title === '') {
	$title = __('Hình ảnh dòng họ', 'laca');
}

$moreText = trim((string) ($attributes['moreText'] ?? ''));
if ($moreText === '') {
	$moreText = __('Xem thư viện', 'laca');
}

$moreUrl     = trim((string) ($attributes['moreUrl'] ?? '/thu-vien-anh/'));
$countPc     = max(1, min(8, (int) ($attributes['count'] ?? 4)));
$countTablet = max(1, min(8, (int) ($attributes['countTablet'] ?? 3)));
$countMobile = max(1, min(8, (int) ($attributes['countMobile'] ?? 4)));
$limit       = max($countPc, $countTablet, $countMobile);
$columns     = in_array((int) ($attributes['columns'] ?? 4), [3, 4], true) ? (int) $attributes['columns'] : 4;
$showMeta    = !isset($attributes['showMeta']) || (bool) $attributes['showMeta'];
$mwStyle     = function_exists('laca_gp_block_maxwidth_style')
	? laca_gp_block_maxwidth_style($attributes)
	: '';

$isEditorRender = is_admin() || (defined('REST_REQUEST') && REST_REQUEST && current_user_can('edit_posts'));
$canView        = PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW);
$signingUserId  = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
$isAdmin        = Capabilities::can(Capabilities::CAP_MANAGE);

$albums = [];
if ($canView) {
	$paged  = GalleryAlbumRepository::paginateAlbums(
		1,
		$limit,
		null,
		$signingUserId,
		['status' => GalleryAlbumRepository::STATUS_APPROVED],
		$isAdmin
	);
	$albums = is_array($paged['items'] ?? null) ? $paged['items'] : [];
}

if ($albums === []) {
	if (!$isEditorRender) {
		return;
	}
	$extraClass = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
	?>
	<section class="container-fluid gp-home-gallery-teaser gp-home-gallery-teaser--editor-empty<?php echo esc_attr($extraClass); ?>">
		<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
			<div class="gp-gallery-teaser__empty-hint">
				<strong><?php echo esc_html($title); ?></strong>
				<p><?php esc_html_e('Chưa có album ảnh đã duyệt. Khối này sẽ tự động ẩn ngoài trang chủ cho đến khi có album.', 'laca'); ?></p>
				<?php if (Capabilities::can(Capabilities::CAP_MANAGE)) : ?>
					<a class="btn-pill btn-pill--primary" href="<?php echo esc_url(admin_url('admin.php?page=giapha-gallery')); ?>">
						<?php esc_html_e('Quản lý thư viện ảnh', 'laca'); ?>
					</a>
				<?php endif; ?>
			</div>
		</div>
	</section>
	<?php
	return;
}

$galleryBaseUrl = $moreUrl !== '' ? $moreUrl : home_url('/thu-vien-anh/');
$lotus          = function_exists('laca_gp_lotus_svg')
	? '<span class="gp-motif-lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => 30]) . '</span>'
	: '';
$extraClass     = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';
?>
<section class="container-fluid gp-home-gallery-teaser<?php echo esc_attr($extraClass); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-sec-title">
			<?php echo $lotus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<h2 class="gp-sec-title__heading"><?php echo esc_html($title); ?></h2>
			<?php if ($moreUrl !== '') : ?>
				<a class="gp-sec-title__more" href="<?php echo esc_url($moreUrl); ?>">
					<?php echo esc_html($moreText); ?>
					<span aria-hidden="true">&rarr;</span>
				</a>
			<?php endif; ?>
		</div>

		<div class="gp-gallery-teaser__grid" style="<?php echo esc_attr('--gp-teaser-cols:' . $columns); ?>">
			<?php foreach (array_values($albums) as $idx => $album) : ?>
				<?php
				$imgs        = is_array($album['images'] ?? null) ? $album['images'] : [];
				$imgCount    = (int) ($album['image_count'] ?? count($imgs));
				$viewCount   = (int) ($album['view_count'] ?? 0);
				$cover       = $imgs[0] ?? null;
				$coverUrl    = is_array($cover) ? (string) (($cover['thumb_url'] ?? '') ?: ($cover['image_url'] ?? '')) : '';
				$coverAlt    = is_array($cover) ? (string) (($cover['title'] ?? '') ?: ($album['title'] ?? '')) : (string) ($album['title'] ?? '');
				$restCnt     = max(0, $imgCount - 1);
				$albumUrl    = add_query_arg('album', (string) $album['id'], $galleryBaseUrl);
				$cardClasses = ['gp-gallery-teaser__card'];
				if ($idx >= $countPc) {
					$cardClasses[] = 'gp-gallery-teaser__card--hide-pc';
				}
				if ($idx >= $countTablet) {
					$cardClasses[] = 'gp-gallery-teaser__card--hide-tablet';
				}
				if ($idx >= $countMobile) {
					$cardClasses[] = 'gp-gallery-teaser__card--hide-mobile';
				}
				$metaParts = array_filter([
					!empty($album['category']) ? (string) $album['category'] : '',
					!empty($album['event_date']) ? (string) $album['event_date'] : '',
					sprintf(
						/* translators: %d: số lượng ảnh trong album */
						__('%d ảnh', 'laca'),
						$imgCount
					),
					sprintf(
						/* translators: %s: số lượt xem đã định dạng */
						_n('%s lượt xem', '%s lượt xem', $viewCount, 'laca'),
						number_format_i18n($viewCount)
					),
				]);
				?>
				<a class="<?php echo esc_attr(implode(' ', $cardClasses)); ?>" href="<?php echo esc_url($albumUrl); ?>">
					<?php if ($cover !== null && $coverUrl !== '') : ?>
						<div class="gp-gallery-teaser__media">
							<img
								src="<?php echo esc_url($coverUrl); ?>"
								alt="<?php echo esc_attr($coverAlt); ?>"
								loading="lazy"
								decoding="async"
							>
							<?php if ($restCnt > 0) : ?>
								<span class="gp-gallery-teaser__count">
									<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<rect x="3" y="7" width="14" height="13" rx="2"></rect>
										<path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"></path>
									</svg>
									<span aria-hidden="true">+<?php echo esc_html((string) $restCnt); ?></span>
									<span class="screen-reader-text">
										<?php
										echo esc_html(
											sprintf(
												/* translators: %d: số ảnh còn lại trong album */
												_n('Còn %d ảnh nữa', 'Còn %d ảnh nữa', $restCnt, 'laca'),
												$restCnt
											)
										);
										?>
									</span>
								</span>
							<?php endif; ?>
						</div>
					<?php else : ?>
						<div class="gp-gallery-teaser__media gp-gallery-teaser__media--empty">
							<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<rect x="3" y="5" width="18" height="14" rx="2"></rect>
								<circle cx="8.5" cy="10" r="1.5"></circle>
								<path d="M21 15l-5-5L5 19"></path>
							</svg>
							<span><?php esc_html_e('Chưa có ảnh', 'laca'); ?></span>
						</div>
					<?php endif; ?>
					<div class="gp-gallery-teaser__body">
						<h3 class="gp-gallery-teaser__title"><?php echo esc_html((string) $album['title']); ?></h3>
						<?php if ($showMeta && $metaParts !== []) : ?>
							<span class="gp-gallery-teaser__meta"><?php echo esc_html(implode(' · ', $metaParts)); ?></span>
						<?php endif; ?>
					</div>
				</a>
			<?php endforeach; ?>
		</div>
	</div>
</section>
