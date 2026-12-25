<?php
/**
 * Quản lý phiên bản dữ liệu (giapha_data_version) và transient cache cho /snapshot.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

if (!defined('ABSPATH')) {
    exit;
}

final class DataVersion
{
    public const OPTION_KEY   = 'giapha_data_version';
    public const CACHE_PREFIX = 'giapha_snap_';

    public static function get(): string
    {
        $version = get_option(self::OPTION_KEY, '');
        if (!is_string($version) || $version === '') {
            return self::bump();
        }
        return $version;
    }

    public static function bump(): string
    {
        $version = time() . '-' . wp_rand(100000, 999999);
        update_option(self::OPTION_KEY, $version, false);
        return $version;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function getSnapshotCache(string $version, string $scope): ?array
    {
        $cached = get_transient(self::cacheKey($version, $scope));
        return is_array($cached) ? $cached : null;
    }

    /**
     * @param array<string, mixed> $data
     */
    public static function setSnapshotCache(string $version, string $scope, array $data): void
    {
        set_transient(self::cacheKey($version, $scope), $data, HOUR_IN_SECONDS);
    }

    public static function buildEtag(string $version, string $scope, int $userId, string $sigDay): string
    {
        return '"' . md5($version . '|' . $scope . '|' . $userId . '|' . $sigDay) . '"';
    }

    private static function cacheKey(string $version, string $scope): string
    {
        return self::CACHE_PREFIX . md5($version . '|' . $scope);
    }
}
