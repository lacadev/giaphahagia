<?php
/**
 * Render block lacadev/gp-gallery-teaser (Album ảnh mới trên trang chủ — GP-09 R4).
 *
 * - Hiển thị N album đã duyệt mới nhất (2–6, mặc định 3), dùng lại lưới ghép 4 ảnh + "+N".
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

$moreUrl  = trim((string) ($attributes['moreUrl'] ?? '/thu-vien-anh/'));
$count    = max(2, min(6, (int) ($attributes['count'] ?? 3)));
$showMeta = !isset($attributes['showMeta']) || (bool) $attributes['showMeta'];
$mwStyle  = function_exists('laca_gp_block_maxwidth_style')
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
		$count,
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

		<div class="gp-gallery-teaser__grid">
			<?php foreach ($albums as $album) : ?>
				<?php
				$imgs      = is_array($album['images'] ?? null) ? $album['images'] : [];
				$imgCount  = (int) ($album['image_count'] ?? count($imgs));
				$shown     = array_slice($imgs, 0, 4);
				$shownCnt  = count($shown);
				$extraCnt  = max(0, $imgCount - 4);
				$layoutCls = 'gp-teaser-collage--' . min(4, max(1, $shownCnt));
				$albumUrl  = add_query_arg('album', (string) $album['id'], $galleryBaseUrl);
				$metaParts = array_filter([
					!empty($album['category']) ? (string) $album['category'] : '',
					!empty($album['event_date']) ? (string) $album['event_date'] : '',
					sprintf(
						/* translators: %d: số lượng ảnh trong album */
						__('%d ảnh', 'laca'),
						$imgCount
					),
				]);
				?>
				<a class="gp-gallery-teaser__card" href="<?php echo esc_url($albumUrl); ?>">
					<div class="gp-teaser-collage <?php echo esc_attr($layoutCls); ?>">
						<?php foreach ($shown as $tIdx => $img) : ?>
							<?php
							$thumb      = (string) ($img['thumb_url'] ?: $img['image_url']);
							$isMoreTile = ($tIdx === 3 && $extraCnt > 0);
							?>
							<span class="gp-teaser-collage__tile">
								<img
									src="<?php echo esc_url($thumb); ?>"
									alt="<?php echo esc_attr((string) ($img['title'] ?: $album['title'])); ?>"
									loading="lazy"
									decoding="async"
								>
								<?php if ($isMoreTile) : ?>
									<span class="gp-teaser-collage__more" aria-hidden="true">+<?php echo esc_html((string) $extraCnt); ?></span>
								<?php endif; ?>
							</span>
						<?php endforeach; ?>
					</div>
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
