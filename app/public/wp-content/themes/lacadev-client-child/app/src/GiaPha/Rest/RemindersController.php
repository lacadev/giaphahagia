<?php
/**
 * REST endpoints cho nhắc ngày giỗ & lịch theo dõi .ics (GP-08 P5):
 * - POST /giapha/v1/reminders/subscribe   (công khai + GuestGuard)
 * - GET  /giapha/v1/reminders/confirm     (xác nhận 2 bước bằng token)
 * - GET  /giapha/v1/reminders/unsubscribe (huỷ 1 chạm bằng token)
 * - GET  /giapha/v1/calendar.ics          (text/calendar theo PublicAccess)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Security\GuestGuard;
use App\GiaPha\Services\IcsFeedService;
use App\GiaPha\Services\ReminderService;
use WP_Error;
use WP_HTTP_Response;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class RemindersController extends BaseController
{
    private static ?string $pendingIcs = null;

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/reminders/subscribe', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'subscribe'],
            'permission_callback' => [self::class, 'requireView'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/reminders/confirm', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'confirm'],
            'permission_callback' => '__return_true',
        ]);

        register_rest_route(self::REST_NAMESPACE, '/reminders/unsubscribe', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'unsubscribe'],
            'permission_callback' => '__return_true',
        ]);

        register_rest_route(self::REST_NAMESPACE, '/calendar.ics', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'calendarIcs'],
            'permission_callback' => [self::class, 'requireView'],
        ]);
    }

    public static function subscribe(WP_REST_Request $request)
    {
        $guard = GuestGuard::verify('reminder_subscribe', $request, ['rate_bucket' => 'reminder']);
        if ($guard instanceof WP_Error) {
            return $guard;
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            $body = [];
        }
        $email           = (string) ($body['email'] ?? $request->get_param('email') ?? '');
        $days            = (string) ($body['days_before'] ?? $request->get_param('days_before') ?? '7,1');
        $rawLongevity    = $body['notify_longevity'] ?? $request->get_param('notify_longevity');
        $notifyLongevity = $rawLongevity === null ? true : rest_sanitize_boolean($rawLongevity);

        $res = ReminderService::subscribe($email, $days, $notifyLongevity);
        return self::fromResult($res, 200);
    }

    public static function confirm(WP_REST_Request $request)
    {
        $action = (string) ($request->get_param('action') ?? '');
        $id     = (string) ($request->get_param('id') ?? '');
        $sig    = (string) ($request->get_param('sig') ?? '');

        $isUpdatePrefs = ($action === 'update_prefs') || ($id !== '' && $sig !== '');
        if ($isUpdatePrefs) {
            $days = (string) ($request->get_param('days') ?? '');
            $exp  = (int) ($request->get_param('exp') ?? 0);
            $res  = ReminderService::confirmUpdatePrefs($id, $days, $exp, $sig);
        } else {
            $token = (string) ($request->get_param('token') ?? '');
            $res   = ReminderService::confirm($token);
        }

        if ($request->get_param('format') === 'json') {
            return self::fromResult($res);
        }

        if (is_wp_error($res)) {
            $errData = $res->get_error_data();
            $status  = is_array($errData) && isset($errData['status']) ? (int) $errData['status'] : 400;
            $title   = __('Xác nhận không thành công', 'laca');
            $msg     = $res->get_error_message();
            self::outputSimpleHtmlPage($title, $msg, $status);
            exit;
        }

        $title = $isUpdatePrefs
            ? __('Đã cập nhật tuỳ chọn nhắc lịch giỗ chạp', 'laca')
            : __('Đã xác nhận nhận nhắc lịch giỗ chạp', 'laca');
        $msg = $isUpdatePrefs
            ? __('Tuỳ chọn nhận nhắc ngày giỗ chạp của Quý vị đã được cập nhật thành công.', 'laca')
            : __('Đăng ký của Quý vị đã được kích hoạt. Hệ thống sẽ gửi email nhắc các ngày giỗ sắp tới vào 06:00 sáng.', 'laca');
        self::outputSimpleHtmlPage($title, $msg, 200);
        exit;
    }

    public static function unsubscribe(WP_REST_Request $request)
    {
        $token = (string) ($request->get_param('token') ?? '');
        $id    = (string) ($request->get_param('id') ?? '');
        $sig   = (string) ($request->get_param('sig') ?? '');
        $res   = ($id !== '' && $sig !== '')
            ? ReminderService::unsubscribeBySignature($id, $sig)
            : ReminderService::unsubscribe($token);

        if ($request->get_param('format') === 'json') {
            return self::fromResult($res);
        }

        $title = is_wp_error($res)
            ? __('Huỷ đăng ký không thành công', 'laca')
            : __('Đã huỷ nhận email nhắc giỗ chạp', 'laca');
        $msg   = is_wp_error($res)
            ? $res->get_error_message()
            : __('Quý vị sẽ không còn nhận email nhắc giỗ tự động từ trang gia phả.', 'laca');
        self::outputSimpleHtmlPage($title, $msg, is_wp_error($res) ? 400 : 200);
        exit;
    }

    public static function calendarIcs(WP_REST_Request $request): WP_REST_Response
    {
        self::$pendingIcs = IcsFeedService::buildCalendarIcs(2);
        $res              = new WP_REST_Response(['ok' => true], 200);
        $res->header('Content-Type', 'text/calendar; charset=utf-8');
        $res->header('Cache-Control', PublicAccess::isEnabled() ? 'public, max-age=3600' : 'private, max-age=3600');
        return $res;
    }

    public static function serveRawIcs(bool $served, WP_HTTP_Response $result, WP_REST_Request $request): bool
    {
        if ($served || $request->get_route() !== '/' . self::REST_NAMESPACE . '/calendar.ics' || self::$pendingIcs === null) {
            return $served;
        }
        $body             = self::$pendingIcs;
        self::$pendingIcs = null;

        status_header(200);
        header('Content-Type: text/calendar; charset=utf-8');
        header('Content-Disposition: inline; filename="lich-gio-chap.ics"');
        header('Cache-Control: ' . (PublicAccess::isEnabled() ? 'public, max-age=3600' : 'private, max-age=3600'));
        echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        return true;
    }

    private static function outputSimpleHtmlPage(string $title, string $message, int $status): void
    {
        status_header($status);
        header('Content-Type: text/html; charset=utf-8');
        $homeUrl = esc_url(home_url('/lich-gio-chap/'));
        echo '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
            . esc_html($title)
            . '</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#fbf7ef;color:#2b231b;margin:0;padding:40px 20px}.box{max-width:520px;margin:40px auto;background:#fffdf9;border:1px solid #e5dccb;border-radius:12px;padding:28px;text-align:center}h1{color:#8a1c1c;font-size:22px;margin:0 0 12px}p{line-height:1.6;margin:0 0 20px}a{display:inline-block;background:#8a1c1c;color:#fff;padding:10px 22px;border-radius:999px;text-decoration:none;font-weight:600}</style></head><body><div class="box"><h1>'
            . esc_html($title) . '</h1><p>' . esc_html($message) . '</p><a href="' . $homeUrl . '">'
            . esc_html__('Về trang Lịch giỗ chạp', 'laca') . '</a></div></body></html>';
    }
}
