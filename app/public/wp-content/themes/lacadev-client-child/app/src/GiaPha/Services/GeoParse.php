<?php
/**
 * Phân tích chuỗi toạ độ hoặc liên kết Google Maps thành cặp vĩ độ / kinh độ (GP-21).
 *
 * Chỉ xử lý chuỗi cục bộ, không gọi mạng (link rút gọn maps.app.goo.gl trả về null).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

if (!defined('ABSPATH') && PHP_SAPI !== 'cli') {
    exit;
}

final class GeoParse
{
    /**
     * Phân tích chuỗi đầu vào thành ['lat' => float, 'lng' => float] hoặc null nếu không hợp lệ.
     *
     * Hỗ trợ:
     * - "lat, lng" hoặc "lat lng"
     * - URL có !3d<lat>!4d<lng> (ưu tiên vì là toạ độ ghim thực)
     * - URL có tham số q=, query=, ll=, destination=
     * - URL có @lat,lng
     *
     * @return array{lat: float, lng: float}|null
     */
    public static function parse(string $input): ?array
    {
        $raw = trim($input);
        if ($raw === '') {
            return null;
        }

        // Từ chối link rút gọn (không thể giải mà không gọi mạng).
        if (preg_match('#(?:^|//)(?:maps\.app\.goo\.gl|goo\.gl/maps)(?:/|$|\?)#i', $raw) === 1) {
            return null;
        }

        // 1. Cặp toạ độ trực tiếp: "16.0544, 108.2022" hoặc "16.0544 108.2022"
        if (preg_match('/^\s*([+-]?\d{1,3}(?:\.\d+)?)\s*(?:,\s*|\s+)([+-]?\d{1,3}(?:\.\d+)?)\s*$/', $raw, $m) === 1) {
            return self::buildResult((float) $m[1], (float) $m[2]);
        }

        // 2. Ghim thực trong URL Google Maps: !3d<lat>!4d<lng>
        if (preg_match_all('/!3d([+-]?\d{1,3}(?:\.\d+)?)!4d([+-]?\d{1,3}(?:\.\d+)?)/i', $raw, $matches, PREG_SET_ORDER)) {
            $last = end($matches);
            if (is_array($last)) {
                $res = self::buildResult((float) $last[1], (float) $last[2]);
                if ($res !== null) {
                    return $res;
                }
            }
        }

        // 3. Tham số truy vấn trong URL: q=, query=, ll=, destination=
        $queryString = parse_url($raw, PHP_URL_QUERY);
        if (is_string($queryString) && $queryString !== '') {
            $params = [];
            parse_str($queryString, $params);
            foreach (['destination', 'query', 'q', 'll'] as $paramKey) {
                if (!isset($params[$paramKey]) || !is_string($params[$paramKey])) {
                    continue;
                }
                $val = trim($params[$paramKey]);
                $val = (string) preg_replace('/^loc:/i', '', $val);
                if (preg_match('/^\s*([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)(?:\s|$)/', $val, $m) === 1) {
                    $res = self::buildResult((float) $m[1], (float) $m[2]);
                    if ($res !== null) {
                        return $res;
                    }
                }
            }
        }

        // 4. Tâm bản đồ trong URL Google Maps: /@16.0544,108.2022,17z
        if (preg_match('/@([+-]?\d{1,3}(?:\.\d+)?),([+-]?\d{1,3}(?:\.\d+)?)(?:[,\/?&#]|$)/', $raw, $m) === 1) {
            return self::buildResult((float) $m[1], (float) $m[2]);
        }

        return null;
    }

    /**
     * @return array{lat: float, lng: float}|null
     */
    private static function buildResult(float $lat, float $lng): ?array
    {
        if (!is_finite($lat) || !is_finite($lng)) {
            return null;
        }
        if ($lat < -90.0 || $lat > 90.0 || $lng < -180.0 || $lng > 180.0) {
            return null;
        }

        return [
            'lat' => round($lat, 7),
            'lng' => round($lng, 7),
        ];
    }
}
