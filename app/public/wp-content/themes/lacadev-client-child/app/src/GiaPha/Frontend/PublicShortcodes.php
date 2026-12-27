<?php
/**
 * Các shortcode công khai dùng trên trang giới thiệu / trang chủ dòng họ.
 * Không lộ dữ liệu cá nhân (chỉ hiển thị thống kê tổng hợp hoặc nút điều hướng đăng ký/đăng nhập).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Frontend;

use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Database\Schema;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\DeathAnniversaryService;
use DateTimeImmutable;

if (!defined('ABSPATH')) {
	exit;
}

final class PublicShortcodes
{
	public const TRANSIENT_PREFIX          = 'giapha_public_stats_';
	public const UPCOMING_TRANSIENT_PREFIX = 'giapha_upcoming_';

	public static function register(): void
	{
		add_shortcode('giapha_thong_ke', [self::class, 'renderStats']);
		add_shortcode('giapha_link_dang_ky', [self::class, 'renderRegisterLink']);
		add_shortcode('giapha_lich_gio', [self::class, 'renderAnniversaryCalendar']);
		add_shortcode('giapha_gio_sap_toi', [self::class, 'renderUpcomingAnniversaries']);
		add_shortcode('giapha_hoa_van', [self::class, 'renderMotif']);
		add_shortcode('giapha_tin_moi', [self::class, 'renderLatestNews']);
	}

	/**
	 * Xoá transient thống kê và lịch giỗ của phiên bản dữ liệu hiện tại.
	 */
	public static function flushCache(): void
	{
		$ver = DataVersion::get();
		delete_transient(self::TRANSIENT_PREFIX . $ver);
		$today = DeathAnniversaryService::todayVnIso();
		for ($so = 1; $so <= 10; $so++) {
			delete_transient(self::UPCOMING_TRANSIENT_PREFIX . $ver . '_' . $today . '_' . $so);
		}
		DeathAnniversaryService::flushCache();
	}

	/**
	 * [giapha_thong_ke] — hiển thị các ô số tổng hợp: tổng thành viên, số đời, số gia đình.
	 * Block `lacadev/gp-stats` gọi trực tiếp với `items` (tuỳ chỉnh nhãn, bật/tắt từng ô; số luôn tự tính).
	 * Bảng rỗng thì không in gì.
	 *
	 * @param array<string, mixed>|string $atts
	 */
	public static function renderStats($atts = []): string
	{
		$stats = self::getStats();
		if ($stats['members'] <= 0) {
			return '';
		}

		$defaultLabels = [
			'members'     => __('Thành viên được ghi chép', 'laca'),
			'generations' => __('Thế hệ truyền nối', 'laca'),
			'families'    => __('Gia đình trong phả hệ', 'laca'),
		];

		$rawItems = (is_array($atts) && !empty($atts['items']) && is_array($atts['items']))
			? $atts['items']
			: [
				['key' => 'members', 'label' => '', 'show' => true],
				['key' => 'generations', 'label' => '', 'show' => true],
				['key' => 'families', 'label' => '', 'show' => true],
			];

		$items = [];
		foreach ($rawItems as $spec) {
			if (!is_array($spec)) {
				continue;
			}
			$key  = sanitize_key((string) ($spec['key'] ?? ''));
			$show = array_key_exists('show', $spec) ? (bool) $spec['show'] : true;
			if (!$show || !isset($defaultLabels[$key])) {
				continue;
			}
			$label   = trim((string) ($spec['label'] ?? ''));
			$items[] = [
				'value' => number_format_i18n((int) ($stats[$key] ?? 0)),
				'label' => $label !== '' ? $label : $defaultLabels[$key],
			];
		}

		if ($items === []) {
			return '';
		}

		if (function_exists('wp_enqueue_style')) {
			wp_enqueue_style('block-gp-stats');
		}

		$cols = count($items);
		$html = '<div class="gp-stats gp-stats--cols-' . $cols . '" aria-label="' . esc_attr__('Thống kê tổng quan dòng họ', 'laca') . '">';
		foreach ($items as $item) {
			$html .= '<div class="gp-stats__item">';
			$html .= '<span class="gp-stats__value">' . esc_html($item['value']) . '</span>';
			$html .= '<span class="gp-stats__label">' . esc_html($item['label']) . '</span>';
			$html .= '</div>';
		}
		$html .= '</div>';

		return $html;
	}

	/**
	 * [giapha_link_dang_ky] — in nút đăng ký nếu site mở đăng ký, ngược lại in nút đăng nhập.
	 */
	public static function renderRegisterLink(): string
	{
		if ((bool) get_option('users_can_register')) {
			$url   = wp_registration_url();
			$label = __('Đăng ký tài khoản', 'laca');
		} else {
			$url   = wp_login_url(home_url('/gia-pha/'));
			$label = __('Đăng nhập', 'laca');
		}

		return '<a class="btn-pill btn-pill--primary btn-pill--lg" href="' . esc_url($url) . '">'
			. esc_html($label)
			. '</a>';
	}

	/**
	 * Lấy N mốc giỗ sắp tới từ $todayIso trở đi, nối sang năm sau nếu năm hiện tại không đủ.
	 * Dùng lại DeathAnniversaryService và cache transient theo DataVersion + ngày (UTC+7).
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function getUpcomingMilestones(int $limit = 3, ?string $todayIso = null): array
	{
		$limit = max(1, min(10, $limit));
		$today = $todayIso !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $todayIso) === 1
			? $todayIso
			: DeathAnniversaryService::todayVnIso();

		$useCache = ($todayIso === null);
		$cacheKey = self::UPCOMING_TRANSIENT_PREFIX . DataVersion::get() . '_' . $today . '_' . $limit;
		if ($useCache) {
			$cached = get_transient($cacheKey);
			if (is_array($cached)) {
				return $cached;
			}
		}

		$year  = (int) substr($today, 0, 4);
		$found = [];

		$thisYear = DeathAnniversaryService::forYear($year, true);
		foreach ($thisYear['items'] as $item) {
			if ((string) ($item['solar_date'] ?? '') >= $today) {
				$found[] = $item;
				if (count($found) >= $limit) {
					break;
				}
			}
		}

		if (count($found) < $limit && $year < DeathAnniversaryService::MAX_YEAR) {
			$nextYear = DeathAnniversaryService::forYear($year + 1, true);
			foreach ($nextYear['items'] as $item) {
				$found[] = $item;
				if (count($found) >= $limit) {
					break;
				}
			}
		}

		if ($useCache) {
			set_transient($cacheKey, $found, 12 * HOUR_IN_SECONDS);
		}

		return $found;
	}

	/**
	 * [giapha_gio_sap_toi so="3"] — thẻ "Giỗ chạp sắp tới" cho trang chủ (phương án B) và block `lacadev/gp-upcoming`.
	 *
	 * @param array<string, mixed>|string $atts
	 */
	public static function renderUpcomingAnniversaries($atts = []): string
	{
		$raw = is_array($atts) ? $atts : [];
		if (isset($raw['count']) && !isset($raw['so'])) {
			$raw['so'] = (string) $raw['count'];
		}
		$parsed = shortcode_atts(
			[
				'so'       => '3',
				'tieu_de'  => 'co',
				'heading'  => '',
				'moreText' => '',
				'moreUrl'  => '',
			],
			$raw,
			'giapha_gio_sap_toi'
		);

		$limit     = max(1, min(10, absint($parsed['so'] ?: 3)));
		$showFrame = strtolower(trim((string) $parsed['tieu_de'])) !== 'khong';
		$heading   = trim((string) $parsed['heading']);
		if ($heading === '') {
			$heading = __('Giỗ chạp sắp tới', 'laca');
		}
		$moreText = trim((string) $parsed['moreText']);
		if ($moreText === '') {
			$moreText = __('Cả năm', 'laca');
		}
		$moreUrl = trim((string) $parsed['moreUrl']);
		if ($moreUrl === '') {
			$moreUrl = home_url('/lich-gio-chap/');
		}

		$drumSvg  = function_exists('laca_gp_drum_svg') ? laca_gp_drum_svg(['size' => 420, 'rings' => 3]) : '';
		$lotusSvg = function_exists('laca_gp_lotus_svg') ? laca_gp_lotus_svg(['size' => 26]) : '';

		$inner = '';
		if (!PublicAccess::canView()) {
			$loginUrl = wp_login_url(home_url('/lich-gio-chap/'));
			$inner    = '<div class="gp-upcoming__empty">'
				. (function_exists('laca_gp_lotus_svg') ? '<span class="gp-upcoming__empty-icon">' . laca_gp_lotus_svg(['size' => 40]) . '</span>' : '')
				. '<p class="gp-upcoming__empty-title">' . esc_html__('Lịch giỗ nội bộ dòng họ', 'laca') . '</p>'
				. '<p class="gp-upcoming__empty-desc">' . esc_html__('Đăng nhập tài khoản thành viên để xem các ngày giỗ sắp tới.', 'laca') . '</p>'
				. '<a class="btn-pill btn-pill--primary btn-pill--sm" href="' . esc_url($loginUrl) . '">' . esc_html__('Đăng nhập', 'laca') . '</a>'
				. '</div>';
		} else {
			$items   = self::getUpcomingMilestones($limit);
			$today   = DeathAnniversaryService::todayVnIso();
			$todayDt = DateTimeImmutable::createFromFormat('!Y-m-d', $today, DeathAnniversaryService::vnTimeZone());

			if ($items === []) {
				$inner = '<div class="gp-upcoming__empty">'
					. (function_exists('laca_gp_lotus_svg') ? '<span class="gp-upcoming__empty-icon">' . laca_gp_lotus_svg(['size' => 44]) . '</span>' : '')
					. '<p class="gp-upcoming__empty-title">' . esc_html__('Chưa có ngày giỗ nào sắp tới', 'laca') . '</p>'
					. '<p class="gp-upcoming__empty-desc">' . esc_html__('Lịch giỗ tự tính từ ngày mất. Thêm ngày mất cho người đã khuất để lịch hiện ở đây.', 'laca') . '</p>'
					. '</div>';
			} else {
				$nearestDate = (string) ($items[0]['solar_date'] ?? '');
				$inner       = '<ol class="gp-upcoming">';

				foreach ($items as $item) {
					$iso    = (string) ($item['solar_date'] ?? '');
					$isNext = ($iso !== '' && $iso === $nearestDate);
					$day    = sprintf('%02d', (int) ($item['solar_day'] ?? 1));
					$month  = sprintf('%02d', (int) ($item['solar_month'] ?? 1));
					$year   = (int) ($item['solar_year'] ?? 0);

					$weekday      = trim((string) ($item['weekday'] ?? ''));
					$weekdayShort = self::shortenWeekday($weekday);
					$solarFull    = sprintf('%s %s/%s/%04d', $weekday, $day, $month, $year);
					$solarShort   = sprintf('%s %s/%s', $weekdayShort, $day, $month);

					$lunarDay    = sprintf('%02d', (int) ($item['lunar_day'] ?? 1));
					$lunarMonth  = sprintf('%02d', (int) ($item['lunar_month'] ?? 1));
					$lunarLeap   = !empty($item['lunar_leap']) ? ' ' . __('nhuận', 'laca') : '';
					$lunarYrName = (string) ($item['lunar_year_name'] ?? '');

					$lunarFull = sprintf(
						/* translators: 1: ngày âm lịch, 2: tháng âm lịch (+ nhuận nếu có), 3: năm Can Chi */
						__('Âm lịch %1$s/%2$s %3$s', 'laca'),
						$lunarDay,
						$lunarMonth . $lunarLeap,
						$lunarYrName
					);
					$lunarShort = sprintf(
						/* translators: 1: ngày âm lịch, 2: tháng âm lịch */
						__('ÂL %1$s/%2$s', 'laca'),
						$lunarDay,
						$lunarMonth . $lunarLeap
					);

					$badgeLabel = self::formatAnniversaryBadge(
						(string) ($item['type'] ?? ''),
						isset($item['n']) ? (int) $item['n'] : null
					);

					$daysLeftText = '';
					if ($todayDt instanceof DateTimeImmutable) {
						$itemDt = DateTimeImmutable::createFromFormat('!Y-m-d', $iso, DeathAnniversaryService::vnTimeZone());
						if ($itemDt instanceof DateTimeImmutable) {
							$diff = (int) $todayDt->diff($itemDt)->format('%r%a');
							if ($diff === 0) {
								$daysLeftText = __('hôm nay', 'laca');
							} elseif ($diff > 0) {
								$daysLeftText = sprintf(
									/* translators: %d: số ngày còn lại */
									__('còn %d ngày', 'laca'),
									$diff
								);
							}
						}
					}

					$monthLabel = sprintf(
						/* translators: %s: tháng 2 chữ số */
						__('Th%s', 'laca'),
						$month
					);

					$personId = is_string($item['person_id'] ?? null) ? $item['person_id'] : '';
					$nameHtml = esc_html((string) ($item['name'] ?? ''));
					if ($personId !== '' && PublicAccess::canView()) {
						$memberUrl = home_url('/gia-pha/members/' . rawurlencode($personId));
						$nameHtml  = '<a class="gp-upcoming__name-link" href="' . esc_url($memberUrl) . '">' . $nameHtml . '</a>';
					}

					$rowClass   = 'gp-upcoming__item' . ($isNext ? ' gp-upcoming__item--next' : '');
					$badgeClass = 'gp-upcoming__badge' . ($isNext ? ' gp-upcoming__badge--warn' : '');

					$inner .= '<li class="' . esc_attr($rowClass) . '">';
					$inner .= '<div class="gp-upcoming__date" aria-hidden="true">';
					$inner .= '<b class="gp-upcoming__day">' . esc_html($day) . '</b>';
					$inner .= '<span class="gp-upcoming__month">' . esc_html($monthLabel) . '</span>';
					$inner .= '</div>';

					$inner .= '<div class="gp-upcoming__info">';
					$inner .= '<div class="gp-upcoming__name">' . $nameHtml . '</div>';
					$inner .= '<div class="gp-upcoming__meta">';
					$inner .= '<span class="gp-upcoming__long">' . esc_html(trim($solarFull) . ' · ' . trim($lunarFull)) . '</span>';
					$inner .= '<span class="gp-upcoming__short">' . esc_html(trim($solarShort) . ' · ' . trim($lunarShort)) . '</span>';
					$inner .= '</div>';
					$inner .= '</div>';

					$inner .= '<div class="gp-upcoming__when">';
					$inner .= '<span class="' . esc_attr($badgeClass) . '">' . esc_html($badgeLabel) . '</span>';
					if ($daysLeftText !== '') {
						$inner .= '<span class="gp-upcoming__left">' . esc_html($daysLeftText) . '</span>';
					}
					$inner .= '</div>';
					$inner .= '</li>';
				}

				$inner .= '</ol>';
			}
		}

		if (!$showFrame) {
			if (function_exists('wp_enqueue_style')) {
				wp_enqueue_style('block-gp-upcoming');
			}
			return $inner;
		}

		if (function_exists('wp_enqueue_style')) {
			wp_enqueue_style('block-gp-upcoming');
		}

		$html = '<div class="gp-altar">';
		if ($drumSvg !== '') {
			$html .= '<span class="gp-altar__drum" aria-hidden="true">' . $drumSvg . '</span>';
		}
		$html .= '<div class="gp-altar__head">';
		$html .= '<h2 class="gp-altar__title">'
			. ($lotusSvg !== '' ? '<span class="gp-altar__lotus" aria-hidden="true">' . $lotusSvg . '</span>' : '')
			. '<span>' . esc_html($heading) . '</span>'
			. '</h2>';
		$html .= '<a class="gp-altar__more" href="' . esc_url($moreUrl) . '">'
			. esc_html($moreText)
			. ' <span aria-hidden="true">&rarr;</span>'
			. '</a>';
		$html .= '</div>';
		$html .= $inner;
		$html .= '</div>';

		return $html;
	}

	/**
	 * [giapha_hoa_van loai="dai|sen|trong"] — chèn hoa văn SVG chuẩn từ helpers/motifs.php.
	 *
	 * @param array<string, mixed>|string $atts
	 */
	public static function renderMotif($atts = []): string
	{
		$raw = is_array($atts) ? $atts : [];
		if (isset($raw['variant']) && !isset($raw['loai'])) {
			$raw['loai'] = (string) $raw['variant'];
		}
		if (isset($raw['size']) && !isset($raw['co'])) {
			$raw['co'] = (string) $raw['size'];
		}
		$parsed = shortcode_atts(
			[
				'loai' => 'dai',
				'co'   => '30',
			],
			$raw,
			'giapha_hoa_van'
		);

		$kind = strtolower(trim((string) $parsed['loai']));
		$size = max(16, min(600, absint($parsed['co'] ?: 30)));

		if ($kind === 'sen' && function_exists('laca_gp_lotus_svg')) {
			return '<span class="gp-motif-lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => $size]) . '</span>';
		}
		if ($kind === 'trong' && function_exists('laca_gp_drum_svg')) {
			return '<span class="gp-motif-drum" aria-hidden="true">' . laca_gp_drum_svg(['size' => $size, 'rings' => 3]) . '</span>';
		}
		if (function_exists('laca_gp_band_svg')) {
			if (function_exists('wp_enqueue_style')) {
				wp_enqueue_style('block-gp-motif-band');
			}
			return '<div class="gp-motif-band" aria-hidden="true">' . laca_gp_band_svg(['width' => 1400, 'height' => 14]) . '</div>';
		}

		return '';
	}

	/**
	 * [giapha_tin_moi so="3"] — lưới bài viết mới nhất kiểu thẻ ảnh 16:10 (không ảnh → nền vàng nhạt + hoa sen).
	 * Block `lacadev/gp-news` gọi trực tiếp với `count`.
	 *
	 * @param array<string, mixed>|string $atts
	 */
	public static function renderLatestNews($atts = []): string
	{
		$raw = is_array($atts) ? $atts : [];
		if (isset($raw['count']) && !isset($raw['so'])) {
			$raw['so'] = (string) $raw['count'];
		}
		$parsed = shortcode_atts(
			[
				'so' => '3',
			],
			$raw,
			'giapha_tin_moi'
		);
		$limit = max(1, min(6, absint($parsed['so'] ?: 3)));

		$posts = get_posts([
			'post_type'           => 'post',
			'post_status'         => 'publish',
			'posts_per_page'      => $limit,
			'ignore_sticky_posts' => true,
			'no_found_rows'       => true,
		]);

		if ($posts === []) {
			return '<p class="gp-home-news__empty">' . esc_html__('Chưa có tin tức nào được đăng.', 'laca') . '</p>';
		}

		if (function_exists('wp_enqueue_style')) {
			wp_enqueue_style('block-gp-news');
		}

		$lotusSvg = function_exists('laca_gp_lotus_svg') ? laca_gp_lotus_svg(['size' => 56]) : '';
		$html     = '<div class="gp-news-grid">';

		foreach ($posts as $post) {
			$pid   = (int) $post->ID;
			$url   = (string) get_permalink($pid);
			$title = (string) get_the_title($pid);
			$date  = (string) get_the_date('d/m/Y', $pid);

			$cats    = get_the_terms($pid, 'category');
			$catName = '';
			if (!empty($cats) && !is_wp_error($cats)) {
				$filtered = array_filter($cats, static fn($c) => (int) $c->term_id !== 1);
				if (!empty($filtered)) {
					$first   = reset($filtered);
					$catName = (string) $first->name;
				}
			}

			$meta = $catName !== '' ? $date . ' · ' . $catName : $date;

			$thumbHtml = '';
			if (has_post_thumbnail($pid)) {
				$thumbHtml = (string) get_the_post_thumbnail($pid, 'medium_large', [
					'class'    => 'gp-news-card__img',
					'loading'  => 'lazy',
					'decoding' => 'async',
					'alt'      => '',
				]);
			} else {
				$thumbHtml = '<span class="gp-news-card__placeholder" aria-hidden="true">' . $lotusSvg . '</span>';
			}

			$html .= '<a class="gp-news-card" href="' . esc_url($url) . '">';
			$html .= '<div class="gp-news-card__thumb">' . $thumbHtml . '</div>';
			$html .= '<div class="gp-news-card__body">';
			$html .= '<h3 class="gp-news-card__title">' . esc_html($title) . '</h3>';
			$html .= '<span class="gp-news-card__meta">' . esc_html($meta) . '</span>';
			$html .= '</div>';
			$html .= '</a>';
		}

		$html .= '</div>';

		return $html;
	}

	private static function shortenWeekday(string $weekday): string
	{
		$map = [
			'Thứ Hai'  => 'T2',
			'Thứ Ba'   => 'T3',
			'Thứ Tư'   => 'T4',
			'Thứ Năm'  => 'T5',
			'Thứ Sáu'  => 'T6',
			'Thứ Bảy'  => 'T7',
			'Chủ Nhật' => 'CN',
		];

		return $map[$weekday] ?? $weekday;
	}

	/**
	 * [giapha_lich_gio] — lịch giỗ chạp tự động theo năm Dương lịch, nhóm theo tháng.
	 *
	 * Thuộc tính:
	 *  - nam: năm Dương lịch (mặc định năm hiện tại giờ VN; query ?nam= được ưu tiên).
	 *  - su_kien: "co"|"khong" (mặc định "co" — gộp thêm sự kiện dòng họ từ wp_gp_events).
	 *  - qua_khu: "hien"|"an" (mặc định "hien" — làm mờ mốc đã qua; "an" để ẩn mốc đã qua).
	 *
	 * @param array<string, mixed>|string $atts
	 */
	public static function renderAnniversaryCalendar($atts = []): string
	{
		if (function_exists('wp_enqueue_style')) {
			wp_enqueue_style('block-gp-anniversary-calendar');
		}

		if (!PublicAccess::canView()) {
			$currentUrl = get_permalink();
			$loginUrl   = wp_login_url(is_string($currentUrl) && $currentUrl !== '' ? $currentUrl : home_url('/'));

			return '<section class="gp-gio gp-gio--locked" aria-label="' . esc_attr__('Lịch giỗ chạp', 'laca') . '">'
				. '<div class="gp-gio__gate">'
				. '<p class="gp-gio__gate-text">' . esc_html__('Đăng nhập để xem lịch giỗ của dòng họ.', 'laca') . '</p>'
				. '<a class="btn-pill btn-pill--primary" href="' . esc_url($loginUrl) . '">'
				. esc_html__('Đăng nhập', 'laca')
				. '</a>'
				. '</div>'
				. '</section>';
		}

		$defaultYear = DeathAnniversaryService::currentVnYear();
		$raw         = is_array($atts) ? $atts : [];
		$parsed      = shortcode_atts(
			[
				'nam'         => (string) $defaultYear,
				'su_kien'     => 'co',
				'qua_khu'     => 'hien',
				'showUndated' => '1',
			],
			$raw,
			'giapha_lich_gio'
		);
		$showUndated = array_key_exists('showUndated', $raw)
			? (bool) $raw['showUndated']
			: true;

		$attrYear = absint($parsed['nam']);
		$year     = ($attrYear >= DeathAnniversaryService::MIN_YEAR && $attrYear <= DeathAnniversaryService::MAX_YEAR)
			? $attrYear
			: $defaultYear;

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Tham số lọc công khai chỉ đọc (?nam=YYYY)
		if (isset($_GET['nam'])) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$queryYear = absint(wp_unslash((string) $_GET['nam']));
			if ($queryYear >= DeathAnniversaryService::MIN_YEAR && $queryYear <= DeathAnniversaryService::MAX_YEAR) {
				$year = $queryYear;
			}
		}

		$includeEvents = strtolower(trim((string) $parsed['su_kien'])) !== 'khong';
		$hidePast      = strtolower(trim((string) $parsed['qua_khu'])) === 'an';

		$data     = DeathAnniversaryService::forYear($year, $includeEvents);
		$todayIso = DeathAnniversaryService::todayVnIso();
		$todayDt  = DateTimeImmutable::createFromFormat('!Y-m-d', $todayIso, DeathAnniversaryService::vnTimeZone());

		$items = $data['items'];
		if ($hidePast) {
			$items = array_values(array_filter(
				$items,
				static fn(array $item): bool => (string) $item['solar_date'] >= $todayIso
			));
		}

		// Tìm ngày sắp tới gần nhất (>= hôm nay) để làm nổi bật.
		$nearestDate = null;
		foreach ($items as $item) {
			$iso = (string) $item['solar_date'];
			if ($iso >= $todayIso) {
				$nearestDate = $iso;
				break;
			}
		}

		// Nhóm theo tháng Dương lịch (1..12), bỏ tháng trống.
		$byMonth = [];
		foreach ($items as $item) {
			$m = (int) $item['solar_month'];
			if (!isset($byMonth[$m])) {
				$byMonth[$m] = [];
			}
			$byMonth[$m][] = $item;
		}
		ksort($byMonth);

		$baseUrl = get_permalink();
		if (!is_string($baseUrl) || $baseUrl === '') {
			$baseUrl = home_url('/');
		}
		$prevYear = $year > DeathAnniversaryService::MIN_YEAR ? $year - 1 : null;
		$nextYear = $year < DeathAnniversaryService::MAX_YEAR ? $year + 1 : null;

		$headingId = 'gp-gio-heading-' . $year;
		$title     = sprintf(
			/* translators: %d: năm Dương lịch */
			__('Lịch giỗ chạp năm %d', 'laca'),
			$year
		);

		$lotusTitle = function_exists('laca_gp_lotus_svg') ? '<span class="gp-gio__lotus" aria-hidden="true">' . laca_gp_lotus_svg(['size' => 28]) . '</span>' : '';
		$html  = '<section class="gp-gio" aria-labelledby="' . esc_attr($headingId) . '">';
		$html .= '<header class="gp-gio__header">';
		$html .= '<h2 id="' . esc_attr($headingId) . '" class="gp-gio__title">' . $lotusTitle . '<span>' . esc_html($title) . '</span></h2>';
		$html .= '<nav class="gp-gio__years" aria-label="' . esc_attr__('Chọn năm xem lịch giỗ', 'laca') . '">';

		if ($prevYear !== null) {
			$prevUrl = add_query_arg('nam', (string) $prevYear, $baseUrl);
			$html   .= '<a class="gp-gio__year-link" rel="nofollow" href="' . esc_url($prevUrl) . '">'
				. '<span aria-hidden="true">&lsaquo;</span> '
				. esc_html((string) $prevYear)
				. '</a>';
		}
		$html .= '<span class="gp-gio__year-current" aria-current="page">' . esc_html((string) $year) . '</span>';
		if ($nextYear !== null) {
			$nextUrl = add_query_arg('nam', (string) $nextYear, $baseUrl);
			$html   .= '<a class="gp-gio__year-link" rel="nofollow" href="' . esc_url($nextUrl) . '">'
				. esc_html((string) $nextYear)
				. ' <span aria-hidden="true">&rsaquo;</span>'
				. '</a>';
		}
		$html .= '</nav>';
		$html .= '</header>';

		if ($byMonth === []) {
			$emptyText = sprintf(
				/* translators: %d: năm Dương lịch */
				__('Chưa có dữ liệu ngày mất trong năm %d.', 'laca'),
				$year
			);
			$html .= '<p class="gp-gio__empty">' . esc_html($emptyText) . '</p>';
		} else {
			$html .= '<div class="gp-gio__months">';
			foreach ($byMonth as $month => $monthItems) {
				$monthId    = 'gp-gio-month-' . $year . '-' . $month;
				$monthTitle = sprintf(
					/* translators: %d: số tháng Dương lịch (1-12) */
					__('Tháng %d', 'laca'),
					$month
				);

				$html .= '<div class="gp-gio__month">';
				$html .= '<h3 id="' . esc_attr($monthId) . '" class="gp-gio__month-title">' . esc_html($monthTitle) . '</h3>';
				$html .= '<ol class="gp-gio__list" aria-labelledby="' . esc_attr($monthId) . '">';

				foreach ($monthItems as $item) {
					$iso        = (string) $item['solar_date'];
					$isPast     = ($iso < $todayIso);
					$isUpcoming = ($nearestDate !== null && $iso === $nearestDate);
					$type       = (string) $item['type'];
					$badgeSlug  = str_replace('_', '-', $type);

					$itemClasses = 'gp-gio__item';
					if ($isUpcoming) {
						$itemClasses .= ' gp-gio__item--upcoming';
					} elseif ($isPast) {
						$itemClasses .= ' gp-gio__item--past';
					}

					$solarDisplay = sprintf(
						'%02d/%02d/%04d',
						(int) $item['solar_day'],
						(int) $item['solar_month'],
						(int) $item['solar_year']
					);
					$weekday = trim((string) $item['weekday']);
					$dateStr = $weekday !== ''
						? sprintf(
							/* translators: 1: thứ trong tuần, 2: ngày Dương lịch dd/mm/yyyy */
							__('%1$s, %2$s', 'laca'),
							$weekday,
							$solarDisplay
						)
						: $solarDisplay;

					$lunarMonthPart = (bool) $item['lunar_leap']
						? sprintf(
							/* translators: %d: tháng Âm lịch nhuận */
							__('%d nhuận', 'laca'),
							(int) $item['lunar_month']
						)
						: (string) (int) $item['lunar_month'];

					$lunarStr = sprintf(
						/* translators: 1: ngày Âm lịch, 2: tháng Âm lịch (có thể kèm "nhuận"), 3: tên năm Can Chi */
						__('ÂL %1$d/%2$s năm %3$s', 'laca'),
						(int) $item['lunar_day'],
						$lunarMonthPart,
						(string) $item['lunar_year_name']
					);

					$badgeLabel = self::formatAnniversaryBadge($type, isset($item['n']) ? (int) $item['n'] : null);

					$upcomingText = '';
					if ($isUpcoming && $todayDt instanceof DateTimeImmutable) {
						$itemDt = DateTimeImmutable::createFromFormat('!Y-m-d', $iso, DeathAnniversaryService::vnTimeZone());
						if ($itemDt instanceof DateTimeImmutable) {
							$diffDays = (int) $todayDt->diff($itemDt)->format('%r%a');
							if ($diffDays === 0) {
								$upcomingText = __('Sắp tới · Hôm nay', 'laca');
							} elseif ($diffDays > 0) {
								$upcomingText = sprintf(
									/* translators: %d: số ngày còn lại đến ngày giỗ */
									_n('Sắp tới · còn %d ngày', 'Sắp tới · còn %d ngày', $diffDays, 'laca'),
									$diffDays
								);
							}
						}
					}

					$dayBox   = sprintf('%02d', (int) $item['solar_day']);
					$monthBox = sprintf(
						/* translators: %s: tháng 2 chữ số */
						__('Th%s', 'laca'),
						sprintf('%02d', (int) $item['solar_month'])
					);

					$html .= '<li class="' . esc_attr($itemClasses) . '">';
					$html .= '<div class="gp-gio__date-box" aria-hidden="true">';
					$html .= '<b class="gp-gio__day">' . esc_html($dayBox) . '</b>';
					$html .= '<span class="gp-gio__month-short">' . esc_html($monthBox) . '</span>';
					$html .= '</div>';
					$html .= '<div class="gp-gio__dates">';
					$html .= '<time class="gp-gio__solar" datetime="' . esc_attr($iso) . '">' . esc_html($dateStr) . '</time>';
					$html .= '<span class="gp-gio__lunar">' . esc_html($lunarStr) . '</span>';
					$html .= '</div>';

					$html .= '<div class="gp-gio__body">';
					$html .= '<div class="gp-gio__top">';
					$html .= '<span class="gp-gio__badge gp-gio__badge--' . esc_attr($badgeSlug) . '">' . esc_html($badgeLabel) . '</span>';
					if ($upcomingText !== '') {
						$html .= '<span class="gp-gio__upcoming-tag">' . esc_html($upcomingText) . '</span>';
					}
					$html .= '</div>';

					$personId = is_string($item['person_id'] ?? null) ? $item['person_id'] : '';
					if ($personId !== '' && PublicAccess::isEnabled()) {
						$memberUrl = home_url('/gia-pha/members/' . rawurlencode($personId));
						$html     .= '<p class="gp-gio__name"><a class="gp-gio__name-link" href="' . esc_url($memberUrl) . '">'
							. esc_html((string) $item['name'])
							. '</a></p>';
					} elseif ($personId !== '' && is_user_logged_in()) {
						$memberUrl = home_url('/gia-pha/members/' . rawurlencode($personId));
						$html     .= '<p class="gp-gio__name"><a class="gp-gio__name-link" href="' . esc_url($memberUrl) . '">'
							. esc_html((string) $item['name'])
							. '</a></p>';
					} else {
						$html .= '<p class="gp-gio__name">' . esc_html((string) $item['name']) . '</p>';
					}

					$subtitle = self::formatAnniversarySubtitle($item);
					if ($subtitle !== '') {
						$html .= '<p class="gp-gio__meta">' . esc_html($subtitle) . '</p>';
					}
					$html .= '</div>';
					$html .= '</li>';
				}

				$html .= '</ol>';
				$html .= '</div>';
			}
			$html .= '</div>';
		}

		if ($showUndated && $data['unknown'] !== []) {
			$unknownId = 'gp-gio-unknown-' . $year;
			$html     .= '<div class="gp-gio__unknown" aria-labelledby="' . esc_attr($unknownId) . '">';
			$html     .= '<h3 id="' . esc_attr($unknownId) . '" class="gp-gio__unknown-title">'
				. esc_html__('Chưa rõ ngày mất', 'laca')
				. '</h3>';
			$html     .= '<ul class="gp-gio__unknown-list">';
			foreach ($data['unknown'] as $u) {
				$parts = [];
				if (isset($u['generation']) && $u['generation'] !== null) {
					$parts[] = sprintf(
						/* translators: %d: số đời trong gia phả */
						__('Đời %d', 'laca'),
						(int) $u['generation']
					);
				}
				if (isset($u['death_year']) && $u['death_year'] !== null) {
					$parts[] = sprintf(
						/* translators: %d: năm mất */
						__('mất năm %d', 'laca'),
						(int) $u['death_year']
					);
				}

				$uId = (string) ($u['person_id'] ?? '');
				$html .= '<li class="gp-gio__unknown-item">';
				if ($uId !== '') {
					$memberUrl = home_url('/gia-pha/members/' . rawurlencode($uId));
					$html     .= '<a class="gp-gio__name-link" href="' . esc_url($memberUrl) . '">'
						. esc_html((string) $u['name'])
						. '</a>';
				} else {
					$html .= esc_html((string) $u['name']);
				}
				if ($parts !== []) {
					$html .= ' <span class="gp-gio__unknown-meta">(' . esc_html(implode(' · ', $parts)) . ')</span>';
				}
				$html .= '</li>';
			}
			$html .= '</ul>';
			$html .= '</div>';
		}

		$html .= '<p class="gp-gio__note">'
			. esc_html__('Cách tính: 49 ngày và 100 ngày tính cả ngày mất là ngày thứ nhất; ngày giỗ tính theo âm lịch (tháng thiếu 29 ngày thì giỗ ngày 29; ngày mất tháng nhuận gặp năm không nhuận thì giỗ vào tháng thường tương ứng).', 'laca')
			. '</p>';
		$html .= '</section>';

		return $html;
	}

	private static function formatAnniversaryBadge(string $type, ?int $n): string
	{
		switch ($type) {
			case DeathAnniversaryService::TYPE_DAY_49:
				return __('49 ngày', 'laca');
			case DeathAnniversaryService::TYPE_DAY_100:
				return __('100 ngày', 'laca');
			case DeathAnniversaryService::TYPE_GIO_DAU:
				return __('Giỗ đầu (giáp năm)', 'laca');
			case DeathAnniversaryService::TYPE_GIO_HET:
				return __('Giỗ hết (đại tường)', 'laca');
			case DeathAnniversaryService::TYPE_CUSTOM_EVENT:
				return __('Sự kiện dòng họ', 'laca');
			default:
				if ($n !== null && $n >= 3) {
					return sprintf(
						/* translators: %d: số lần giỗ (từ 3 trở đi) */
						__('Giỗ lần thứ %d', 'laca'),
						$n
					);
				}
				return __('Giỗ thường', 'laca');
		}
	}

	/**
	 * @param array<string, mixed> $item
	 */
	private static function formatAnniversarySubtitle(array $item): string
	{
		if (($item['type'] ?? '') === DeathAnniversaryService::TYPE_CUSTOM_EVENT) {
			$parts = [];
			if (!empty($item['location'])) {
				$parts[] = trim((string) $item['location']);
			}
			if (!empty($item['content'])) {
				$parts[] = wp_trim_words(trim((string) $item['content']), 20, '…');
			}
			return implode(' · ', $parts);
		}

		$parts = [];
		if (isset($item['generation']) && $item['generation'] !== null) {
			$parts[] = sprintf(
				/* translators: %d: số đời trong gia phả */
				__('Đời %d', 'laca'),
				(int) $item['generation']
			);
		}

		$origin = is_array($item['origin_death'] ?? null) ? $item['origin_death'] : null;
		if ($origin !== null) {
			$solarOrigin = is_array($origin['solar'] ?? null) ? $origin['solar'] : null;
			$lunarLabel  = sprintf(
				'%02d/%02d%s',
				(int) $origin['lunar_day'],
				(int) $origin['lunar_month'],
				!empty($origin['lunar_leap']) ? ' ' . __('nhuận', 'laca') : ''
			);

			if ($solarOrigin !== null) {
				$solarLabel = sprintf(
					'%02d/%02d/%04d',
					(int) $solarOrigin['day'],
					(int) $solarOrigin['month'],
					(int) $solarOrigin['year']
				);
				$parts[] = sprintf(
					/* translators: 1: ngày mất Dương lịch, 2: ngày mất Âm lịch */
					__('mất %1$s (ÂL %2$s)', 'laca'),
					$solarLabel,
					$lunarLabel
				);
			} elseif (!empty($origin['lunar_year'])) {
				$parts[] = sprintf(
					/* translators: 1: ngày/tháng mất Âm lịch, 2: năm mất Âm lịch */
					__('mất ÂL %1$s/%2$d', 'laca'),
					$lunarLabel,
					(int) $origin['lunar_year']
				);
			} else {
				$parts[] = sprintf(
					/* translators: %s: ngày/tháng mất Âm lịch */
					__('mất ÂL %s', 'laca'),
					$lunarLabel
				);
			}
		}

		return implode(' · ', $parts);
	}

	/**
	 * @return array{members: int, generations: int, families: int}
	 */
	private static function getStats(): array
	{
		$key    = self::TRANSIENT_PREFIX . DataVersion::get();
		$cached = get_transient($key);
		if (
			is_array($cached)
			&& isset($cached['members'], $cached['generations'], $cached['families'])
		) {
			return [
				'members'     => (int) $cached['members'],
				'generations' => (int) $cached['generations'],
				'families'    => (int) $cached['families'],
			];
		}

		global $wpdb;
		$personsTable = Schema::personsTable();
		$relsTable    = Schema::relationshipsTable();

		$members     = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$personsTable}");
		$genRow      = $members > 0
			? $wpdb->get_row("SELECT MIN(generation) AS min_g, MAX(generation) AS max_g FROM {$personsTable} WHERE generation IS NOT NULL", ARRAY_A)
			: null;
		$generations = ($genRow && $genRow['min_g'] !== null && $genRow['max_g'] !== null)
			? max(1, (int) $genRow['max_g'] - (int) $genRow['min_g'] + 1)
			: 0;
		$families    = $members > 0
			? (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$relsTable} WHERE type = %s", 'marriage'))
			: 0;

		$stats = [
			'members'     => $members,
			'generations' => $generations,
			'families'    => $families,
		];

		set_transient($key, $stats, 12 * HOUR_IN_SECONDS);

		return $stats;
	}
}
