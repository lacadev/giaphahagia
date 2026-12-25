<?php
/**
 * Hoa văn văn hoá Việt (trống đồng, hoa sen, dải răng lược) và ấn triện Hà Gia.
 * Port chính xác hình học từ design/gp06/motifs.js.
 *
 * @package LacaDevClientChild
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!function_exists('laca_gp_sanitize_svg_color')) {
    /**
     * Chỉ cho phép `currentColor`, `none`, hoặc mã màu hex an toàn (#rgb / #rrggbb).
     */
    function laca_gp_sanitize_svg_color(string $value, string $fallback = 'currentColor'): string
    {
        $trimmed = trim($value);
        if ($trimmed === 'currentColor' || $trimmed === 'none') {
            return $trimmed;
        }
        if (preg_match('/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/', $trimmed) === 1) {
            return strtolower($trimmed);
        }
        return $fallback;
    }
}

if (!function_exists('laca_gp_polar')) {
    /**
     * @return array{0: float, 1: float}
     */
    function laca_gp_polar(float $cx, float $cy, float $r, float $deg): array
    {
        $rad = deg2rad($deg - 90.0);
        return [
            round($cx + $r * cos($rad), 2),
            round($cy + $r * sin($rad), 2),
        ];
    }
}

if (!function_exists('laca_gp_drum_svg')) {
    /**
     * Mặt trống đồng Ngọc Lũ (ngôi sao giữa, lông công, các vành chấm/răng lược/chim Lạc).
     *
     * @param array<string, mixed> $args
     */
    function laca_gp_drum_svg(array $args = []): string
    {
        static $cache = [];

        $size    = max(32, min(1200, isset($args['size']) ? (int) $args['size'] : 400));
        $rays    = max(6, min(24, isset($args['rays']) ? (int) $args['rays'] : 14));
        $rings   = max(1, min(6, isset($args['rings']) ? (int) $args['rings'] : 4));
        $opacity = isset($args['opacity']) ? (float) $args['opacity'] : 1.0;
        $opacity = max(0.0, min(1.0, round($opacity, 3)));
        $stroke  = isset($args['stroke']) ? (float) $args['stroke'] : 1.2;
        $stroke  = max(0.4, min(4.0, round($stroke, 2)));
        $color   = laca_gp_sanitize_svg_color((string) ($args['color'] ?? 'currentColor'));

        $key = implode('|', [$size, $rays, $rings, $opacity, $stroke, $color]);
        if (isset($cache[$key])) {
            return $cache[$key];
        }

        $c     = 100.0;
        $parts = [];
        $inner = 9.0;
        $outer = 34.0;
        $star  = '';

        for ($i = 0; $i < $rays; $i++) {
            $a       = (360.0 / $rays) * $i;
            [$x1, $y1] = laca_gp_polar($c, $c, $inner, $a - 180.0 / $rays);
            [$x2, $y2] = laca_gp_polar($c, $c, $outer, $a);
            $star   .= ($i === 0 ? 'M' : 'L') . "{$x1},{$y1} L{$x2},{$y2} ";
        }
        $parts[] = '<path d="' . $star . 'Z" fill="' . $color . '"/>';
        $parts[] = '<circle cx="' . $c . '" cy="' . $c . '" r="' . ($inner - 2.5) . '" fill="none" stroke="' . $color . '" stroke-width="' . $stroke . '"/>';

        $strokePeacock = round($stroke * 0.8, 3);
        for ($i = 0; $i < $rays; $i++) {
            $a         = (360.0 / $rays) * ($i + 0.5);
            [$ax, $ay] = laca_gp_polar($c, $c, 20.0, $a - 6.0);
            [$bx, $by] = laca_gp_polar($c, $c, 30.0, $a);
            [$cx2, $cy2] = laca_gp_polar($c, $c, 20.0, $a + 6.0);
            $parts[]   = '<path d="M' . $ax . ',' . $ay . ' L' . $bx . ',' . $by . ' L' . $cx2 . ',' . $cy2 . '" fill="none" stroke="' . $color . '" stroke-width="' . $strokePeacock . '"/>';
        }

        $r          = 38.0;
        $ringStyles = ['dots', 'ticks', 'birds', 'ticks', 'dots', 'circles'];
        $strokeThin = round($stroke * 0.7, 3);

        for ($k = 0; $k < $rings; $k++) {
            $parts[] = '<circle cx="' . $c . '" cy="' . $c . '" r="' . $r . '" fill="none" stroke="' . $color . '" stroke-width="' . $stroke . '"/>';
            $style   = $ringStyles[$k % count($ringStyles)];
            $band    = ($style === 'birds') ? 12.0 : 6.0;
            $mid     = $r + $band / 2.0;

            if ($style === 'dots') {
                $n = (int) round((2.0 * M_PI * $mid) / 5.0);
                for ($i = 0; $i < $n; $i++) {
                    [$x, $y] = laca_gp_polar($c, $c, $mid, (360.0 / $n) * $i);
                    $parts[] = '<circle cx="' . $x . '" cy="' . $y . '" r="1" fill="' . $color . '"/>';
                }
            } elseif ($style === 'ticks') {
                $n = (int) round((2.0 * M_PI * $mid) / 3.2);
                for ($i = 0; $i < $n; $i++) {
                    [$x1, $y1] = laca_gp_polar($c, $c, $r + 1.0, (360.0 / $n) * $i);
                    [$x2, $y2] = laca_gp_polar($c, $c, $r + $band - 1.0, (360.0 / $n) * $i + 2.0);
                    $parts[]   = '<line x1="' . $x1 . '" y1="' . $y1 . '" x2="' . $x2 . '" y2="' . $y2 . '" stroke="' . $color . '" stroke-width="' . $strokeThin . '"/>';
                }
            } elseif ($style === 'circles') {
                $n = (int) round((2.0 * M_PI * $mid) / 7.0);
                for ($i = 0; $i < $n; $i++) {
                    [$x, $y] = laca_gp_polar($c, $c, $mid, (360.0 / $n) * $i);
                    $parts[] = '<circle cx="' . $x . '" cy="' . $y . '" r="2" fill="none" stroke="' . $color . '" stroke-width="' . $strokeThin . '"/>';
                }
            } else {
                $n = 10;
                for ($i = 0; $i < $n; $i++) {
                    $a         = (360.0 / $n) * $i;
                    [$hx, $hy] = laca_gp_polar($c, $c, $mid, $a + 9.0);
                    [$tx, $ty] = laca_gp_polar($c, $c, $mid, $a - 7.0);
                    [$ux, $uy] = laca_gp_polar($c, $c, $mid + 4.0, $a);
                    [$dx, $dy] = laca_gp_polar($c, $c, $mid - 3.0, $a);
                    [$bx, $by] = laca_gp_polar($c, $c, $mid + 1.0, $a + 15.0);
                    $parts[]   = '<path d="M' . $tx . ',' . $ty . ' Q' . $ux . ',' . $uy . ' ' . $hx . ',' . $hy . ' L' . $bx . ',' . $by . ' M' . $hx . ',' . $hy . ' Q' . $dx . ',' . $dy . ' ' . $tx . ',' . $ty . '" fill="none" stroke="' . $color . '" stroke-width="' . $strokePeacock . '" stroke-linejoin="round"/>';
                }
            }

            $r      += $band;
            $parts[] = '<circle cx="' . $c . '" cy="' . $c . '" r="' . $r . '" fill="none" stroke="' . $color . '" stroke-width="' . $stroke . '"/>';
            $r      += 2.0;
        }

        $vb   = (int) ceil($r + 2.0);
        $minV = (int) ($c - $vb);
        $span = $vb * 2;

        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' . $minV . ' ' . $minV . ' ' . $span . ' ' . $span . '" width="' . $size . '" height="' . $size . '" opacity="' . $opacity . '" aria-hidden="true" focusable="false">' . implode('', $parts) . '</svg>';

        $cache[$key] = $svg;
        return $svg;
    }
}

