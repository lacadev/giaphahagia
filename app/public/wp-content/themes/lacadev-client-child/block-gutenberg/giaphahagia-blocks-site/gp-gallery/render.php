<?php
/**
 * Render block lacadev/gp-gallery (Thư viện hình ảnh theo album — GP-08 P4 + R2, R19, R20, R21).
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Security\GuestGuard;
use App\GiaPha\Services\Validator;

if (!defined('ABSPATH')) {
	exit;
}

$title       = trim((string) ($attributes['title'] ?? ''));
$perPage     = max(6, min(48, (int) ($attributes['perPage'] ?? 24)));
$showFilters = !isset($attributes['showFilters']) || (bool) $attributes['showFilters'];
$showUpload  = !isset($attributes['showUpload']) || (bool) $attributes['showUpload'];
$mwStyle     = function_exists('laca_gp_block_maxwidth_style') ? laca_gp_block_maxwidth_style($attributes) : '';
$extraClass  = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';

if ($showUpload && !is_admin()) {
	GuestGuard::enqueueRecaptchaIfConfigured();
}

$canView       = PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW);
$signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
$isEditor      = Capabilities::can(Capabilities::CAP_EDIT);
$isAdmin       = Capabilities::can(Capabilities::CAP_MANAGE);
$categories    = SettingsRepository::get()['gallery_categories'];

// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- bộ lọc đọc URL ?member=<uuid>
$rawMemberParam  = isset($_GET['member']) && is_string($_GET['member']) ? sanitize_text_field(wp_unslash($_GET['member'])) : '';
$initialMemberId = ($rawMemberParam !== '' && Validator::isUuid($rawMemberParam)) ? $rawMemberParam : null;

$initialData   = $canView
	? GalleryAlbumRepository::paginateAlbums(1, $perPage, $initialMemberId, $signingUserId, ['status' => GalleryAlbumRepository::STATUS_APPROVED], $isAdmin)
	: ['items' => [], 'page' => 1, 'pageCount' => 1, 'total' => 0, 'years' => []];

$pickerPersons = [];
if ($canView) {
	foreach (PersonRepository::findAll() as $pRow) {
		$pickerPersons[] = [
			'id'         => (string) $pRow['id'],
			'full_name'  => (string) $pRow['full_name'],
			'generation' => $pRow['generation'] !== null ? (int) $pRow['generation'] : null,
		];
	}
	usort($pickerPersons, static function (array $a, array $b): int {
		$ga = $a['generation'] ?? 999;
		$gb = $b['generation'] ?? 999;
		if ($ga !== $gb) {
			return $ga <=> $gb;
		}
		return strcmp($a['full_name'], $b['full_name']);
	});
}

$lotus = function_exists('laca_gp_lotus_svg')
	? '<span class="gp-motif-lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => 28]) . '</span>'
	: '';

$config = [
	'apiGallery'       => rest_url('giapha/v1/gallery'),
	'apiAlbumBase'     => rest_url('giapha/v1/gallery/albums/'),
	'apiSubmit'        => rest_url('giapha/v1/gallery/submit'),
	'apiGuestToken'    => rest_url('giapha/v1/guest-token'),
	'apiViews'         => rest_url('giapha/v1/views'),
	'memberDetailBase' => home_url('/gia-pha/members/'),
	'nonce'            => is_user_logged_in() ? wp_create_nonce('wp_rest') : '',
	'isEditor'         => $isEditor,
	'perPage'          => $perPage,
	'categories'       => $categories,
	'persons'          => $pickerPersons,
	'initialMember'    => $initialMemberId ?? '',
	'initialItems'     => $initialData['items'],
	'initialPage'      => $initialData['page'],
	'initialPages'     => $initialData['pageCount'],
	'initialTotal'     => $initialData['total'],
	'initialYears'     => $initialData['years'],
	'i18n'             => [
		'all'            => __('Tất cả', 'laca'),
		'allYears'       => __('Mọi năm', 'laca'),
		'allMonths'      => __('Mọi tháng', 'laca'),
		'relatedPersons' => __('Người liên quan:', 'laca'),
		'genPrefix'      => __('Đời', 'laca'),
		'removePerson'   => __('Gỡ', 'laca'),
		'noPersonMatch'  => __('Không tìm thấy thành viên phù hợp.', 'laca'),
		'monthPrefix'    => __('Tháng', 'laca'),
		'yearPrefix'     => __('Năm', 'laca'),
		'otherTime'      => __('Chưa rõ thời gian', 'laca'),
		'photosUnit'     => __('ảnh', 'laca'),
		/* translators: %s: số lượt xem đã định dạng */
		'viewsSingular'  => _n('%s lượt xem', '%s lượt xem', 1, 'laca'),
		/* translators: %s: số lượt xem đã định dạng */
		'viewsPlural'    => _n('%s lượt xem', '%s lượt xem', 2, 'laca'),
		'viewGrid'       => __('Lưới', 'laca'),
		'viewSlide'      => __('Trình chiếu', 'laca'),
		'openGridLabel'  => __('Xem tất cả ảnh dạng lưới', 'laca'),
		'openPhotoLabel' => __('Mở ảnh', 'laca'),
		'loadMore'       => __('Xem thêm album', 'laca'),
		'loading'        => __('Đang tải…', 'laca'),
		'empty'          => __('Chưa có album ảnh nào phù hợp bộ lọc hiện tại.', 'laca'),
		'loadError'      => __('Không thể tải danh sách ảnh. Vui lòng thử lại.', 'laca'),
		'prev'           => __('Ảnh trước', 'laca'),
		'next'           => __('Ảnh tiếp theo', 'laca'),
		'close'          => __('Đóng', 'laca'),
		'uploading'      => __('Đang nén và tải ảnh lên…', 'laca'),
		'uploadSuccess'  => $isEditor
			? __('Đã đăng album ảnh lên thư viện thành công.', 'laca')
			: __('Đã tiếp nhận album ảnh! Ảnh sẽ hiển thị sau khi Ban quản trị duyệt (ảnh không duyệt sẽ tự xoá sau 14 ngày).', 'laca'),
		'uploadError'    => __('Tải ảnh lên thất bại. Vui lòng kiểm tra định dạng (JPEG/PNG/WebP, ≤ 15 MB) và thử lại.', 'laca'),
		'maxFilesError'  => __('Vui lòng chọn tối đa 10 ảnh mỗi lượt.', 'laca'),
		'needFilesError' => __('Vui lòng chọn ít nhất 1 tệp ảnh.', 'laca'),
		'needNameError'  => __('Vui lòng nhập họ tên người gửi.', 'laca'),
	],
];
?>
<section class="container-fluid gp-gallery-block<?php echo esc_attr($extraClass); ?>"
	data-gp-gallery="<?php echo esc_attr((string) wp_json_encode($config, JSON_UNESCAPED_UNICODE)); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-gallery__head">
			<?php if ($title !== '') : ?>
				<div class="gp-sec-title gp-gallery__title-wrap">
					<?php echo $lotus; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<h2 class="gp-sec-title__heading"><?php echo esc_html($title); ?></h2>
				</div>
			<?php endif; ?>

			<?php if ($showUpload && $canView) : ?>
				<button type="button" class="btn-pill btn-pill--primary gp-gallery__upload-trigger" data-gp-gallery-open-upload>
					<?php esc_html_e('Tải ảnh lên', 'laca'); ?>
				</button>
			<?php endif; ?>
		</div>

		<?php if (!$canView) : ?>
			<div class="gp-gallery__empty">
				<p><?php esc_html_e('Vui lòng đăng nhập để xem thư viện hình ảnh dòng họ.', 'laca'); ?></p>
				<a class="btn-pill btn-pill--primary" href="<?php echo esc_url(wp_login_url((string) get_permalink())); ?>">
					<?php esc_html_e('Đăng nhập', 'laca'); ?>
				</a>
			</div>
		<?php else : ?>
			<?php if ($showFilters) : ?>
				<div class="gp-gallery__toolbar" aria-label="<?php esc_attr_e('Bộ lọc thư viện ảnh', 'laca'); ?>">
					<div class="gp-gallery__chips" role="tablist" data-gp-gallery-cats>
						<button type="button" class="gp-gallery__chip is-active" data-cat="">
							<?php esc_html_e('Tất cả', 'laca'); ?>
						</button>
						<?php foreach ($categories as $cat) : ?>
							<button type="button" class="gp-gallery__chip" data-cat="<?php echo esc_attr($cat); ?>">
								<?php echo esc_html($cat); ?>
							</button>
						<?php endforeach; ?>
					</div>

					<div class="gp-gallery__time-filters">
						<?php if (!empty($pickerPersons)) : ?>
							<label class="gp-gallery__select-wrap">
								<span class="screen-reader-text"><?php esc_html_e('Lọc theo người', 'laca'); ?></span>
								<select class="gp-gallery__select" data-gp-gallery-member>
									<option value=""><?php esc_html_e('Theo người (tất cả)', 'laca'); ?></option>
									<?php foreach ($pickerPersons as $pp) : ?>
										<option value="<?php echo esc_attr($pp['id']); ?>" <?php selected($initialMemberId, $pp['id']); ?>>
											<?php
											echo esc_html(
												$pp['generation'] !== null
													? sprintf(
														/* translators: 1: họ tên, 2: số đời */
														__('%1$s (Đời %2$d)', 'laca'),
														$pp['full_name'],
														$pp['generation']
													)
													: $pp['full_name']
											);
											?>
										</option>
									<?php endforeach; ?>
								</select>
							</label>
						<?php endif; ?>

						<label class="gp-gallery__select-wrap">
							<span class="screen-reader-text"><?php esc_html_e('Lọc theo năm', 'laca'); ?></span>
							<select class="gp-gallery__select" data-gp-gallery-year>
								<option value="0"><?php esc_html_e('Mọi năm', 'laca'); ?></option>
								<?php foreach ($initialData['years'] as $yr) : ?>
									<option value="<?php echo esc_attr((string) $yr); ?>">
										<?php
										/* translators: %d: năm chụp ảnh */
										echo esc_html(sprintf(__('Năm %d', 'laca'), (int) $yr));
										?>
									</option>
								<?php endforeach; ?>
							</select>
						</label>

						<label class="gp-gallery__select-wrap">
							<span class="screen-reader-text"><?php esc_html_e('Lọc theo tháng', 'laca'); ?></span>
							<select class="gp-gallery__select" data-gp-gallery-month disabled>
								<option value="0"><?php esc_html_e('Mọi tháng', 'laca'); ?></option>
								<?php for ($m = 1; $m <= 12; $m++) : ?>
									<option value="<?php echo esc_attr((string) $m); ?>">
										<?php
										/* translators: %d: tháng 1-12 */
										echo esc_html(sprintf(__('Tháng %d', 'laca'), $m));
										?>
									</option>
								<?php endfor; ?>
							</select>
						</label>
					</div>
				</div>
			<?php endif; ?>

			<div class="gp-gallery__status" data-gp-gallery-status aria-live="polite"></div>

			<div class="gp-gallery__timeline" data-gp-gallery-list>
				<?php if (empty($initialData['items'])) : ?>
					<?php
					$isEditorRender = is_admin() || (defined('REST_REQUEST') && REST_REQUEST && current_user_can('edit_posts'));
					?>
					<div class="gp-gallery__empty">
						<p><?php esc_html_e('Chưa có album ảnh nào trong thư viện.', 'laca'); ?></p>
						<?php if ($isEditorRender && Capabilities::can(Capabilities::CAP_MANAGE)) : ?>
							<p style="margin-top:12px;">
								<a class="btn-pill btn-pill--primary" href="<?php echo esc_url(admin_url('admin.php?page=giapha-gallery')); ?>">
									<?php esc_html_e('Quản lý thư viện ảnh', 'laca'); ?>
								</a>
							</p>
						<?php endif; ?>
					</div>
				<?php else : ?>
					<div class="gp-gallery__grid">
						<?php foreach ($initialData['items'] as $album) : ?>
							<?php
							$imgs      = is_array($album['images'] ?? null) ? $album['images'] : [];
							$count     = (int) ($album['image_count'] ?? count($imgs));
							$viewCount = (int) ($album['view_count'] ?? 0);
							$shown     = array_slice($imgs, 0, 4);
							$shownCnt  = count($shown);
							$extraCnt  = max(0, $count - 4);
							$layoutCls = 'gp-album-collage--' . min(4, max(1, $shownCnt));
							$metaParts = array_filter([
								!empty($album['category']) ? (string) $album['category'] : '',
								!empty($album['event_date']) ? (string) $album['event_date'] : '',
								sprintf(
									/* translators: %d: số lượng ảnh trong album */
									__('%d ảnh', 'laca'),
									$count
								),
								sprintf(
									/* translators: %s: số lượt xem đã định dạng */
									_n('%s lượt xem', '%s lượt xem', $viewCount, 'laca'),
									number_format_i18n($viewCount)
								),
							]);
							?>
							<article class="gp-gallery__card gp-album-card" data-gp-album-id="<?php echo esc_attr((string) $album['id']); ?>">
								<div class="gp-album-collage <?php echo esc_attr($layoutCls); ?>">
									<?php foreach ($shown as $tIdx => $img) : ?>
										<?php
										$thumb = (string) ($img['thumb_url'] ?: $img['image_url']);
										$isMoreTile = ($tIdx === 3 && $extraCnt > 0);
										?>
										<button
											type="button"
											class="gp-album-collage__tile"
											data-gp-open-album="<?php echo esc_attr((string) $album['id']); ?>"
											data-gp-open-mode="slide"
											data-gp-open-index="<?php echo esc_attr((string) $tIdx); ?>"
											aria-label="<?php echo esc_attr(sprintf(/* translators: 1: tiêu đề album, 2: thứ tự ảnh */ __('%1$s — ảnh %2$d', 'laca'), (string) $album['title'], $tIdx + 1)); ?>"
										>
											<img
												src="<?php echo esc_url($thumb); ?>"
												alt="<?php echo esc_attr((string) ($img['title'] ?: $album['title'])); ?>"
												loading="lazy"
												decoding="async"
											>
											<?php if ($isMoreTile) : ?>
												<span class="gp-album-collage__more" aria-hidden="true">+<?php echo esc_html((string) $extraCnt); ?></span>
											<?php endif; ?>
										</button>
									<?php endforeach; ?>
								</div>
								<div class="gp-gallery__caption">
									<button
										type="button"
										class="gp-gallery__card-title-btn"
										data-gp-open-album="<?php echo esc_attr((string) $album['id']); ?>"
										data-gp-open-mode="grid"
									>
										<span class="gp-gallery__card-title"><?php echo esc_html((string) $album['title']); ?></span>
									</button>
									<div class="gp-gallery__card-foot">
										<span class="gp-gallery__card-meta"><?php echo esc_html(implode(' · ', $metaParts)); ?></span>
										<button
											type="button"
											class="gp-gallery__grid-btn"
											data-gp-open-album="<?php echo esc_attr((string) $album['id']); ?>"
											data-gp-open-mode="grid"
										>
											<?php esc_html_e('Lưới', 'laca'); ?>
										</button>
									</div>
								</div>
							</article>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>
			</div>

			<div class="gp-gallery__pager" data-gp-gallery-pager <?php echo ($initialData['page'] >= $initialData['pageCount']) ? 'hidden' : ''; ?>>
				<button type="button" class="btn-pill btn-pill--outline" data-gp-gallery-more>
					<?php esc_html_e('Xem thêm album', 'laca'); ?>
				</button>
			</div>

			<!-- Trình xem album toàn màn hình (Lưới & Trình chiếu) -->
			<div class="gp-album-viewer" data-gp-album-viewer hidden role="dialog" aria-modal="true" aria-labelledby="gp-av-title">
				<div class="gp-album-viewer__header">
					<div class="gp-album-viewer__heading">
						<h3 id="gp-av-title" data-gp-av-title></h3>
						<span class="gp-album-viewer__meta" data-gp-av-meta></span>
						<div class="gp-album-viewer__persons" data-gp-av-persons hidden></div>
					</div>
					<div class="gp-album-viewer__controls">
						<div class="gp-album-viewer__modes" role="group" aria-label="<?php esc_attr_e('Chế độ xem album', 'laca'); ?>">
							<button type="button" class="gp-album-viewer__mode-btn" data-gp-av-mode="grid"><?php esc_html_e('Lưới', 'laca'); ?></button>
							<button type="button" class="gp-album-viewer__mode-btn" data-gp-av-mode="slide"><?php esc_html_e('Trình chiếu', 'laca'); ?></button>
						</div>
						<button type="button" class="gp-album-viewer__close" data-gp-av-close aria-label="<?php esc_attr_e('Đóng', 'laca'); ?>">&times;</button>
					</div>
				</div>

				<div class="gp-album-viewer__body" data-gp-av-body>
					<!-- Chế độ Lưới -->
					<div class="gp-album-viewer__grid-wrap" data-gp-av-grid-wrap hidden>
						<div class="gp-album-viewer__grid" data-gp-av-grid></div>
					</div>

					<!-- Chế độ Trình chiếu -->
					<div class="gp-album-viewer__slide-wrap" data-gp-av-slide-wrap hidden>
						<button type="button" class="gp-album-viewer__nav gp-album-viewer__nav--prev" data-gp-av-prev aria-label="<?php esc_attr_e('Ảnh trước', 'laca'); ?>">&#8249;</button>
						<figure class="gp-album-viewer__stage">
							<img src="" alt="" data-gp-av-img>
							<figcaption class="gp-album-viewer__caption">
								<strong data-gp-av-img-title></strong>
								<span data-gp-av-counter></span>
								<p data-gp-av-desc></p>
							</figcaption>
						</figure>
						<button type="button" class="gp-album-viewer__nav gp-album-viewer__nav--next" data-gp-av-next aria-label="<?php esc_attr_e('Ảnh tiếp theo', 'laca'); ?>">&#8250;</button>
						<div class="gp-album-viewer__strip" data-gp-av-strip></div>
					</div>
				</div>
			</div>

			<?php if ($showUpload) : ?>
				<!-- Modal tải ảnh công khai (R20 + R21: tối đa 10 ảnh = 1 album chờ duyệt) -->
				<div class="gp-gallery-modal" data-gp-upload-modal hidden role="dialog" aria-modal="true" aria-labelledby="gp-upload-title">
					<div class="gp-gallery-modal__card">
						<div class="gp-gallery-modal__head">
							<h3 id="gp-upload-title"><?php esc_html_e('Tải album ảnh lên thư viện dòng họ', 'laca'); ?></h3>
							<button type="button" class="gp-gallery-modal__close" data-gp-upload-close aria-label="<?php esc_attr_e('Đóng', 'laca'); ?>">&times;</button>
						</div>
						<p class="gp-gallery-modal__hint">
							<?php
							echo esc_html(
								$isEditor
									? __('Chọn 1 đến 10 ảnh cho một album. Ảnh sẽ tự động nén tối ưu (WebP) và hiển thị ngay.', 'laca')
									: __('Ai cũng có thể gửi ảnh tư liệu (tối đa 10 ảnh/lần = 1 album, ≤ 15 MB/ảnh). Ảnh hiển thị sau khi Ban quản trị duyệt; không duyệt sẽ tự xoá sau 14 ngày.', 'laca')
							);
							?>
						</p>
						<form class="gp-gallery-upload-form" data-gp-upload-form novalidate>
							<input type="text" name="hp_website" value="" tabindex="-1" autocomplete="off" aria-hidden="true" class="gp-hp-field">
							<div class="gp-form-row">
								<label for="gp-up-files"><?php esc_html_e('Chọn ảnh (JPEG, PNG, WebP)', 'laca'); ?> *</label>
								<input id="gp-up-files" type="file" name="files" accept="image/jpeg,image/png,image/webp,image/gif" multiple required>
							</div>
							<div class="gp-form-grid">
								<div class="gp-form-row">
									<label for="gp-up-cat"><?php esc_html_e('Phân loại', 'laca'); ?></label>
									<select id="gp-up-cat" name="category">
										<?php foreach ($categories as $cat) : ?>
											<option value="<?php echo esc_attr($cat); ?>"><?php echo esc_html($cat); ?></option>
										<?php endforeach; ?>
									</select>
								</div>
								<div class="gp-form-row">
									<label for="gp-up-date"><?php esc_html_e('Ngày chụp (tuỳ chọn)', 'laca'); ?></label>
									<input id="gp-up-date" type="date" name="taken_at">
								</div>
							</div>
							<div class="gp-form-row">
								<label for="gp-up-title"><?php esc_html_e('Tiêu đề album (tuỳ chọn)', 'laca'); ?></label>
								<input id="gp-up-title" type="text" name="title" maxlength="200" placeholder="<?php esc_attr_e('Ví dụ: Lễ giỗ tổ năm Bính Ngọ', 'laca'); ?>">
							</div>
							<div class="gp-form-row">
								<label for="gp-up-desc"><?php esc_html_e('Mô tả / chú thích (tuỳ chọn)', 'laca'); ?></label>
								<textarea id="gp-up-desc" name="description" rows="2" maxlength="1000"></textarea>
							</div>
							<?php if (!empty($pickerPersons)) : ?>
								<div class="gp-form-row gp-up-persons" data-gp-upload-persons-wrap>
									<label for="gp-up-persons-search"><?php esc_html_e('Album này liên quan đến ai? (tuỳ chọn)', 'laca'); ?></label>
									<div class="gp-up-persons__chips" data-gp-upload-persons-chips></div>
									<div class="gp-up-persons__input-wrap">
										<input
											id="gp-up-persons-search"
											type="search"
											autocomplete="off"
											data-gp-upload-persons-search
											placeholder="<?php esc_attr_e('Gõ tên thành viên (có hoặc không dấu) để gắn…', 'laca'); ?>"
										>
										<div class="gp-up-persons__menu" data-gp-upload-persons-list hidden role="listbox"></div>
									</div>
								</div>
							<?php endif; ?>
							<?php if (!$isEditor) : ?>
								<div class="gp-form-grid">
									<div class="gp-form-row">
										<label for="gp-up-name"><?php esc_html_e('Họ tên người gửi', 'laca'); ?> *</label>
										<input id="gp-up-name" type="text" name="submitter_name" maxlength="100" required>
									</div>
									<div class="gp-form-row">
										<label for="gp-up-contact"><?php esc_html_e('SĐT hoặc email liên hệ (tuỳ chọn)', 'laca'); ?></label>
										<input id="gp-up-contact" type="text" name="submitter_contact" maxlength="150">
										<small class="gp-form-help"><?php esc_html_e('Để lại nếu muốn Ban quản trị liên hệ lại.', 'laca'); ?></small>
									</div>
								</div>
							<?php endif; ?>
							<div class="gp-gallery-upload-form__msg" data-gp-upload-msg aria-live="polite"></div>
							<div class="gp-gallery-upload-form__actions">
								<button type="button" class="btn-pill btn-pill--outline" data-gp-upload-close><?php esc_html_e('Huỷ', 'laca'); ?></button>
								<button type="submit" class="btn-pill btn-pill--primary" data-gp-upload-submit><?php esc_html_e('Gửi ảnh', 'laca'); ?></button>
							</div>
						</form>
					</div>
				</div>
			<?php endif; ?>
		<?php endif; ?>
	</div>
</section>
