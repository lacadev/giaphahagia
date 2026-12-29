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
    public const CONFIRM_COOLDOWN_SECS = 600;       // 10 phút / email
    public const UPDATE_PREFS_TTL_SECS = 48 * 3600; // 48 giờ cho link xác nhận đổi tuỳ chọn
    public const LONGEVITY_SENT_OPTION = 'giapha_longevity_sent_keys';

    public static function hashToken(string $rawToken): string
    {
        return hash('sha256', $rawToken);
    }

    public static function unsubscribeSignature(string $id, string $email): string
    {
        return hash_hmac('sha256', 'unsub|' . $id . '|' . strtolower(trim($email)), MediaStorage::getSecret());
    }

    public static function updatePrefsSignature(string $id, string $days, int $exp): string
    {
        return hash_hmac('sha256', 'update_prefs|' . $id . '|' . $days . '|' . $exp, MediaStorage::getSecret());
    }

    /**
     * Đăng ký nhận nhắc giỗ (double opt-in) và gửi email xác nhận.
     * Mọi nhánh hợp lệ (mới, chờ xác nhận, đã xác nhận, đang cooldown) trả cùng 1 phản hồi trung lập
     * để không làm lộ trạng thái tồn tại của email và không đổi tuỳ chọn khi chưa xác nhận qua email.
     *
     * @return array{ok: bool, message: string}|WP_Error
     */
    public static function subscribe(string $rawEmail, string $rawDays = '7,1', bool $notifyLongevity = true)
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

        // Cooldown 10 phút / email áp dụng cho mọi nhánh (mới, chờ xác nhận, đã xác nhận).
        $cdKey     = 'gp_rem_cd_' . substr(hash('sha256', strtolower($email)), 0, 24);
        $throttled = (bool) get_transient($cdKey);

        $uniformResponse = [
            'ok'      => true,
            'message' => __('Nếu địa chỉ hợp lệ, bạn sẽ nhận được email xác nhận.', 'laca'),
        ];

        // GP-08b S3: Email đã xác nhận -> KHÔNG cập nhật days_before ngay; gửi email kèm link HMAC có hạn 48h.
        if (
            is_array($existing) &&
            !empty($existing['confirmed_at']) &&
            empty($existing['unsubscribed_at'])
        ) {
            if (!$throttled) {
                $id  = (string) $existing['id'];
                $exp = time() + self::UPDATE_PREFS_TTL_SECS;
                $sig = self::updatePrefsSignature($id, $days, $exp);
                $confirmUpdateUrl = add_query_arg(
                    [
                        'action' => 'update_prefs',
                        'id'     => $id,
                        'days'   => $days,
                        'exp'    => $exp,
                        'sig'    => $sig,
                    ],
                    rest_url('giapha/v1/reminders/confirm')
                );
                $site    = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
                $subject = sprintf(
                    /* translators: %s: tên trang */
                    __('[%s] Xác nhận đổi tuỳ chọn nhắc ngày giỗ chạp', 'laca'),
                    $site
                );
                $daysLabel = self::formatDaysBeforeLabel($days);
                $body      = sprintf(
                    /* translators: 1: tên trang, 2: lịch nhắc mới, 3: liên kết xác nhận có hạn 48 giờ */
                    __("Kính chào Quý vị,\n\nHệ thống của %1\$s vừa nhận được yêu cầu đổi tuỳ chọn nhắc ngày giỗ chạp sang: %2\$s.\nĐể áp dụng thay đổi này, vui lòng bấm vào liên kết sau (có hiệu lực trong 48 giờ):\n%3\$s\n\nNếu không phải Quý vị yêu cầu, vui lòng bỏ qua email này — tuỳ chọn hiện tại của Quý vị sẽ không bị thay đổi.\n", 'laca'),
                    $site,
                    $daysLabel,
                    $confirmUpdateUrl
                );

                set_transient($cdKey, '1', self::CONFIRM_COOLDOWN_SECS);
                @wp_mail($email, $subject, $body);
            }

            return $uniformResponse;
        }

        $rawToken  = bin2hex(random_bytes(32));
        $tokenHash = self::hashToken($rawToken);

        if (is_array($existing)) {
            $id = (string) $existing['id'];
            if (!$throttled) {
                $wpdb->update(
                    $table,
                    [
                        'token'            => $tokenHash,
                        'days_before'      => $days,
                        'notify_longevity' => $notifyLongevity ? 1 : 0,
                        'confirmed_at'     => null,
                        'unsubscribed_at'  => null,
                    ],
                    ['id' => $id],
                    ['%s', '%s', '%d', '%s', '%s'],
                    ['%s']
                );
            }
        } else {
            $id = wp_generate_uuid4();
            $ok = $wpdb->insert(
                $table,
                [
                    'id'               => $id,
                    'email'            => $email,
                    'token'            => $tokenHash,
                    'confirmed_at'     => null,
                    'days_before'      => $days,
                    'notify_longevity' => $notifyLongevity ? 1 : 0,
                    'created_at'       => $now,
                    'unsubscribed_at'  => null,
                ],
                ['%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s']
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

        return $uniformResponse;
    }

    /**
     * Xác nhận đổi tuỳ chọn `days_before` qua liên kết ký HMAC có hạn 48 giờ (GP-08b S3).
     *
     * @return array{updated: bool, days_before: string, email: string}|WP_Error
     */
    public static function confirmUpdatePrefs(string $id, string $rawDays, int $exp, string $sig)
    {
        $cleanDays = trim($rawDays);
        $cleanSig  = strtolower(trim($sig));
        if (
            !Validator::isUuid($id) ||
            !in_array($cleanDays, self::ALLOWED_DAYS, true) ||
            $exp <= 0 ||
            !preg_match('/^[a-f0-9]{64}$/', $cleanSig)
        ) {
            return Validator::invalid('sig', __('Liên kết xác nhận đổi tuỳ chọn không hợp lệ.', 'laca'));
        }

        if (time() > $exp) {
            return new WP_Error(
                'giapha_expired',
                __('Liên kết xác nhận đổi tuỳ chọn đã hết hạn (quá 48 giờ). Vui lòng gửi lại yêu cầu.', 'laca'),
                ['status' => 400]
            );
        }

        $expected = self::updatePrefsSignature($id, $cleanDays, $exp);
        if (!hash_equals($expected, $cleanSig)) {
            return Validator::invalid('sig', __('Liên kết xác nhận đổi tuỳ chọn không hợp lệ hoặc đã bị sửa đổi.', 'laca'));
        }

        global $wpdb;
        $table = Schema::subscribersTable();
        $row   = $wpdb->get_row(
            $wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id),
            ARRAY_A
        );
        if (!is_array($row) || empty($row['confirmed_at']) || !empty($row['unsubscribed_at'])) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy đăng ký đang hoạt động tương ứng.', 'laca'), ['status' => 404]);
        }

        $wpdb->update(
            $table,
            ['days_before' => $cleanDays],
            ['id' => $id],
            ['%s'],
            ['%s']
        );

        return [
            'updated'     => true,
            'days_before' => $cleanDays,
            'email'       => (string) $row['email'],
        ];
    }

    private static function formatDaysBeforeLabel(string $days): string
    {
        if ($days === '7') {
            return __('Chỉ nhắc trước 7 ngày', 'laca');
        }
        if ($days === '1') {
            return __('Chỉ nhắc trước 1 ngày', 'laca');
        }
        return __('Nhắc trước 7 ngày và 1 ngày', 'laca');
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

    /**
     * Nhắc mừng thọ tự động (GP-11 D):
     * 1) Mùng 1 tháng Chạp âm lịch hằng năm: gửi 1 email tổng hợp danh sách người tròn mốc mừng thọ năm âm lịch tới.
     * 2) Trước 7 ngày sinh nhật âm lịch của người tròn mốc mừng thọ (khi có đủ ngày tháng sinh).
     * Chống gửi trùng bằng danh sách khoá trong option `giapha_longevity_sent_keys`.
     * Gửi cho người đăng ký đã xác nhận bật `notify_longevity = 1` + toàn bộ quản trị chung (`giapha_manage`).
     *
     * @return array{sent: int, digest_count: int, birthday_count: int, skipped_duplicate: bool}
     */
    public static function sendLongevityReminders(?string $todayVnIso = null): array
    {
        $tz    = DeathAnniversaryService::vnTimeZone();
        $today = $todayVnIso !== null
            ? \DateTimeImmutable::createFromFormat('!Y-m-d', $todayVnIso, $tz)
            : new \DateTimeImmutable('today', $tz);
        if (!$today instanceof \DateTimeImmutable) {
            $today = new \DateTimeImmutable('today', $tz);
        }

        $todayIso   = $today->format('Y-m-d');
        $todayLunar = LunarCalendar::solarToLunar(
            (int) $today->format('Y'),
            (int) $today->format('n'),
            (int) $today->format('j')
        );

        $sentKeys = get_option(self::LONGEVITY_SENT_OPTION, []);
        if (!is_array($sentKeys)) {
            $sentKeys = [];
        }
        $sentSet = array_flip(array_values(array_filter($sentKeys, 'is_string')));

        $sentEmails       = 0;
        $digestCount      = 0;
        $birthdayCount    = 0;
        $skippedDuplicate = false;
        $newKeys          = [];

        $site = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);

        // 1. Mùng 1 tháng Chạp âm lịch (12/01 không nhuận) -> tổng hợp mừng thọ năm âm lịch tới
        if (
            $todayLunar !== null &&
            (int) $todayLunar['month'] === 12 &&
            (int) $todayLunar['day'] === 1 &&
            empty($todayLunar['leap'])
        ) {
            $nextLunarYear = (int) $todayLunar['year'] + 1;
            $digestKey     = 'digest_' . $nextLunarYear;
            if (isset($sentSet[$digestKey])) {
                $skippedDuplicate = true;
            } else {
                $celebrants = LongevityService::milestonesForLunarYear($nextLunarYear);
                if ($celebrants !== []) {
                    $digestCount   = count($celebrants);
                    $nextYearTitle = LunarCalendar::lunarYearName($nextLunarYear) . ' (' . $nextLunarYear . ')';
                    $subject       = sprintf(
                        /* translators: 1: tên trang, 2: năm âm lịch tới, 3: số người mừng thọ */
                        __('[%1$s] Danh sách mừng thọ năm %2$s (%3$d cụ)', 'laca'),
                        $site,
                        $nextYearTitle,
                        $digestCount
                    );
                    $lines = [
                        sprintf(
                            /* translators: 1: năm âm lịch tới, 2: tên trang */
                            __('Kính báo danh sách các cụ, ông bà tròn mốc mừng thọ trong năm %1$s của %2$s:', 'laca'),
                            $nextYearTitle,
                            $site
                        ),
                        '',
                    ];
                    foreach ($celebrants as $c) {
                        $lines[] = self::formatLongevityDigestLine($c);
                    }
                    $lines[] = '';
                    $lines[] = __('Xem đầy đủ trang Mừng thọ: ', 'laca') . home_url('/gia-pha/mung-tho');

                    $sentEmails += self::dispatchLongevityMail($subject, implode("\n", $lines));
                    $newKeys[]   = $digestKey;
                    $sentSet[$digestKey] = true;
                }
            }
        }

        // 2. Nhắc trước 7 ngày sinh nhật âm lịch của người tròn mốc mừng thọ
        $upcoming = LongevityService::upcomingMilestoneBirthdays($todayIso, 7);
        $toNotify = [];
        foreach ($upcoming as $c) {
            $bKey = 'bday_' . (int) $c['target_lunar_year'] . '_' . (string) $c['person_id'];
            if (isset($sentSet[$bKey])) {
                $skippedDuplicate = true;
                continue;
            }
            $toNotify[]      = ['item' => $c, 'key' => $bKey];
            $sentSet[$bKey]  = true;
        }

        if ($toNotify !== []) {
            $birthdayCount = count($toNotify);
            $subject       = sprintf(
                /* translators: 1: tên trang, 2: số cụ sắp mừng thọ */
                __('[%1$s] Nhắc mừng thọ sắp tới trong 7 ngày (%2$d cụ)', 'laca'),
                $site,
                $birthdayCount
            );
            $lines = [
                sprintf(
                    /* translators: %s: tên trang */
                    __('Kính báo ngày sinh âm lịch mừng thọ sắp tới trong 7 ngày của %s:', 'laca'),
                    $site
                ),
                '',
            ];
            foreach ($toNotify as $entry) {
                $c       = $entry['item'];
                $lines[] = sprintf(
                    /* translators: 1: họ tên, 2: tuổi âm, 3: ngày dương, 4: ngày âm, 5: tháng âm */
                    __('- %1$s — Mừng thọ %2$d tuổi (tuổi âm) — Ngày %3$s (Âm lịch %4$02d/%5$02d)', 'laca'),
                    (string) $c['full_name'],
                    (int) $c['lunar_age'],
                    (string) ($c['celebration_solar_date'] ?? ''),
                    (int) ($c['birth_lunar_day'] ?? 1),
                    (int) ($c['birth_lunar_month'] ?? 1)
                );
                $newKeys[] = $entry['key'];
            }
            $lines[] = '';
            $lines[] = __('Xem trang Mừng thọ: ', 'laca') . home_url('/gia-pha/mung-tho');

            $sentEmails += self::dispatchLongevityMail($subject, implode("\n", $lines));
        }

        if ($newKeys !== []) {
            $merged = array_values(array_unique(array_merge($sentKeys, $newKeys)));
            if (count($merged) > 200) {
                $merged = array_slice($merged, -200);
            }
            update_option(self::LONGEVITY_SENT_OPTION, $merged, false);
        }

        return [
            'sent'              => $sentEmails,
            'digest_count'      => $digestCount,
            'birthday_count'    => $birthdayCount,
            'skipped_duplicate' => $skippedDuplicate,
        ];
    }

    /**
     * Định dạng 1 dòng trong email tổng hợp mừng thọ (GP-14 C8):
     * Nếu năm âm lịch sinh khác năm dương lịch sinh (vd sinh đầu năm trước Tết) thì ghi rõ cả hai
     * ("Sinh năm 1957 (âm lịch Bính Thân 1956)") để tránh ghép năm dương với can chi năm âm khác năm.
     *
     * @param array<string, mixed> $c
     */
    public static function formatLongevityDigestLine(array $c): string
    {
        $estNote        = !empty($c['estimated']) ? ' ' . __('(ước tính)', 'laca') : '';
        $birthYear      = (int) ($c['birth_year'] ?? 0);
        $birthLunarYear = isset($c['birth_lunar_year']) && is_numeric($c['birth_lunar_year'])
            ? (int) $c['birth_lunar_year']
            : $birthYear;
        $canChi         = (string) ($c['can_chi'] ?? '');

        if ($birthLunarYear !== $birthYear && $birthLunarYear > 0) {
            return sprintf(
                /* translators: 1: họ tên, 2: tuổi âm, 3: ghi chú ước tính, 4: năm sinh dương, 5: can chi năm âm, 6: năm sinh âm */
                __('- %1$s — Mừng thọ %2$d tuổi (tuổi âm)%3$s — Sinh năm %4$d (âm lịch %5$s %6$d)', 'laca'),
                (string) ($c['full_name'] ?? ''),
                (int) ($c['lunar_age'] ?? 0),
                $estNote,
                $birthYear,
                $canChi,
                $birthLunarYear
            );
        }

        return sprintf(
            /* translators: 1: họ tên, 2: tuổi âm, 3: ghi chú ước tính, 4: năm sinh, 5: can chi */
            __('- %1$s — Mừng thọ %2$d tuổi (tuổi âm)%3$s — Sinh năm %4$d (%5$s)', 'laca'),
            (string) ($c['full_name'] ?? ''),
            (int) ($c['lunar_age'] ?? 0),
            $estNote,
            $birthYear,
            $canChi
        );
    }

    /**
     * Gửi email mừng thọ tới người đăng ký (có link huỷ) + quản trị chung (chống gửi trùng email).
     */
    private static function dispatchLongevityMail(string $subject, string $baseBody): int
    {
        $publicEnabled = PublicAccess::isEnabled();
        $emailedLower  = [];
        $sent          = 0;

        global $wpdb;
        $table = Schema::subscribersTable();
        $subs  = $wpdb->get_results(
            "SELECT id, email FROM {$table} WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL AND notify_longevity = 1 ORDER BY created_at ASC LIMIT 500",
            ARRAY_A
        );

        if (is_array($subs)) {
            foreach ($subs as $sub) {
                $email = trim((string) ($sub['email'] ?? ''));
                $lower = strtolower($email);
                if ($email === '' || isset($emailedLower[$lower])) {
                    continue;
                }
                if (!$publicEnabled) {
                    $wpUser = get_user_by('email', $email);
                    if (!$wpUser || !Capabilities::can(Capabilities::CAP_VIEW, (int) $wpUser->ID)) {
                        continue;
                    }
                }
                $unsubUrl = add_query_arg(
                    [
                        'id'  => (string) $sub['id'],
                        'sig' => self::unsubscribeSignature((string) $sub['id'], $email),
                    ],
                    rest_url('giapha/v1/reminders/unsubscribe')
                );
                $body = $baseBody . "\n" . __('Huỷ nhận email nhắc tự động: ', 'laca') . $unsubUrl;
                @wp_mail($email, $subject, $body);
                $emailedLower[$lower] = true;
                $sent++;
            }
        }

        // Gửi kèm cho quản trị chung (giapha_manage)
        $admins = get_users(['capability' => Capabilities::CAP_MANAGE, 'number' => 50]);
        foreach ($admins as $admin) {
            if (!Capabilities::can(Capabilities::CAP_MANAGE, (int) $admin->ID)) {
                continue;
            }
            $email = trim((string) $admin->user_email);
            $lower = strtolower($email);
            if ($email === '' || isset($emailedLower[$lower])) {
                continue;
            }
            @wp_mail($email, $subject, $baseBody);
            $emailedLower[$lower] = true;
            $sent++;
        }

        return $sent;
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