if (!function_exists('laca_gp_lotus_svg')) {
    /**
     * Hoa sen cách điệu 5 cánh nét mảnh.
     *
     * @param array<string, mixed> $args
     */
    function laca_gp_lotus_svg(array $args = []): string
    {
        static $cache = [];

        $size   = max(10, min(240, isset($args['size']) ? (int) $args['size'] : 24));
        $stroke = isset($args['stroke']) ? (float) $args['stroke'] : 1.6;
        $stroke = max(0.6, min(4.0, round($stroke, 2)));
        $color  = laca_gp_sanitize_svg_color((string) ($args['color'] ?? 'currentColor'));
        $fill   = laca_gp_sanitize_svg_color((string) ($args['fill'] ?? 'none'), 'none');

        $key = implode('|', [$size, $stroke, $color, $fill]);
        if (isset($cache[$key])) {
            return $cache[$key];
        }

        $height = round(($size * 40.0) / 48.0, 2);

        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" width="' . $size . '" height="' . $height . '" fill="' . $fill . '" stroke="' . $color . '" stroke-width="' . $stroke . '" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">'
            . '<path d="M24 4 C29 11 29 21 24 29 C19 21 19 11 24 4Z"/>'
            . '<path d="M24 29 C20 23 13 18 7 17 C8 24 14 29 24 29Z"/>'
            . '<path d="M24 29 C28 23 35 18 41 17 C40 24 34 29 24 29Z"/>'
            . '<path d="M24 29 C17 27 9 27 3 30 C8 34 16 34 24 29Z"/>'
            . '<path d="M24 29 C31 27 39 27 45 30 C40 34 32 34 24 29Z"/>'
            . '<path d="M12 36 H36"/>'
            . '</svg>';

        $cache[$key] = $svg;
        return $svg;
    }
}

