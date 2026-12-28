<?php
/**
 * Kiểm tra và làm sạch dữ liệu đầu vào theo giới hạn của upstream (utils/limits.ts).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use DateTimeImmutable;
use DateTimeZone;
use Throwable;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class Validator
{
    public const MAX_NAME    = 200;
    public const MAX_NOTE    = 2000;
    public const MAX_PRIVATE = 500;
    public const MAX_INTRO   = 20000;

    public const GENDERS = ['male', 'female', 'other'];

    public const RELATIONSHIP_TYPES = [
        'marriage',
        'biological_child',
        'adopted_child',
    ];

    public const MARRIAGE_STATUSES = [
        'active',
        'widowed',
        'divorced',
    ];

    public const CHILD_KINDS = [
        'ruot',
        'nuoi',
        'roi',
    ];

    /** Mã máy lưu ở cột note của quan hệ cha/mẹ→con cho con ngoài giá thú (không dịch). */
    public const OUT_OF_WEDLOCK_NOTE = 'ngoai_gia_thu';

    /**
     * Kiểm tra ghi chú hôn nhân có nhắc chữ ly hôn / ly dị (không phân biệt hoa thường, có dấu) hay không.
     * Dùng để lọc ghi chú lộ tình trạng ly hôn khỏi phản hồi dành cho khách chưa đăng nhập.
     */
    public static function noteMentionsDivorce(string $note): bool
    {
        if (trim($note) === '') {
            return false;
        }

        return preg_match('/(?:ly\s*hôn|ly\s*dị|li\s*hôn|li\s*dị)/iu', $note) === 1;
    }

    public const RECURRENCES = [
        'none',
        'yearly_solar',
        'yearly_lunar',
    ];

    /**
     * @param mixed $value
     */
    public static function isUuid($value): bool
    {
        return is_string($value) && wp_is_uuid($value);
    }

    /**
     * Làm sạch chuỗi thuần giữ nguyên ký tự hợp lệ (<, >, %, HTML text...) để không làm
     * hỏng dữ liệu người dùng và đảm bảo export/restore giống hệt nguyên bản.
     * Khi in ra HTML bằng PHP bắt buộc escape qua esc_html().
     */
    public static function sanitizePlainText(string $raw, bool $singleLine): string
    {
        $text = wp_check_invalid_utf8($raw, true);
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text);

        if ($singleLine) {
            $text = (string) preg_replace('/\s+/u', ' ', $text);
        }

        return trim($text);
    }

    /**
     * @param mixed $value
     * @return string|null|WP_Error
     */
    public static function sanitizeSingleLine($value, string $field, int $max, bool $required = false)
    {
        if ($value === null || $value === '') {
            if ($required) {
                return self::invalid($field, __('Trường bắt buộc không được để trống.', 'laca'));
            }
            return null;
        }

        if (!is_scalar($value)) {
            return self::invalid($field, __('Giá trị chuỗi không hợp lệ.', 'laca'));
        }

        $clean = self::sanitizePlainText((string) $value, true);
        if ($clean === '') {
            if ($required) {
                return self::invalid($field, __('Trường bắt buộc không được để trống.', 'laca'));
            }
            return null;
        }

        if (mb_strlen($clean, 'UTF-8') > $max) {
            return self::tooLong($field, $max);
        }

        return $clean;
    }

    /**
     * @param mixed $value
     * @return string|null|WP_Error
     */
    public static function sanitizeMultiLine($value, string $field, int $max, bool $required = false)
    {
        if ($value === null || $value === '') {
            if ($required) {
                return self::invalid($field, __('Trường bắt buộc không được để trống.', 'laca'));
            }
            return null;
        }

        if (!is_scalar($value)) {
            return self::invalid($field, __('Giá trị văn bản không hợp lệ.', 'laca'));
        }

        $clean = self::sanitizePlainText((string) $value, false);
        if ($clean === '') {
            if ($required) {
                return self::invalid($field, __('Trường bắt buộc không được để trống.', 'laca'));
            }
            return null;
        }

        if (mb_strlen($clean, 'UTF-8') > $max) {
            return self::tooLong($field, $max);
        }

        return $clean;
    }

    /**
     * @param mixed    $value
     * @param string[] $allowed
     * @return string|WP_Error
     */
    public static function validateEnum($value, array $allowed, string $field)
    {
        if (!is_string($value) || !in_array($value, $allowed, true)) {
            return self::invalid($field, __('Giá trị không nằm trong danh sách cho phép.', 'laca'));
        }
        return $value;
    }

    /**
     * @param mixed $value
     * @return int|null|WP_Error
     */
    public static function validateOptionalInt($value, string $field, int $min, int $max)
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (is_bool($value)) {
            return self::invalid($field, __('Giá trị phải là số nguyên.', 'laca'));
        }

        if (is_int($value)) {
            $int = $value;
        } elseif (is_string($value) && preg_match('/^-?\d+$/', trim($value))) {
            $int = (int) trim($value);
        } elseif (is_float($value) && floor($value) === $value) {
            $int = (int) $value;
        } else {
            return self::invalid($field, __('Giá trị phải là số nguyên.', 'laca'));
        }

        if ($int < $min || $int > $max) {
            return self::invalid($field, __('Giá trị số nằm ngoài phạm vi hợp lệ.', 'laca'));
        }

        return $int;
    }

    /**
     * @param mixed $value
     */
    public static function validateBool($value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value)) {
            return $value !== 0;
        }
        if (is_string($value)) {
            return in_array(strtolower(trim($value)), ['1', 'true', 'yes', 'on'], true);
        }
        return false;
    }

    /**
     * Validate và chuẩn hoá payload tạo/sửa thành viên.
     *
     * @param array<string, mixed> $input
     * @return array{person: array<string, mixed>, private?: array<string, mixed>, expected_updated_at?: string}|WP_Error
     */
    public static function validatePersonPayload(array $input, bool $isUpdate = false, bool $includePrivate = false)
    {
        $person = [];

        if (!$isUpdate || array_key_exists('full_name', $input)) {
            $name = self::sanitizeSingleLine($input['full_name'] ?? null, 'full_name', self::MAX_NAME, true);
            if ($name instanceof WP_Error) {
                return $name;
            }
            $person['full_name'] = $name;
        }

        if (!$isUpdate || array_key_exists('gender', $input)) {
            $gender = self::validateEnum($input['gender'] ?? null, self::GENDERS, 'gender');
            if ($gender instanceof WP_Error) {
                return $gender;
            }
            $person['gender'] = $gender;
        }

        $intSpecs = [
            'birth_year'        => [1, 9999],
            'birth_month'       => [1, 12],
            'birth_day'         => [1, 31],
            'death_year'        => [1, 9999],
            'death_month'       => [1, 12],
            'death_day'         => [1, 31],
            'death_lunar_year'  => [1, 9999],
            'death_lunar_month' => [1, 12],
            'death_lunar_day'   => [1, 30],
            'birth_order'       => [1, 2147483647],
            'generation'        => [-1000, 1000],
        ];

        foreach ($intSpecs as $field => [$min, $max]) {
            if (!$isUpdate || array_key_exists($field, $input)) {
                $val = self::validateOptionalInt($input[$field] ?? null, $field, $min, $max);
                if ($val instanceof WP_Error) {
                    return $val;
                }
                if ($isUpdate || array_key_exists($field, $input)) {
                    $person[$field] = $val;
                }
            }
        }

        $dateError = self::validateSolarDates($person);
        if ($dateError instanceof WP_Error) {
            return $dateError;
        }

        foreach (['is_deceased', 'is_in_law'] as $boolField) {
            if (!$isUpdate) {
                $person[$boolField] = self::validateBool($input[$boolField] ?? false) ? 1 : 0;
            } elseif (array_key_exists($boolField, $input)) {
                $person[$boolField] = self::validateBool($input[$boolField]) ? 1 : 0;
            }
        }

        // GP-11 B: Đánh dấu đã xác nhận tình trạng còn sống/đã mất
        if (array_key_exists('status_confirmed', $input)) {
            $person['status_confirmed'] = self::validateBool($input['status_confirmed']) ? 1 : 0;
        } elseif (array_key_exists('is_deceased', $input) || !$isUpdate) {
            $person['status_confirmed'] = 1;
        }

        foreach (['other_names', 'note', 'burial_place'] as $textField) {
            if (array_key_exists($textField, $input)) {
                $val = self::sanitizeMultiLine($input[$textField], $textField, self::MAX_NOTE, false);
                if ($val instanceof WP_Error) {
                    return $val;
                }
                $person[$textField] = $val;
            }
        }

        // Giờ sinh / giờ mất (GP-08)
        foreach (['birth_time', 'death_time'] as $timeField) {
            if (array_key_exists($timeField, $input)) {
                $val = self::validateOptionalTime($input[$timeField], $timeField);
                if ($val instanceof WP_Error) {
                    return $val;
                }
                $person[$timeField] = $val;
            }
        }

        // Mộ phần (GP-08)
        $graveTextSpecs = [
            'grave_area'   => 200,
            'grave_row'    => 50,
            'grave_number' => 50,
        ];
        foreach ($graveTextSpecs as $gField => $gMax) {
            if (array_key_exists($gField, $input)) {
                $val = self::sanitizeSingleLine($input[$gField], $gField, $gMax, false);
                if ($val instanceof WP_Error) {
                    return $val;
                }
                $person[$gField] = $val;
            }
        }

        if (array_key_exists('grave_lat', $input)) {
            $lat = self::validateOptionalCoord($input['grave_lat'], 'grave_lat', -90.0, 90.0);
            if ($lat instanceof WP_Error) {
                return $lat;
            }
            $person['grave_lat'] = $lat;
        }
        if (array_key_exists('grave_lng', $input)) {
            $lng = self::validateOptionalCoord($input['grave_lng'], 'grave_lng', -180.0, 180.0);
            if ($lng instanceof WP_Error) {
                return $lng;
            }
            $person['grave_lng'] = $lng;
        }

        $result = ['person' => $person];

        if ($includePrivate) {
            $privateKeys = ['phone_number', 'occupation', 'current_residence'];
            $hasPrivate  = false;
            $privateData = [];
            foreach ($privateKeys as $pKey) {
                if (array_key_exists($pKey, $input)) {
                    $hasPrivate = true;
                    $val        = self::sanitizeSingleLine($input[$pKey], $pKey, self::MAX_PRIVATE, false);
                    if ($val instanceof WP_Error) {
                        return $val;
                    }
                    $privateData[$pKey] = $val;
                }
            }
            if (array_key_exists('residence_street', $input)) {
                $hasPrivate = true;
                $val        = self::sanitizeSingleLine($input['residence_street'], 'residence_street', 255, false);
                if ($val instanceof WP_Error) {
                    return $val;
                }
                $privateData['residence_street'] = $val;
            }
            foreach (['residence_old_ward_code', 'residence_new_ward_code'] as $codeKey) {
                if (array_key_exists($codeKey, $input)) {
                    $hasPrivate = true;
                    $rawCode    = $input[$codeKey];
                    if ($rawCode === null || $rawCode === '') {
                        $privateData[$codeKey] = null;
                    } else {
                        $strCode = trim((string) $rawCode);
                        if (!preg_match('/^[0-9]{1,10}$/', $strCode)) {
                            return self::invalid($codeKey, __('Mã đơn vị hành chính không hợp lệ.', 'laca'));
                        }
                        $privateData[$codeKey] = (string) ((int) $strCode);
                    }
                }
            }
            if ($hasPrivate) {
                $result['private'] = $privateData;
            }
        }

        if ($isUpdate && isset($input['expected_updated_at']) && is_string($input['expected_updated_at'])) {
            $expected = trim($input['expected_updated_at']);
            if ($expected !== '') {
                $result['expected_updated_at'] = $expected;
            }
        }

        return $result;
    }

    /**
     * Kiểm tra tính hợp lệ của ngày sinh & ngày mất dương lịch khi đã có đủ năm/tháng/ngày
     * (dùng cả khi tạo mới lẫn sau khi gộp PATCH một phần với bản ghi hiện có).
     *
     * @param array<string, mixed> $person
     */
    public static function validateSolarDates(array $person): ?WP_Error
    {
        if (
            !empty($person['birth_year']) &&
            !empty($person['birth_month']) &&
            !empty($person['birth_day']) &&
            !checkdate((int) $person['birth_month'], (int) $person['birth_day'], (int) $person['birth_year'])
        ) {
            return self::invalid('birth_day', __('Ngày sinh dương lịch không hợp lệ.', 'laca'));
        }

        if (
            !empty($person['death_year']) &&
            !empty($person['death_month']) &&
            !empty($person['death_day']) &&
            !checkdate((int) $person['death_month'], (int) $person['death_day'], (int) $person['death_year'])
        ) {
            return self::invalid('death_day', __('Ngày mất dương lịch không hợp lệ.', 'laca'));
        }

        return null;
    }

    /**
     * Validate tình trạng hôn nhân (chỉ áp dụng cho type = marriage).
     *
     * @param mixed $value
     * @return string|WP_Error
     */
    public static function validateMarriageStatus($value, string $field = 'status')
    {
        if ($value === null || $value === '') {
            return 'active';
        }
        return self::validateEnum($value, self::MARRIAGE_STATUSES, $field);
    }

    /**
     * Validate năm kết thúc hôn nhân (1000..năm hiện tại).
     *
     * @param mixed $value
     * @return int|null|WP_Error
     */
    public static function validateEndedYear($value, string $field = 'ended_year')
    {
        $maxYear = max(2100, (int) gmdate('Y'));
        // Giới hạn đúng theo năm hiện tại (theo giờ VN / UTC).
        $currentYear = (int) gmdate('Y');
        $limitYear   = min($maxYear, $currentYear);
        return self::validateOptionalInt($value, $field, 1000, $limitYear);
    }

    /**
     * Validate payload tạo quan hệ.
     *
     * @param array<string, mixed> $input
     * @return array{type: string, person_a: string, person_b: string, note: ?string, status: string, ended_year: ?int}|WP_Error
     */
    public static function validateRelationshipPayload(array $input)
    {
        $type = self::validateEnum($input['type'] ?? null, self::RELATIONSHIP_TYPES, 'type');
        if ($type instanceof WP_Error) {
            return $type;
        }

        $personA = $input['person_a'] ?? null;
        if (!self::isUuid($personA)) {
            return self::invalid('person_a', __('Mã thành viên thứ nhất không hợp lệ.', 'laca'));
        }

        $personB = $input['person_b'] ?? null;
        if (!self::isUuid($personB)) {
            return self::invalid('person_b', __('Mã thành viên thứ hai không hợp lệ.', 'laca'));
        }

        if ($personA === $personB) {
            return self::invalid('person_b', __('Không thể tạo quan hệ với chính mình.', 'laca'));
        }

        $note = self::sanitizeMultiLine($input['note'] ?? null, 'note', self::MAX_NOTE, false);
        if ($note instanceof WP_Error) {
            return $note;
        }

        if ($note === self::OUT_OF_WEDLOCK_NOTE && $type === 'marriage') {
            return self::unprocessable('note', __('Ghi chú ngoài giá thú chỉ được dùng cho quan hệ cha mẹ – con.', 'laca'));
        }

        $status    = 'active';
        $endedYear = null;
        if ($type === 'marriage') {
            $vStatus = self::validateMarriageStatus($input['status'] ?? null, 'status');
            if ($vStatus instanceof WP_Error) {
                return $vStatus;
            }
            $status = $vStatus;

            $vEnded = self::validateEndedYear($input['ended_year'] ?? null, 'ended_year');
            if ($vEnded instanceof WP_Error) {
                return $vEnded;
            }
            $endedYear = $status === 'active' ? null : $vEnded;
        }

        return [
            'type'       => $type,
            'person_a'   => (string) $personA,
            'person_b'   => (string) $personB,
            'note'       => $note,
            'status'     => $status,
            'ended_year' => $endedYear,
        ];
    }

    /**
     * Validate và làm sạch payload cho sự kiện tuỳ chỉnh (POST / PATCH).
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>|WP_Error
     */
    public static function validateEventPayload(array $input, bool $isPatch = false)
    {
        $out = [];

        if (!$isPatch || array_key_exists('name', $input)) {
            $name = self::sanitizeSingleLine($input['name'] ?? null, 'name', self::MAX_NAME, true);
            if ($name instanceof WP_Error) {
                return $name;
            }
            $out['name'] = $name;
        }

        if (!$isPatch || array_key_exists('event_date', $input)) {
            $rawDate = $input['event_date'] ?? null;
            if (!is_string($rawDate) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', trim($rawDate), $m)) {
                return self::invalid('event_date', __('Ngày sự kiện không hợp lệ (định dạng YYYY-MM-DD).', 'laca'));
            }
            $y = (int) $m[1];
            $mo = (int) $m[2];
            $d = (int) $m[3];
            if ($y < 1000 || $y > 9999 || !checkdate($mo, $d, $y)) {
                return self::invalid('event_date', __('Ngày sự kiện không tồn tại.', 'laca'));
            }
            $out['event_date'] = sprintf('%04d-%02d-%02d', $y, $mo, $d);
        }

        if (array_key_exists('location', $input)) {
            $loc = self::sanitizeMultiLine($input['location'], 'location', self::MAX_NOTE, false);
            if ($loc instanceof WP_Error) {
                return $loc;
            }
            $out['location'] = $loc;
        } elseif (!$isPatch) {
            $out['location'] = null;
        }

        if (array_key_exists('content', $input)) {
            $content = self::sanitizeMultiLine($input['content'], 'content', self::MAX_NOTE, false);
            if ($content instanceof WP_Error) {
                return $content;
            }
            $out['content'] = $content;
        } elseif (!$isPatch) {
            $out['content'] = null;
        }

        if (array_key_exists('recurrence', $input)) {
            $rec = $input['recurrence'];
            if ($rec === null || $rec === '') {
                $out['recurrence'] = 'none';
            } elseif (!is_string($rec) || !in_array($rec, self::RECURRENCES, true)) {
                return self::invalid('recurrence', __('Kiểu lặp sự kiện không hợp lệ.', 'laca'));
            } else {
                $out['recurrence'] = $rec;
            }
        } elseif (!$isPatch) {
            $out['recurrence'] = 'none';
        }

        return $out;
    }

    /**
     * Validate giờ tuỳ chọn dạng HH:MM hoặc HH:MM:SS, trả về HH:MM:SS (cho MySQL TIME) hoặc null.
     *
     * @param mixed $value
     * @return string|null|WP_Error
     */
    public static function validateOptionalTime($value, string $field)
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value)) {
            return self::invalid($field, __('Giờ không đúng định dạng HH:MM.', 'laca'));
        }
        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }
        if (!preg_match('/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/', $trimmed, $m)) {
            return self::invalid($field, __('Giờ không hợp lệ (định dạng HH:MM từ 00:00 đến 23:59).', 'laca'));
        }
        $hh = sprintf('%02d', (int) $m[1]);
        $mm = $m[2];
        $ss = $m[3] ?? '00';
        return "{$hh}:{$mm}:{$ss}";
    }

    /**
     * Chuẩn hoá TIME từ MySQL (HH:MM:SS) thành HH:MM cho API/UI.
     */
    public static function formatTimeShort(?string $time): ?string
    {
        if ($time === null || trim($time) === '') {
            return null;
        }
        if (preg_match('/^(\d{2}):(\d{2})/', trim($time), $m)) {
            return $m[1] . ':' . $m[2];
        }
        return null;
    }

    /**
     * Validate toạ độ vĩ độ / kinh độ (DECIMAL(10,7)).
     *
     * @param mixed $value
     * @return string|null|WP_Error
     */
    public static function validateOptionalCoord($value, string $field, float $min, float $max)
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (is_bool($value) || (!is_numeric($value))) {
            return self::invalid($field, __('Toạ độ không hợp lệ.', 'laca'));
        }
        $num = (float) $value;
        if (!is_finite($num) || $num < $min || $num > $max) {
            return self::invalid($field, __('Toạ độ nằm ngoài phạm vi cho phép.', 'laca'));
        }
        return number_format($num, 7, '.', '');
    }

    /**
     * Chuẩn hoá chuỗi tìm kiếm không dấu (kể cả đ/Đ → d), viết thường, gọn khoảng trắng.
     */
    public static function normalizeSearchText(?string $fullName, ?string $otherNames = null): string
    {
        $combined = trim(implode(' ', array_filter([$fullName ?? '', $otherNames ?? ''], static fn($v): bool => trim($v) !== '')));
        if ($combined === '') {
            return '';
        }
        $ascii = str_replace(['đ', 'Đ'], ['d', 'd'], $combined);
        if (function_exists('remove_accents')) {
            $ascii = remove_accents($ascii);
        } elseif (class_exists('Normalizer')) {
            $ascii = \Normalizer::normalize($ascii, \Normalizer::FORM_D);
            if (is_string($ascii)) {
                $ascii = (string) preg_replace('/\p{Mn}+/u', '', $ascii);
            }
        }
        $ascii = mb_strtolower((string) $ascii, 'UTF-8');
        $ascii = (string) preg_replace('/\s+/u', ' ', $ascii);
        return trim($ascii);
    }

    public static function formatUtcIso(?string $mysqlDatetime): ?string
    {
        if ($mysqlDatetime === null || $mysqlDatetime === '') {
            return null;
        }
        try {
            $dt = new DateTimeImmutable($mysqlDatetime, new DateTimeZone('UTC'));
            return $dt->format('Y-m-d\TH:i:s\Z');
        } catch (Throwable $e) {
            return $mysqlDatetime;
        }
    }

    public static function parseIsoToMysqlUtc(string $iso): ?string
    {
        $trimmed = trim($iso);
        if ($trimmed === '') {
            return null;
        }
        try {
            $dt = new DateTimeImmutable($trimmed);
            return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
        } catch (Throwable $e) {
            return null;
        }
    }

    public static function invalid(string $field, string $message): WP_Error
    {
        return new WP_Error('giapha_invalid', $message, [
            'status' => 400,
            'field'  => $field,
        ]);
    }

    public static function unprocessable(string $field, string $message): WP_Error
    {
        return new WP_Error('giapha_unprocessable', $message, [
            'status' => 422,
            'field'  => $field,
        ]);
    }

    public static function tooLong(string $field, int $max): WP_Error
    {
        return new WP_Error(
            'giapha_too_long',
            sprintf(
                /* translators: %d: số ký tự tối đa */
                __('Nội dung vượt quá giới hạn %d ký tự.', 'laca'),
                $max
            ),
            [
                'status' => 400,
                'field'  => $field,
                'max'    => $max,
            ]
        );
    }
}
