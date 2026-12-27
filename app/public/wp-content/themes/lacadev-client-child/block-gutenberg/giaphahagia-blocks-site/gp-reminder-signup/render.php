<?php
/**
 * Render block lacadev/gp-reminder-signup (Đăng ký nhắc giỗ + theo dõi lịch webcal/Google — GP-08 P5).
 *
 * @var array<string, mixed> $attributes
 */

use App\GiaPha\Security\GuestGuard;

if (!defined('ABSPATH')) {
	exit;
}

if (!is_admin()) {
	GuestGuard::enqueueRecaptchaIfConfigured();
}

$title = trim((string) ($attributes['title'] ?? ''));
if ($title === '') {
	$title = __('Nhận thông báo nhắc ngày giỗ chạp', 'laca');
}
$desc = trim((string) ($attributes['desc'] ?? ''));
if ($desc === '') {
	$desc = __('Đăng ký email để nhận nhắc lịch trước 7 ngày và 1 ngày (xác nhận qua email, có thể huỷ bất kỳ lúc nào).', 'laca');
}
$showCalendarLinks = !isset($attributes['showCalendarLinks']) || (bool) $attributes['showCalendarLinks'];
$mwStyle           = function_exists('laca_gp_block_maxwidth_style') ? laca_gp_block_maxwidth_style($attributes) : '';
$extraClass        = !empty($attributes['className']) ? ' ' . sanitize_html_class((string) $attributes['className']) : '';

$icsUrl    = rest_url('giapha/v1/calendar.ics');
$webcalUrl = preg_replace('#^https?://#i', 'webcal://', $icsUrl);
$gcalUrl   = 'https://calendar.google.com/calendar/r?cid=' . rawurlencode((string) $webcalUrl);

$config = [
	'apiSubscribe'  => rest_url('giapha/v1/reminders/subscribe'),
	'apiGuestToken' => rest_url('giapha/v1/guest-token'),
	'i18n'          => [
		'submitting' => __('Đang gửi đăng ký…', 'laca'),
		'success'    => __('Nếu địa chỉ hợp lệ, bạn sẽ nhận được email xác nhận.', 'laca'),
		'error'      => __('Không thể đăng ký lúc này. Vui lòng kiểm tra email và thử lại.', 'laca'),
	],
];
?>
<section class="container-fluid gp-reminder-section<?php echo esc_attr($extraClass); ?>"
	data-gp-reminder="<?php echo esc_attr((string) wp_json_encode($config, JSON_UNESCAPED_UNICODE)); ?>">
	<div class="gp-block__maxwidth" style="<?php echo esc_attr($mwStyle); ?>">
		<div class="gp-reminder-box">
			<div class="gp-reminder-box__copy">
				<h2 class="gp-reminder-box__title"><?php echo esc_html($title); ?></h2>
				<p class="gp-reminder-box__desc"><?php echo esc_html($desc); ?></p>
			</div>

			<form class="gp-reminder-form" data-gp-reminder-form novalidate>
				<input type="text" name="hp_website" value="" tabindex="-1" autocomplete="off" aria-hidden="true" class="gp-hp-field">
				<div class="gp-reminder-form__row">
					<label class="screen-reader-text" for="gp-rem-email"><?php esc_html_e('Địa chỉ email', 'laca'); ?></label>
					<input id="gp-rem-email" type="email" name="email" required placeholder="<?php esc_attr_e('nhap-email@vidu.com', 'laca'); ?>">

					<label class="screen-reader-text" for="gp-rem-days"><?php esc_html_e('Thời điểm nhắc', 'laca'); ?></label>
					<select id="gp-rem-days" name="days_before">
						<option value="7,1"><?php esc_html_e('Nhắc trước 7 ngày & 1 ngày', 'laca'); ?></option>
						<option value="7"><?php esc_html_e('Chỉ nhắc trước 7 ngày', 'laca'); ?></option>
						<option value="1"><?php esc_html_e('Chỉ nhắc trước 1 ngày', 'laca'); ?></option>
					</select>

					<button type="submit" class="btn-pill btn-pill--primary" data-gp-reminder-submit>
						<?php esc_html_e('Đăng ký nhắc lịch', 'laca'); ?>
					</button>
				</div>
				<div class="gp-reminder-form__options" style="margin-top:0.75rem;">
					<label class="gp-reminder-form__check" style="display:inline-flex;align-items:center;gap:0.5rem;font-size:0.9375rem;cursor:pointer;">
						<input type="checkbox" name="notify_longevity" value="1" checked>
						<span><?php esc_html_e('Nhận thêm nhắc mừng thọ các cụ (70, 80, 90, 100 tuổi âm)', 'laca'); ?></span>
					</label>
				</div>
				<div class="gp-reminder-form__msg" data-gp-reminder-msg aria-live="polite"></div>
			</form>

			<?php if ($showCalendarLinks) : ?>
				<div class="gp-reminder-box__cal">
					<span class="gp-reminder-box__cal-label"><?php esc_html_e('Hoặc đồng bộ trực tiếp vào lịch:', 'laca'); ?></span>
					<div class="gp-reminder-box__cal-links">
						<a class="btn-pill btn-pill--outline" href="<?php echo esc_url((string) $webcalUrl, ['webcal', 'http', 'https']); ?>">
							<?php esc_html_e('Theo dõi trên điện thoại', 'laca'); ?>
						</a>
						<a class="btn-pill btn-pill--outline" href="<?php echo esc_url($gcalUrl); ?>" target="_blank" rel="noopener noreferrer">
							<?php esc_html_e('Thêm vào Google Lịch', 'laca'); ?>
						</a>
						<a class="btn-pill btn-pill--outline" href="<?php echo esc_url($icsUrl); ?>" download="lich-gio-chap.ics">
							<?php esc_html_e('Tải tệp lịch (.ics)', 'laca'); ?>
						</a>
					</div>
				</div>
			<?php endif; ?>
		</div>
	</div>
</section>
