<?php
/**
 * Dịch vụ đăng ký & gửi email nhắc ngày giỗ chạp (GP-08 P5 + R6, R13, R19).
 *
 * - Xác nhận 2 bước (double opt-in): lưu `hash('sha256', token)` trong DB (không lưu token thô).
 * - Email đã xác nhận đăng ký lại: chỉ cập nhật `days_before`, không reset `confirmed_at` hay token.
 * - Giới hạn gửi thư xác nhận tối đa 1 lần / 10 phút cho mỗi địa chỉ email.
 * - Link huỷ 1 chạm dùng chữ ký HMAC `id` + `sig` (và hỗ trợ token hash tương thích).
 * - Khi PublicAccess tắt: cron chỉ gửi cho email thuộc tài khoản đang có quyền `giapha_view`.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Database\Schema;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class ReminderService
{
    public const ALLOWED_DAYS          = ['7', '1', '7,1'];
    public const CONFIRM_COOLDOWN_SECS = 600; // 10 phút / email

    public static function hashToken(string $rawToken): string
    {
        return hash('sha256', $rawToken);
    }

    public static function unsubscribeSignature(string $id, string $email): string
    {
        return hash_hmac('sha256', 'unsub|' . $id . '|' . strtolower(trim($email)), MediaStorage::getSecret());
    }

    /**
     * Đăng ký nhận nhắc giỗ (double opt-in) và gửi email xác nhận.
     *
     * @return array{id: string, email: string, days_before: string, status: string, throttled?: bool}|WP_Error
     */
    public static function subscribe(string $rawEmail, string $rawDays = '7,1')
    {
        $email = sanitize_email(trim($rawEmail));
        if ($email === '' || !is_email($email) || strlen($email) > 190) {
            return Validator::invalid('email', __('Địa chỉ email không hợp lệ.', 'laca'));
        }

        $days = self::normalizeDaysBefore($rawDays);

        global $wpdb;
        $table = Schema::subscribersTable();
        $now   = gmdate('Y-m-d H:i:s');

        $existing = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE email = %s LIMIT 1", $email),
            ARRAY_A
        );

        // R13: Email đã xác nhận và chưa huỷ -> chỉ cập nhật days_before, KHÔNG reset confirmed_at / token.
        if (
            is_array($existing) &&
            !empty($existing['confirmed_at']) &&
            empty($existing['unsubscribed_at'])
        ) {
            $id = (string) $existing['id'];
            $wpdb->update(
                $table,
                ['days_before' => $days],
                ['id' => $id],
                ['%s'],
                ['%s']
            );
            return [
                'id'          => $id,
                'email'       => $email,
                'days_before' => $days,
                'status'      => 'already_confirmed',
            ];
        }

        // R13: Giới hạn gửi thư xác nhận 1 lần / 10 phút cho mỗi địa chỉ email
        $cdKey     = 'gp_rem_cd_' . substr(hash('sha256', strtolower($email)), 0, 24);
        $throttled = (bool) get_transient($cdKey);

        $rawToken  = bin2hex(random_bytes(32));
        $tokenHash = self::hashToken($rawToken);

        if (is_array($existing)) {
            $id = (string) $existing['id'];
            if (!$throttled) {
                $wpdb->update(
                    $table,
                    [
                        'token'           => $tokenHash,
                        'days_before'     => $days,
                        'confirmed_at'    => null,
                        'unsubscribed_at' => null,
                    ],
                    ['id' => $id],
                    ['%s', '%s', '%s', '%s'],
                    ['%s']
                );
            } else {
                $wpdb->update(
                    $table,
                    ['days_before' => $days],
                    ['id' => $id],
                    ['%s'],
                    ['%s']
                );
            }
        } else {
            $id = wp_generate_uuid4();
            $ok = $wpdb->insert(
                $table,
                [
                    'id'              => $id,
                    'email'           => $email,
                    'token'           => $tokenHash,
                    'confirmed_at'    => null,
                    'days_before'     => $days,
                    'created_at'      => $now,
                    'unsubscribed_at' => null,
                ],
                ['%s', '%s', '%s', '%s', '%s', '%s', '%s']
            );
            if ($ok === false) {
                return new WP_Error('giapha_server', __('Không thể lưu đăng ký nhận nhắc giỗ.', 'laca'), ['status' => 500]);
            }
        }

        if (!$throttled) {
            set_transient($cdKey, '1', self::CONFIRM_COOLDOWN_SECS);
            $confirmUrl = add_query_arg('token', $rawToken, rest_url('giapha/v1/reminders/confirm'));
            $site       = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
            $subject    = sprintf(
                /* translators: %s: tên trang */
                __('[%s] Xác nhận đăng ký nhận nhắc ngày giỗ chạp', 'laca'),
                $site
            );
            $body = sprintf(
                /* translators: 1: tên trang, 2: liên kết xác nhận */
                __("Kính chào Quý vị,\n\nQuý vị (hoặc ai đó) vừa đăng ký nhận thông báo nhắc ngày giỗ chạp của %1\$s.\nVui lòng bấm vào liên kết sau để xác nhận đăng ký:\n%2\$s\n\nNếu không phải Quý vị thực hiện, vui lòng bỏ qua email này.\n", 'laca'),
                $site,
                $confirmUrl
            );

            @wp_mail($email, $subject, $body);
        }

        return [
            'id'          => $id,
            'email'       => $email,
            'days_before' => $days,
            'status'      => 'pending_confirmation',
            'throttled'   => $throttled,
        ];
    }

    /**
     * Xác nhận đăng ký bằng token gốc (so khớp SHA-256 trong DB).
     *
     * @return array{confirmed: bool, email: string}|WP_Error
     */
    public static function confirm(string $token)
    {
        $clean = trim($token);
        if (!preg_match('/^[a-f0-9]{64}$/', $clean)) {
            return Validator::invalid('token', __('Liên kết xác nhận không hợp lệ.', 'laca'));
        }

        global $wpdb;
        $table     = Schema::subscribersTable();
        $tokenHash = self::hashToken($clean);
        $row       = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE token = %s LIMIT 1", $tokenHash),
            ARRAY_A
        );

        if (!is_array($row)) {
            return new WP_Error('giapha_not_found', __('Liên kết xác nhận không tồn tại hoặc đã hết hạn.', 'laca'), ['status' => 404]);
        }

        $wpdb->update(
            $table,
            [
                'confirmed_at'    => gmdate('Y-m-d H:i:s'),
                'unsubscribed_at' => null,
            ],
            ['id' => (string) $row['id']],
            ['%s', '%s'],
            ['%s']
        );

        return [
            'confirmed' => true,
            'email'     => (string) $row['email'],
        ];
    }

    /**
     * Huỷ nhận nhắc giỗ 1 chạm bằng token gốc (so khớp SHA-256 trong DB).
     *
     * @return array{unsubscribed: bool, email: string}|WP_Error
     */
    public static function unsubscribe(string $token)
    {
        $clean = trim($token);
        if (!preg_match('/^[a-f0-9]{64}$/', $clean)) {
            return Validator::invalid('token', __('Liên kết huỷ đăng ký không hợp lệ.', 'laca'));
        }

        global $wpdb;
        $table     = Schema::subscribersTable();
        $tokenHash = self::hashToken($clean);
        $row       = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE token = %s LIMIT 1", $tokenHash),
            ARRAY_A
        );

        if (!is_array($row)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy đăng ký tương ứng.', 'laca'), ['status' => 404]);
        }

        $wpdb->update(
            $table,
            ['unsubscribed_at' => gmdate('Y-m-d H:i:s')],
            ['id' => (string) $row['id']],
            ['%s'],
            ['%s']
        );

        return [
            'unsubscribed' => true,
            'email'        => (string) $row['email'],
        ];
    }

    /**
     * Huỷ nhận nhắc giỗ 1 chạm bằng ID + chữ ký HMAC (không cần lưu token thô trong DB).
     *
     * @return array{unsubscribed: bool, email: string}|WP_Error
     */
    public static function unsubscribeBySignature(string $id, string $sig)
    {
        if (!Validator::isUuid($id) || !preg_match('/^[a-f0-9]{64}$/', trim($sig))) {
            return Validator::invalid('token', __('Liên kết huỷ đăng ký không hợp lệ.', 'laca'));
        }

        global $wpdb;
        $table = Schema::subscribersTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id),
            ARRAY_A
        );

        if (!is_array($row)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy đăng ký tương ứng.', 'laca'), ['status' => 404]);
        }

        $expected = self::unsubscribeSignature((string) $row['id'], (string) $row['email']);
        if (!hash_equals($expected, trim($sig))) {
            return Validator::invalid('token', __('Liên kết huỷ đăng ký không hợp lệ.', 'laca'));
        }

        $wpdb->update(
            $table,
            ['unsubscribed_at' => gmdate('Y-m-d H:i:s')],
            ['id' => (string) $row['id']],
            ['%s'],
            ['%s']
        );

        return [
            'unsubscribed' => true,
            'email'        => (string) $row['email'],
        ];
    }

    /**
     * Cron 06:00 giờ VN hằng ngày: tìm mốc giỗ trước 7 ngày & 1 ngày, gửi 1 email gộp/người theo lô 50.
     * Khi PublicAccess tắt: chỉ gửi cho email thuộc tài khoản đang có quyền `giapha_view`.
     *
     * @return array{sent: int, skipped: int, matches_1d: int, matches_7d: int}
     */
    public static function sendDailyReminders(?string $todayVnIso = null): array
    {
        $tz    = DeathAnniversaryService::vnTimeZone();
        $today = $todayVnIso !== null
            ? \DateTimeImmutable::createFromFormat('!Y-m-d', $todayVnIso, $tz)
            : new \DateTimeImmutable('today', $tz);
        if (!$today instanceof \DateTimeImmutable) {
            $today = new \DateTimeImmutable('today', $tz);
        }

        $target1 = $today->modify('+1 day')->format('Y-m-d');
        $target7 = $today->modify('+7 days')->format('Y-m-d');

        $years = array_values(array_unique([
            (int) $today->format('Y'),
            (int) $today->modify('+7 days')->format('Y'),
        ]));

        $items1 = [];
        $items7 = [];
        foreach ($years as $yr) {
            $data = DeathAnniversaryService::forYear($yr, true);
            foreach ($data['items'] ?? [] as $item) {
                $iso = (string) ($item['solar_date'] ?? '');
                if ($iso === $target1) {
                    $items1[] = $item;
                } elseif ($iso === $target7) {
                    $items7[] = $item;
                }
            }
        }

        if ($items1 === [] && $items7 === []) {
            return [
                'sent'       => 0,
                'skipped'    => 0,
                'matches_1d' => 0,
                'matches_7d' => 0,
            ];
        }

        $publicEnabled = PublicAccess::isEnabled();

        global $wpdb;
        $table   = Schema::subscribersTable();
        $site    = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
        $sent    = 0;
        $skipped = 0;
        $offset  = 0;
        $batch   = 50;

        while (true) {
            $subs = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT id, email, days_before FROM {$table} WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL ORDER BY created_at ASC LIMIT %d OFFSET %d",
                    $batch,
                    $offset
                ),
                ARRAY_A
            );
            if (!is_array($subs) || $subs === []) {
                break;
            }

            foreach ($subs as $sub) {
                $recipientEmail = (string) $sub['email'];

                // R6: Khi PublicAccess tắt, chỉ gửi cho email thuộc user WordPress có quyền giapha_view
                if (!$publicEnabled) {
                    $wpUser = get_user_by('email', $recipientEmail);
                    if (!$wpUser || !Capabilities::can(Capabilities::CAP_VIEW, (int) $wpUser->ID)) {
                        $skipped++;
                        continue;
                    }
                }

                $prefs    = array_map('trim', explode(',', (string) $sub['days_before']));
                $selected = [];
                if (in_array('1', $prefs, true) && $items1 !== []) {
                    foreach ($items1 as $it) {
                        $selected[] = ['days' => 1, 'item' => $it];
                    }
                }
                if (in_array('7', $prefs, true) && $items7 !== []) {
                    foreach ($items7 as $it) {
                        $selected[] = ['days' => 7, 'item' => $it];
                    }
                }

                if ($selected === []) {
                    $skipped++;
                    continue;
                }

                $lines = [
                    sprintf(
                        /* translators: %s: tên dòng họ/trang */
                        __('Kính báo các ngày giỗ chạp & sự kiện sắp tới của %s:', 'laca'),
                        $site
                    ),
                    '',
                ];

                foreach ($selected as $entry) {
                    $it       = $entry['item'];
                    $daysLeft = (int) $entry['days'];
                    $whenTag  = $daysLeft === 1 ? __('Ngày mai (còn 1 ngày)', 'laca') : __('Tuần tới (còn 7 ngày)', 'laca');
                    $solar    = (string) ($it['solar_display'] ?? $it['solar_date'] ?? '');
                    $weekday  = (string) ($it['weekday'] ?? '');
                    $lunar    = sprintf(
                        '%02d/%02d%s %s',
                        (int) ($it['lunar_day'] ?? 1),
                        (int) ($it['lunar_month'] ?? 1),
                        !empty($it['lunar_leap']) ? ' ' . __('nhuận', 'laca') : '',
                        (string) ($it['lunar_year_name'] ?? '')
                    );
                    $pid     = is_string($it['person_id'] ?? null) ? $it['person_id'] : '';
                    $link    = $pid !== '' ? home_url('/gia-pha/members/' . rawurlencode($pid)) : home_url('/lich-gio-chap/');
                    $lines[] = sprintf(
                        /* translators: 1: thời điểm, 2: tên, 3: loại, 4: thứ, 5: ngày dương, 6: ngày âm, 7: liên kết */
                        __('- [%1$s] %2$s (%3$s) — %4$s %5$s (Âm lịch %6$s) — %7$s', 'laca'),
                        $whenTag,
                        (string) ($it['name'] ?? ''),
                        (string) ($it['label'] ?? $it['type'] ?? ''),
                        $weekday,
                        $solar,
                        trim($lunar),
                        $link
                    );
                }

                $unsubUrl = add_query_arg(
                    [
                        'id'  => (string) $sub['id'],
                        'sig' => self::unsubscribeSignature((string) $sub['id'], $recipientEmail),
                    ],
                    rest_url('giapha/v1/reminders/unsubscribe')
                );
                $lines[] = '';
                $lines[] = __('Xem đầy đủ lịch cả năm: ', 'laca') . home_url('/lich-gio-chap/');
                $lines[] = __('Huỷ nhận email nhắc giỗ: ', 'laca') . $unsubUrl;

                $subject = sprintf(
                    /* translators: 1: tên trang, 2: số mốc giỗ */
                    __('[%1$s] Nhắc lịch giỗ chạp sắp tới (%2$d mốc)', 'laca'),
                    $site,
                    count($selected)
                );

                @wp_mail($recipientEmail, $subject, implode("\n", $lines));
                $sent++;
            }

            if (count($subs) < $batch) {
                break;
            }
            $offset += $batch;
        }

        return [
            'sent'       => $sent,
            'skipped'    => $skipped,
            'matches_1d' => count($items1),
            'matches_7d' => count($items7),
        ];
    }

    private static function normalizeDaysBefore(string $raw): string
    {
        $parts = array_values(array_unique(array_filter(array_map('trim', explode(',', $raw)), static fn($v): bool => in_array($v, ['1', '7'], true))));
        if (count($parts) === 2) {
            return '7,1';
        }
        if (count($parts) === 1) {
            return $parts[0];
        }
        return '7,1';
    }
}
