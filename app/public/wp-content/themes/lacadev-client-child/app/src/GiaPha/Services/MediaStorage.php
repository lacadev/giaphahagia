<?php
/**
 * Lưu trữ ảnh riêng tư trong wp-content/uploads/giapha-private/ với chữ ký HMAC theo user & hạn ngày.
 *
 * Ported concept from giapha-os utils/avatarSigning.ts & imageUpload.ts
 * (Copyright (c) 2026 HomieLab, MIT License).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class MediaStorage
{
    public const SECRET_OPTION = 'giapha_media_secret';
    public const BASE_SUBDIR   = 'giapha-private';
    public const MAX_BYTES     = 10485760; // 10 MB
    public const MAX_PIXELS    = 40000000; // 40 MP — chống bom giải nén RAM
    public const MAX_EDGE      = 12000;    // 12000 px mỗi cạnh

    private const ALLOWED_BUCKETS = ['avatars', 'gallery'];

    private const ALLOWED_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/gif'  => 'gif',
        'image/webp' => 'webp',
    ];

    private const EXT_TO_MIME = [
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png'  => 'image/png',
        'gif'  => 'image/gif',
        'webp' => 'image/webp',
    ];

    public static function baseDir(): string
    {
        $uploads = wp_upload_dir();
        return rtrim((string) $uploads['basedir'], '/\\') . DIRECTORY_SEPARATOR . self::BASE_SUBDIR;
    }

    public static function getSecret(): string
    {
        $secret = get_option(self::SECRET_OPTION, '');
        if (is_string($secret) && strlen($secret) >= 32) {
            return $secret;
        }

        $secret = wp_generate_password(64, true, true);
        update_option(self::SECRET_OPTION, $secret, false);
        return $secret;
    }

    /**
     * Tải lên, kiểm tra MIME thật, encode lại bằng wp_get_image_editor (xoá EXIF) và lưu tên ngẫu nhiên.
     *
     * @param array<string, mixed> $file Phần tử từ $_FILES / $request->get_file_params()
     * @return string|WP_Error Đường dẫn tương đối trong giapha-private (vd: avatars/2026/uuid-rand.webp)
     */
    public static function uploadImage(
        array $file,
        string $bucket,
        int $maxDimension = 1024,
        int $maxBytes = self::MAX_BYTES
    ) {
        if (!in_array($bucket, self::ALLOWED_BUCKETS, true)) {
            return Validator::invalid('bucket', __('Thư mục lưu ảnh không hợp lệ.', 'laca'));
        }

        $errCode = isset($file['error']) ? (int) $file['error'] : UPLOAD_ERR_NO_FILE;
        if ($errCode !== UPLOAD_ERR_OK) {
            return Validator::invalid('file', __('Tải ảnh lên thất bại.', 'laca'));
        }

        $tmpPath = isset($file['tmp_name']) && is_string($file['tmp_name']) ? $file['tmp_name'] : '';
        if ($tmpPath === '' || !is_readable($tmpPath)) {
            return Validator::invalid('file', __('Không đọc được tệp ảnh tải lên.', 'laca'));
        }

        $size = (int) filesize($tmpPath);
        if ($size <= 0 || $size > $maxBytes) {
            return new WP_Error(
                'giapha_too_large',
                __('Dung lượng ảnh vượt quá giới hạn cho phép.', 'laca'),
                ['status' => 413]
            );
        }

        $origName  = isset($file['name']) && is_string($file['name']) ? $file['name'] : 'upload.jpg';
        $fileCheck = wp_check_filetype_and_ext($tmpPath, $origName, [
            'jpg|jpeg|jpe' => 'image/jpeg',
            'png'          => 'image/png',
            'gif'          => 'image/gif',
            'webp'         => 'image/webp',
        ]);
        $imgInfo   = @getimagesize($tmpPath);
        $realMime  = is_array($imgInfo) && isset($imgInfo['mime']) ? (string) $imgInfo['mime'] : '';
        $wpMime    = is_string($fileCheck['type'] ?? null) ? $fileCheck['type'] : '';

        if (
            !isset(self::ALLOWED_MIMES[$realMime]) ||
            ($wpMime !== '' && !isset(self::ALLOWED_MIMES[$wpMime]))
        ) {
            return Validator::invalid('file', __('Chỉ hỗ trợ ảnh định dạng JPEG, PNG, GIF hoặc WebP.', 'laca'));
        }

        $imgWidth  = isset($imgInfo[0]) ? (int) $imgInfo[0] : 0;
        $imgHeight = isset($imgInfo[1]) ? (int) $imgInfo[1] : 0;
        if (
            $imgWidth <= 0 ||
            $imgHeight <= 0 ||
            $imgWidth > self::MAX_EDGE ||
            $imgHeight > self::MAX_EDGE ||
            ($imgWidth * $imgHeight) > self::MAX_PIXELS
        ) {
            return Validator::invalid('file', __('Ảnh có kích thước quá lớn.', 'laca'));
        }

        self::ensureBaseDir();

        $year      = gmdate('Y');
        $targetDir = self::baseDir() . DIRECTORY_SEPARATOR . $bucket . DIRECTORY_SEPARATOR . $year;
        if (!wp_mkdir_p($targetDir)) {
            return new WP_Error('giapha_server', __('Không thể tạo thư mục lưu ảnh.', 'laca'), ['status' => 500]);
        }

        $baseName = wp_generate_uuid4() . '-' . wp_generate_password(12, false, false);
        $editor   = wp_get_image_editor($tmpPath);

        if (is_wp_error($editor)) {
            return Validator::invalid('file', __('Tệp ảnh không hợp lệ hoặc bị hỏng.', 'laca'));
        }

        $dims = $editor->get_size();
        if (
            is_array($dims) &&
            $maxDimension > 0 &&
            (($dims['width'] ?? 0) > $maxDimension || ($dims['height'] ?? 0) > $maxDimension)
        ) {
            $editor->resize($maxDimension, $maxDimension, false);
        }
        $editor->set_quality(85);

        $saveMime = 'image/webp';
        $saveExt  = 'webp';
        if (!$editor->supports_mime_type($saveMime)) {
            $saveMime = 'image/jpeg';
            $saveExt  = 'jpg';
        }

        $destAbs = $targetDir . DIRECTORY_SEPARATOR . $baseName . '.' . $saveExt;
        $saved   = $editor->save($destAbs, $saveMime);
        if (is_wp_error($saved) || !is_array($saved) || empty($saved['path']) || !is_readable($saved['path'])) {
            if (defined('WP_DEBUG') && WP_DEBUG) {
                error_log('[giapha] MediaStorage::uploadImage save error: ' . (is_wp_error($saved) ? $saved->get_error_message() : 'unknown'));
            }
            return new WP_Error('giapha_server', __('Không thể xử lý và lưu tệp ảnh.', 'laca'), ['status' => 500]);
        }

        $savedFile = basename((string) $saved['path']);
        return "{$bucket}/{$year}/{$savedFile}";
    }

    /**
     * Ký URL ảnh qua GET /giapha/v1/media, hạn làm tròn cuối ngày UTC kế tiếp để trình duyệt cache được trong ngày.
     * Cho phép $userId = 0 (khách) khi chế độ xem công khai đang bật.
     */
    public static function signUrl(?string $relPath, int $userId, ?int $exp = null): ?string
    {
        if (
            $relPath === null ||
            trim($relPath) === '' ||
            $userId < 0 ||
            ($userId === 0 && !PublicAccess::isEnabled())
        ) {
            return null;
        }

        $cleanPath = ltrim(str_replace('\\', '/', trim($relPath)), '/');
        if ($exp === null) {
            $exp = gmmktime(23, 59, 59, (int) gmdate('n'), (int) gmdate('j') + 1, (int) gmdate('Y'));
        }

        $sig = hash_hmac('sha256', "{$cleanPath}|{$userId}|{$exp}", self::getSecret());

        return add_query_arg(
            [
                'f'   => $cleanPath,
                'u'   => $userId,
                'exp' => $exp,
                'sig' => $sig,
            ],
            rest_url('giapha/v1/media')
        );
    }

    /**
     * Xác thực chữ ký HMAC, hạn dùng, quyền user (u=0 khi công khai bật, u>0 phải active + giapha_view)
     * và chống path traversal.
     *
     * @return array{path: string, mime: string}|null
     */
    public static function verifyAndResolve(string $relPath, int $userId, int $exp, string $sig): ?array
    {
        $cleanPath = ltrim(str_replace('\\', '/', trim($relPath)), '/');
        if (
            $cleanPath === '' ||
            $userId < 0 ||
            $exp < time() ||
            $sig === '' ||
            strpos($cleanPath, '..') !== false ||
            strpos($cleanPath, "\0") !== false
        ) {
            return null;
        }

        $expected = hash_hmac('sha256', "{$cleanPath}|{$userId}|{$exp}", self::getSecret());
        if (!hash_equals($expected, $sig)) {
            return null;
        }

        if ($userId === 0) {
            if (!PublicAccess::isEnabled()) {
                return null;
            }
        } elseif (!Capabilities::can(Capabilities::CAP_VIEW, $userId)) {
            return null;
        }

        $realBase = realpath(self::baseDir());
        if ($realBase === false) {
            return null;
        }

        $candidate = $realBase . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleanPath);
        $realFile  = realpath($candidate);
        if (
            $realFile === false ||
            strpos($realFile, $realBase . DIRECTORY_SEPARATOR) !== 0 ||
            !is_file($realFile) ||
            !is_readable($realFile)
        ) {
            return null;
        }

        $ext  = strtolower((string) pathinfo($realFile, PATHINFO_EXTENSION));
        $mime = self::EXT_TO_MIME[$ext] ?? null;
        if ($mime === null) {
            return null;
        }

        return [
            'path' => $realFile,
            'mime' => $mime,
        ];
    }

    /**
     * Xoá tệp ảnh thuộc giapha-private một cách an toàn (chống path traversal).
     */
    public static function deleteFile(?string $relPath): void
    {
        if ($relPath === null || trim($relPath) === '') {
            return;
        }

        $cleanPath = ltrim(str_replace('\\', '/', trim($relPath)), '/');
        if (strpos($cleanPath, '..') !== false || strpos($cleanPath, "\0") !== false) {
            return;
        }

        $realBase = realpath(self::baseDir());
        if ($realBase === false) {
            return;
        }

        $realFile = realpath($realBase . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleanPath));
        if (
            $realFile === false ||
            strpos($realFile, $realBase . DIRECTORY_SEPARATOR) !== 0 ||
            !is_file($realFile)
        ) {
            return;
        }

        wp_delete_file($realFile);
    }

    private static function ensureBaseDir(): void
    {
        $base = self::baseDir();
        if (!is_dir($base)) {
            wp_mkdir_p($base);
        }

        $indexFile = $base . DIRECTORY_SEPARATOR . 'index.php';
        if (!file_exists($indexFile)) {
            file_put_contents($indexFile, "<?php\n// Silence is golden.\n");
        }

        $htaccess = $base . DIRECTORY_SEPARATOR . '.htaccess';
        if (!file_exists($htaccess)) {
            file_put_contents($htaccess, "Require all denied\n");
        }
    }
}
