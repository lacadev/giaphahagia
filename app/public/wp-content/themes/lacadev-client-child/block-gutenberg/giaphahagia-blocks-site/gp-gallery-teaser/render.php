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
				$albumUrl    = add_query_arg('album', (string) $album['id'], $galleryBaseUrl);
				$hideClasses = [];
				if ($idx >= $countPc) {
					$hideClasses[] = 'gp-gallery-teaser__card--hide-pc';
				}
				if ($idx >= $countTablet) {
					$hideClasses[] = 'gp-gallery-teaser__card--hide-tablet';
				}
				if ($idx >= $countMobile) {
					$hideClasses[] = 'gp-gallery-teaser__card--hide-mobile';
				}
				// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- đã escape đầy đủ trong laca_gp_render_album_card()
				echo laca_gp_render_album_card(
					$album,
					[
						'href'       => $albumUrl,
						'showMeta'   => $showMeta,
						'extraClass' => implode(' ', $hideClasses),
					]
				);
				?>
			<?php endforeach; ?>
		</div>
	</div>
</section>