if (!function_exists('laca_gp_band_svg')) {
    /**
     * Dải răng lược phân khu theo hoa văn trống đồng.
     *
     * @param array<string, mixed> $args
     */
    function laca_gp_band_svg(array $args = []): string
    {
        static $cache = [];

        $width  = max(100, min(2400, isset($args['width']) ? (int) $args['width'] : 1400));
        $height = max(6, min(48, isset($args['height']) ? (int) $args['height'] : 14));
        $color  = laca_gp_sanitize_svg_color((string) ($args['color'] ?? 'currentColor'));

        $key = implode('|', [$width, $height, $color]);
        if (isset($cache[$key])) {
            return $cache[$key];
        }

        $n  = (int) floor($width / 8);
        $y2 = $height - 3;
        $p  = '';
        for ($i = 0; $i < $n; $i++) {
            $x  = $i * 8 + 2;
            $x2 = $x + 3;
            $p .= '<line x1="' . $x . '" y1="3" x2="' . $x2 . '" y2="' . $y2 . '" stroke="' . $color . '" stroke-width="1"/>';
        }
        $bottom = $height - 0.5;

        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $width . ' ' . $height . '" width="100%" height="' . $height . '" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
            . '<line x1="0" y1="0.5" x2="' . $width . '" y2="0.5" stroke="' . $color . '"/>'
            . $p
            . '<line x1="0" y1="' . $bottom . '" x2="' . $width . '" y2="' . $bottom . '" stroke="' . $color . '"/>'
            . '</svg>';

        $cache[$key] = $svg;
        return $svg;
    }
}

if (!function_exists('laca_gp_seal_svg')) {
    /**
     * Logo A — Ấn triện 何家 (dùng inline ở header, footer, mobile menu).
     *
     * @param array<string, mixed> $args
     */
    function laca_gp_seal_svg(array $args = []): string
    {
        static $cache = [];

        $size  = max(16, min(256, isset($args['size']) ? (int) $args['size'] : 40));
        $red   = laca_gp_sanitize_svg_color((string) ($args['red'] ?? '#8a1c1c'), '#8a1c1c');
        $gold  = laca_gp_sanitize_svg_color((string) ($args['gold'] ?? '#b07d2b'), '#b07d2b');
        $paper = laca_gp_sanitize_svg_color((string) ($args['paper'] ?? '#fbf7ef'), '#fbf7ef');

        $key = implode('|', [$size, $red, $gold, $paper]);
        if (isset($cache[$key])) {
            return $cache[$key];
        }

        $cjk = "'Noto Serif CJK SC','Noto Serif SC','Songti SC','STSong','SimSun',serif";

        $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' . $size . '" height="' . $size . '" aria-hidden="true" focusable="false">'
            . '<rect x="1" y="1" width="62" height="62" rx="9" fill="' . $red . '"/>'
            . '<rect x="5.5" y="5.5" width="53" height="53" rx="5" fill="none" stroke="' . $gold . '" stroke-width="1.6"/>'
            . '<text x="32" y="29" text-anchor="middle" font-family="' . $cjk . '" font-size="22" font-weight="700" fill="' . $paper . '">何</text>'
            . '<text x="32" y="52" text-anchor="middle" font-family="' . $cjk . '" font-size="22" font-weight="700" fill="' . $paper . '">家</text>'
            . '</svg>';

        $cache[$key] = $svg;
        return $svg;
    }
}
