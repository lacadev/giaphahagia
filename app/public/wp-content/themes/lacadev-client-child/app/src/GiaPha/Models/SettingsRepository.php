<?php
/**
 * Lưu trữ cấu hình dòng họ (introduction, kinship_terms) trong option giapha_family_settings.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use stdClass;

if (!defined('ABSPATH')) {
    exit;
}

final class SettingsRepository
{
    public const OPTION_KEY = 'giapha_family_settings';

    /**
     * @return array{introduction: string, kinship_terms: array<string, string>}
     */
    public static function get(): array
    {
        $raw = get_option(self::OPTION_KEY, []);
        if (!is_array($raw)) {
            $raw = [];
        }

        $introduction = isset($raw['introduction']) && is_string($raw['introduction'])
            ? $raw['introduction']
            : '';

        $kinshipTerms = [];
        if (isset($raw['kinship_terms']) && is_array($raw['kinship_terms'])) {
            foreach ($raw['kinship_terms'] as $k => $v) {
                if (is_string($k) && is_string($v)) {
                    $kinshipTerms[$k] = $v;
                }
            }
        }

        return [
            'introduction'  => $introduction,
            'kinship_terms' => $kinshipTerms,
        ];
    }

    /**
     * Trả về cấu trúc chuẩn JSON cho REST API (kinship_terms luôn là object JSON {}).
     *
     * @return array{introduction: string, kinship_terms: array<string, string>|stdClass}
     */
    public static function getForApi(): array
    {
        $settings = self::get();
        return [
            'introduction'  => $settings['introduction'],
            'kinship_terms' => empty($settings['kinship_terms'])
                ? new stdClass()
                : $settings['kinship_terms'],
        ];
    }

    public static function saveIntroduction(string $introduction): void
    {
        $settings                 = self::get();
        $settings['introduction'] = $introduction;
        update_option(self::OPTION_KEY, $settings, false);
    }

    /**
     * @param array<string, string> $kinshipTerms
     */
    public static function saveKinshipTerms(array $kinshipTerms): void
    {
        $settings                  = self::get();
        $settings['kinship_terms'] = $kinshipTerms;
        update_option(self::OPTION_KEY, $settings, false);
    }
}
