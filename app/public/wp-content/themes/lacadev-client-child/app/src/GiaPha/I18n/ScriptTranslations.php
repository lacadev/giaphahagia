<?php
/**
 * Nạp file dịch JSON thống nhất cho handle giapha-app và đồng bộ locale theo user meta.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\I18n;

use App\GiaPha\Frontend\AppAssets;

if (!defined('ABSPATH')) {
    exit;
}

final class ScriptTranslations
{
    private static ?string $forcedLocale = null;

    /**
     * Filter load_script_translation_file: trỏ trực tiếp sang theme/languages/laca-{locale}-giapha.json
     * cho handle giapha-app thay vì phụ thuộc tên hash từng file nguồn.
     *
     * @param string|false $file
     * @return string|false
     */
    public static function filterTranslationFile($file, string $handle, string $domain)
    {
        if ($handle !== AppAssets::HANDLE || $domain !== 'laca') {
            return $file;
        }

        $locale = determine_locale();
        if ($locale === 'vi' || $locale === 'vi_VN') {
            return false;
        }

        $jsonFile = CHILD_THEME_DIR . 'languages' . DIRECTORY_SEPARATOR . "laca-{$locale}-giapha.json";
        if (is_readable($jsonFile)) {
            return $jsonFile;
        }

        return $file;
    }

    /**
     * Áp locale theo tuỳ chọn cá nhân của user đang đăng nhập cho route /gia-pha/*:
     * 'en_US' → tiếng Anh, mặc định còn lại → tiếng Việt ('vi').
     * Dùng pre_determine_locale + locale filter nên vẫn hoạt động dù site chưa cài gói core vi.mo.
     */
    public static function applyUserLocale(): void
    {
        if (!is_user_logged_in()) {
            return;
        }

        $preferred          = (string) get_user_meta(get_current_user_id(), 'locale', true);
        self::$forcedLocale = $preferred === 'en_US' ? 'en_US' : 'vi';

        add_filter('pre_determine_locale', [self::class, 'filterPreDetermineLocale'], 20);
        add_filter('locale', [self::class, 'filterLocale'], 20);

        unload_textdomain('laca');
        if (self::$forcedLocale !== 'vi' && function_exists('laca_child_load_textdomain')) {
            laca_child_load_textdomain(self::$forcedLocale);
        }
    }

    /**
     * @param string|null $locale
     * @return string|null
     */
    public static function filterPreDetermineLocale($locale)
    {
        return self::$forcedLocale ?? $locale;
    }

    public static function filterLocale(string $locale): string
    {
        return self::$forcedLocale ?? $locale;
    }
}
