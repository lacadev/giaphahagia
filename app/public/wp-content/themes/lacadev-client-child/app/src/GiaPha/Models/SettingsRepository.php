<?php
/**
 * Lưu trữ cấu hình dòng họ (introduction, kinship_terms và các tuỳ chọn GP-08)
 * trong option giapha_family_settings.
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
     * @return string[]
     */
    public static function defaultGalleryCategories(): array
    {
        return [
            __('Giỗ tổ & lễ trọng', 'laca'),
            __('Họp họ', 'laca'),
            __('Tảo mộ', 'laca'),
            __('Chân dung', 'laca'),
            __('Nhà thờ họ', 'laca'),
            __('Tư liệu xưa', 'laca'),
            __('Khác', 'laca'),
        ];
    }

    /**
     * @return array<string, mixed>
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

        $galleryCategories = self::defaultGalleryCategories();
        if (isset($raw['gallery_categories']) && is_array($raw['gallery_categories'])) {
            $cleanCats = array_values(array_unique(array_filter(array_map(
                static fn($c): string => is_string($c) ? trim($c) : '',
                $raw['gallery_categories']
            ))));
            if ($cleanCats !== []) {
                $galleryCategories = $cleanCats;
            }
        }

        $milestones = [70, 80, 90, 100];
        if (isset($raw['longevity_milestones']) && is_array($raw['longevity_milestones'])) {
            $parsed = array_values(array_unique(array_filter(array_map(
                static fn($v): int => is_numeric($v) ? (int) $v : 0,
                $raw['longevity_milestones']
            ), static fn(int $n): bool => $n >= 50 && $n <= 150)));
            sort($parsed);
            if ($parsed !== []) {
                $milestones = $parsed;
            }
        }

        return [
            'introduction'                      => $introduction,
            'kinship_terms'                     => $kinshipTerms,
            'gallery_categories'                => $galleryCategories,
            'privacy_hide_living_for_guests'     => !empty($raw['privacy_hide_living_for_guests']),
            'include_divorced_in_death_calendar' => !empty($raw['include_divorced_in_death_calendar']),
            'generation_start'                  => max(1, min(99, absint($raw['generation_start'] ?? 1) ?: 1)),
            'gallery_pending_ttl_days'          => max(1, min(365, (int) ($raw['gallery_pending_ttl_days'] ?? 14))),
            'submission_pending_ttl_days'       => max(1, min(365, (int) ($raw['submission_pending_ttl_days'] ?? 30))),
            'audit_retention_days'              => max(30, min(3650, (int) ($raw['audit_retention_days'] ?? 730))),
            'rate_limit_submissions_per_hour'   => max(1, min(100, (int) ($raw['rate_limit_submissions_per_hour'] ?? 5))),
            'rate_limit_photos_per_day'         => max(1, min(200, (int) ($raw['rate_limit_photos_per_day'] ?? 30))),
            'life_status_check_from_generation' => max(1, min(99, (int) ($raw['life_status_check_from_generation'] ?? 13))),
            'longevity_milestones'              => $milestones,
            'longevity_senior_age'              => max(50, min(120, (int) ($raw['longevity_senior_age'] ?? 70))),
        ];
    }

    /**
     * Trả về cấu trúc chuẩn JSON cho REST API (kinship_terms luôn là object JSON {}).
     *
     * @return array<string, mixed>
     */
    public static function getForApi(): array
    {
        $settings = self::get();
        return [
            'introduction'                      => $settings['introduction'],
            'kinship_terms'                     => empty($settings['kinship_terms'])
                ? new stdClass()
                : $settings['kinship_terms'],
            'gallery_categories'                => $settings['gallery_categories'],
            'privacy_hide_living_for_guests'     => (bool) $settings['privacy_hide_living_for_guests'],
            'include_divorced_in_death_calendar' => (bool) $settings['include_divorced_in_death_calendar'],
            'generation_start'                  => (int) $settings['generation_start'],
            'gallery_pending_ttl_days'          => (int) $settings['gallery_pending_ttl_days'],
            'submission_pending_ttl_days'       => (int) $settings['submission_pending_ttl_days'],
            'audit_retention_days'              => (int) $settings['audit_retention_days'],
            'rate_limit_submissions_per_hour'   => (int) $settings['rate_limit_submissions_per_hour'],
            'rate_limit_photos_per_day'         => (int) $settings['rate_limit_photos_per_day'],
            'life_status_check_from_generation' => (int) $settings['life_status_check_from_generation'],
            'longevity_milestones'              => array_values(array_map('intval', $settings['longevity_milestones'])),
            'longevity_senior_age'              => (int) $settings['longevity_senior_age'],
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

    /**
     * Cập nhật các tuỳ chọn bổ sung (privacy, gallery_categories, TTL, rate limit).
     *
     * @param array<string, mixed> $patch
     * @return array<string, mixed>
     */
    public static function saveOptions(array $patch): array
    {
        $settings = self::get();

        if (array_key_exists('privacy_hide_living_for_guests', $patch)) {
            $settings['privacy_hide_living_for_guests'] = rest_sanitize_boolean($patch['privacy_hide_living_for_guests']);
        }
        if (array_key_exists('include_divorced_in_death_calendar', $patch)) {
            $settings['include_divorced_in_death_calendar'] = rest_sanitize_boolean($patch['include_divorced_in_death_calendar']);
        }
        if (array_key_exists('generation_start', $patch)) {
            $settings['generation_start'] = max(1, min(99, absint($patch['generation_start']) ?: 1));
        }
        if (array_key_exists('gallery_categories', $patch) && is_array($patch['gallery_categories'])) {
            $clean = array_values(array_unique(array_filter(array_map(
                static fn($c): string => is_string($c) ? mb_substr(trim($c), 0, 50, 'UTF-8') : '',
                $patch['gallery_categories']
            ))));
            if ($clean !== []) {
                $settings['gallery_categories'] = array_slice($clean, 0, 30);
            }
        }
        foreach ([
            'gallery_pending_ttl_days'          => [1, 365],
            'submission_pending_ttl_days'       => [1, 365],
            'audit_retention_days'              => [30, 3650],
            'rate_limit_submissions_per_hour'   => [1, 100],
            'rate_limit_photos_per_day'         => [1, 200],
            'life_status_check_from_generation' => [1, 99],
            'longevity_senior_age'              => [50, 120],
        ] as $key => [$min, $max]) {
            if (array_key_exists($key, $patch) && is_numeric($patch[$key])) {
                $settings[$key] = max($min, min($max, (int) $patch[$key]));
            }
        }
        if (array_key_exists('longevity_milestones', $patch)) {
            $rawMilestones = $patch['longevity_milestones'];
            if (is_string($rawMilestones)) {
                $rawMilestones = array_map('trim', explode(',', $rawMilestones));
            }
            if (is_array($rawMilestones)) {
                $parsed = array_values(array_unique(array_filter(array_map(
                    static fn($v): int => is_numeric($v) ? (int) $v : 0,
                    $rawMilestones
                ), static fn(int $n): bool => $n >= 50 && $n <= 150)));
                sort($parsed);
                if ($parsed !== []) {
                    $settings['longevity_milestones'] = array_slice($parsed, 0, 12);
                }
            }
        }

        update_option(self::OPTION_KEY, $settings, false);
        return self::getForApi();
    }
}
