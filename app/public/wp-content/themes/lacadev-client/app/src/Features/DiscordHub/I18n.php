<?php

namespace App\Features\DiscordHub;

/**
 * Ngôn ngữ của tin nhắn Discord (Laca Admin → Discord Hub → Ngôn ngữ thông báo).
 *
 * Dùng gettext (`__()` + textdomain `laca`) kết hợp `switch_to_locale()` để tạo
 * chuỗi theo ngôn ngữ thông báo Discord độc lập với locale hiện tại của site
 * (`vi`, `en`, hoặc `both`). Hook `change_locale` trong `theme/functions.php`
 * tự nạp/gỡ file `.mo` của theme khi chuyển locale.
 */
final class I18n
{
    public const LANGUAGES = [
        'both' => 'Song ngữ (Tiếng Việt + English)',
        'vi'   => 'Tiếng Việt',
        'en'   => 'English',
    ];

    /**
     * Nhãn ngôn ngữ đi qua gettext cho giao diện quản trị.
     *
     * @return array<string, string>
     */
    public static function languageLabels(): array
    {
        return [
            'both' => __('Song ngữ (Tiếng Việt + English)', 'laca'),
            'vi'   => __('Tiếng Việt', 'laca'),
            'en'   => __('English', 'laca'),
        ];
    }

    /**
     * Chuỗi ngắn (tiêu đề, tên field): song ngữ ghép trên 1 dòng "VI / EN".
     *
     * @param callable(): string $text Closure trả về chuỗi đã đi qua `__('...', 'laca')`.
     */
    public static function t(callable $text): string
    {
        return match (Settings::language()) {
            'vi' => self::inLocale('vi', $text),
            'en' => self::inLocale('en_US', $text),
            default => (static function () use ($text): string {
                $vi = self::inLocale('vi', $text);
                $en = self::inLocale('en_US', $text);
                return $vi === $en ? $vi : $vi . ' / ' . $en;
            })(),
        };
    }

    /**
     * Đoạn văn (mô tả, cảnh báo): song ngữ xuống dòng, bản tiếng Anh in nghiêng.
     *
     * @param callable(): string $text Closure trả về chuỗi đã đi qua `__('...', 'laca')`.
     */
    public static function block(callable $text): string
    {
        return match (Settings::language()) {
            'vi' => self::inLocale('vi', $text),
            'en' => self::inLocale('en_US', $text),
            default => (static function () use ($text): string {
                $vi = self::inLocale('vi', $text);
                $en = self::inLocale('en_US', $text);
                return $vi === $en ? $vi : $vi . "\n*" . $en . '*';
            })(),
        };
    }

    /**
     * Chạy closure dưới locale chỉ định rồi khôi phục textdomain của locale trước đó.
     * Hoạt động ổn định kể cả khi site chưa cài gói ngôn ngữ core `vi` hay `en_US`.
     *
     * @param callable(): string $text
     */
    private static function inLocale(string $locale, callable $text): string
    {
        $prevLocale = function_exists('determine_locale') ? determine_locale() : (function_exists('get_locale') ? get_locale() : '');

        if ($locale === 'vi') {
            if (function_exists('unload_textdomain')) {
                unload_textdomain('laca');
            }
        } elseif (function_exists('laca_load_textdomain')) {
            laca_load_textdomain($locale);
        }

        try {
            return (string) $text();
        } finally {
            if (function_exists('laca_load_textdomain')) {
                laca_load_textdomain($prevLocale);
            }
        }
    }
}
