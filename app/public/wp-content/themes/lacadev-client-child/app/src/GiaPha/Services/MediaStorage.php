<?php
/**
 * Lưu trữ ảnh riêng tư trong wp-content/uploads/giapha-private/ với chữ ký HMAC theo user & hạn ngày.
 *
 * v1.1.0 (GP-08 P4.1):
 * - Nhận JPEG/PNG/WebP/GIF (tối đa 15 MB); báo lỗi rõ nếu HEIC không được máy chủ hỗ trợ.
 * - Đọc ngày chụp EXIF + tự xoay theo EXIF orientation TRƯỚC khi encode lại (xoá toàn bộ EXIF/GPS).
 * - Sinh 2 bản: hiển thị (cạnh dài 2048px, quality 80) + thumbnail (480px, quality 72), không phóng to ảnh nhỏ.
 * - Ưu tiên WebP nếu máy chủ hỗ trợ (giữ kênh trong suốt PNG), fallback JPEG progressive / PNG.
 * - Bảo vệ thư mục `pending/` chỉ cho `giapha_manage`, chặn tuyệt đối `backups/` qua `/media`.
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

final class MediaStorage
{
    public const SECRET_OPTION    = 'giapha_media_secret';
    public const BASE_SUBDIR      = 'giapha-private';
    public const MAX_BYTES        = 15728640; // 15 MB
    public const MAX_PIXELS       = 40000000; // 40 MP — chống bom giải nén RAM
    public const MAX_EDGE         = 12000;    // 12000 px mỗi cạnh

    private const ALLOWED_BUCKETS = ['avatars', 'gallery', 'graves', 'pending', 'documents', 'documents-private'];

    private const ALLOWED_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/gif'  => 'gif',
        'image/webp' => 'webp',
        'image/heic' => 'heic',
        'image/heif' => 'heif',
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
     * Tải lên ảnh tương thích ngược (trả về đường dẫn tương đối của bản hiển thị).
     *
     * @param array<string, mixed> $file
     * @return string|WP_Error
     */
    public static function uploadImage(
        array $file,
        string $bucket,
        int $maxDimension = 1024,
        int $maxBytes = self::MAX_BYTES
    ) {
        $thumbEdge = $maxDimension <= 1024 ? 240 : 480;
        $res       = self::uploadOptimized($file, $bucket, [
            'max_edge'   => $maxDimension,
            'thumb_edge' => $thumbEdge,
            'max_bytes'  => $maxBytes,
            'make_thumb' => false,
        ]);
        if ($res instanceof WP_Error) {
            return $res;
        }
        return $res['path'];
    }

    /**
     * Nén ảnh tối ưu cho hiển thị + sinh thumbnail + đọc EXIF ngày chụp & xoay tự động (GP-08 P4.1).
     *
     * @param array<string, mixed> $file
     * @param array<string, mixed> $options max_edge, thumb_edge, max_bytes, make_thumb
     * @return array{path: string, thumb_path: ?string, width: int, height: int, bytes: int, original_bytes: int, taken_at: ?string, mime: string}|WP_Error
     */
    public static function uploadOptimized(array $file, string $bucket, array $options = [])
    {
        if (!in_array($bucket, self::ALLOWED_BUCKETS, true)) {
            return Validator::invalid('bucket', __('Thư mục lưu ảnh không hợp lệ.', 'laca'));
        }

        $maxBytes  = isset($options['max_bytes']) ? (int) $options['max_bytes'] : self::MAX_BYTES;
        $maxEdge   = isset($options['max_edge']) ? (int) $options['max_edge'] : 2048;
        $thumbEdge = isset($options['thumb_edge']) ? (int) $options['thumb_edge'] : 480;
        $makeThumb = !isset($options['make_thumb']) || (bool) $options['make_thumb'];

        $errCode = isset($file['error']) ? (int) $file['error'] : UPLOAD_ERR_NO_FILE;
        if ($errCode !== UPLOAD_ERR_OK) {
            return Validator::invalid('file', __('Tải ảnh lên thất bại.', 'laca'));
        }

        $tmpPath = isset($file['tmp_name']) && is_string($file['tmp_name']) ? $file['tmp_name'] : '';
        if ($tmpPath === '' || !is_readable($tmpPath)) {
            return Validator::invalid('file', __('Không đọc được tệp ảnh tải lên.', 'laca'));
        }

        $origBytes = (int) filesize($tmpPath);
        if ($origBytes <= 0 || $origBytes > $maxBytes) {
            return new WP_Error(
                'giapha_too_large',
                __('Dung lượng ảnh vượt quá giới hạn cho phép (tối đa 15 MB).', 'laca'),
                ['status' => 413]
            );
        }

        $origName = isset($file['name']) && is_string($file['name']) ? $file['name'] : 'upload.jpg';
        $origExt  = strtolower((string) pathinfo($origName, PATHINFO_EXTENSION));
        if (in_array($origExt, ['heic', 'heif'], true) && !wp_image_editor_supports(['mime_type' => 'image/heic'])) {
            return Validator::invalid(
                'file',
                __('Máy chủ hiện chưa hỗ trợ định dạng ảnh HEIC/HEIF. Vui lòng chuyển sang JPEG, PNG hoặc WebP trước khi tải lên.', 'laca')
            );
        }

        $fileCheck = wp_check_filetype_and_ext($tmpPath, $origName, [
            'jpg|jpeg|jpe' => 'image/jpeg',
            'png'          => 'image/png',
            'gif'          => 'image/gif',
            'webp'         => 'image/webp',
            'heic'         => 'image/heic',
            'heif'         => 'image/heif',
        ]);
        $imgInfo  = @getimagesize($tmpPath);
        $realMime = is_array($imgInfo) && isset($imgInfo['mime']) ? (string) $imgInfo['mime'] : '';
        $wpMime   = is_string($fileCheck['type'] ?? null) ? $fileCheck['type'] : '';

        if ($realMime === 'image/heic' || $realMime === 'image/heif') {
            if (!wp_image_editor_supports(['mime_type' => $realMime])) {
                return Validator::invalid(
                    'file',
                    __('Máy chủ hiện chưa hỗ trợ định dạng ảnh HEIC/HEIF. Vui lòng chuyển sang JPEG, PNG hoặc WebP trước khi tải lên.', 'laca')
                );
            }
        }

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

        // R15: Chặn GIF động > 50 khung hình để tránh tốn RAM/CPU khi giải nén
        if ($realMime === 'image/gif') {
            $gifFrames = self::countGifFrames($tmpPath, 51);
            if ($gifFrames > 50) {
                return Validator::invalid('file', __('Ảnh GIF động có quá nhiều khung hình (tối đa 50 khung).', 'laca'));
            }
        }

        // Đọc ngày chụp & góc xoay EXIF TRƯỚC khi encode lại (vì encode lại sẽ xoá toàn bộ EXIF/GPS).
        $exifInfo    = self::extractExifMeta($tmpPath, $realMime);
        $takenAt     = $exifInfo['taken_at'];
        $orientation = $exifInfo['orientation'];

        self::ensureBaseDir();

        $year      = gmdate('Y');
        $targetDir = self::baseDir() . DIRECTORY_SEPARATOR . $bucket . DIRECTORY_SEPARATOR . $year;
        if (!wp_mkdir_p($targetDir)) {
            return new WP_Error('giapha_server', __('Không thể tạo thư mục lưu ảnh.', 'laca'), ['status' => 500]);
        }

        $baseName = wp_generate_uuid4() . '-' . wp_generate_password(10, false, false);
        $editor   = wp_get_image_editor($tmpPath);
        if (is_wp_error($editor)) {
            return Validator::invalid('file', __('Tệp ảnh không hợp lệ hoặc bị hỏng.', 'laca'));
        }

        // Tự xoay theo EXIF orientation
        self::applyOrientation($editor, $orientation);

        $dims = $editor->get_size();
        $didResize = false;
        if (
            is_array($dims) &&
            $maxEdge > 0 &&
            (($dims['width'] ?? 0) > $maxEdge || ($dims['height'] ?? 0) > $maxEdge)
        ) {
            $editor->resize($maxEdge, $maxEdge, false);
            $didResize = true;
        }

        // R5 + R15: Bắt buộc xoá sạch EXIF/GPS (và chỉ giữ khung đầu với GIF nhiều khung) kể cả khi không resize
        self::forceStripMetadataAndFlatten($editor, $realMime, $didResize, $dims);

        $supportsWebp = $editor->supports_mime_type('image/webp');
        if ($supportsWebp) {
            $saveMime = 'image/webp';
            $saveExt  = 'webp';
            $editor->set_quality(80);
        } elseif ($realMime === 'image/png') {
            $saveMime = 'image/png';
            $saveExt  = 'png';
        } else {
            $saveMime = 'image/jpeg';
            $saveExt  = 'jpg';
            $editor->set_quality(82);
        }

        $destAbs = $targetDir . DIRECTORY_SEPARATOR . $baseName . '.' . $saveExt;
        $saved   = $editor->save($destAbs, $saveMime);
        if (is_wp_error($saved) || !is_array($saved) || empty($saved['path']) || !is_readable($saved['path'])) {
            return new WP_Error('giapha_server', __('Không thể xử lý và lưu tệp ảnh.', 'laca'), ['status' => 500]);
        }

        $savedPath = (string) $saved['path'];
        $savedRel  = "{$bucket}/{$year}/" . basename($savedPath);
        $outW      = isset($saved['width']) ? (int) $saved['width'] : $imgWidth;
        $outH      = isset($saved['height']) ? (int) $saved['height'] : $imgHeight;
        $outBytes  = (int) filesize($savedPath);

        // Tạo bản thumbnail nếu yêu cầu và ảnh lớn hơn kích thước thumbnail
        $thumbRel = null;
        if ($makeThumb) {
            if ($outW <= $thumbEdge && $outH <= $thumbEdge) {
                $thumbRel = $savedRel;
            } else {
                $thumbEditor = wp_get_image_editor($savedPath);
                if (!is_wp_error($thumbEditor)) {
                    $thumbEditor->resize($thumbEdge, $thumbEdge, false);
                    if ($saveMime === 'image/webp') {
                        $thumbEditor->set_quality(72);
                    } elseif ($saveMime === 'image/jpeg') {
                        $thumbEditor->set_quality(75);
                    }
                    $thumbAbs   = $targetDir . DIRECTORY_SEPARATOR . $baseName . '-thumb.' . $saveExt;
                    $savedThumb = $thumbEditor->save($thumbAbs, $saveMime);
                    if (!is_wp_error($savedThumb) && is_array($savedThumb) && !empty($savedThumb['path'])) {
                        $thumbRel = "{$bucket}/{$year}/" . basename((string) $savedThumb['path']);
                    }
                }
            }
        }

        return [
            'path'           => $savedRel,
            'thumb_path'     => $thumbRel,
            'width'          => $outW,
            'height'         => $outH,
            'bytes'          => $outBytes,
            'original_bytes' => $origBytes,
            'taken_at'       => $takenAt,
            'mime'           => $saveMime,
        ];
    }

    /**
     * Di chuyển tệp đã duyệt từ `pending/...` sang bucket đích (`gallery` hoặc `avatars`).
     *
     * @return string|WP_Error Đường dẫn tương đối mới
     */
    public static function moveFile(string $fromRelPath, string $targetBucket)
    {
        if (!in_array($targetBucket, ['avatars', 'gallery', 'graves'], true)) {
            return Validator::invalid('bucket', __('Thư mục đích không hợp lệ.', 'laca'));
        }

        $clean = ltrim(str_replace('\\', '/', trim($fromRelPath)), '/');
        if ($clean === '' || strpos($clean, '..') !== false) {
            return Validator::invalid('path', __('Đường dẫn tệp không hợp lệ.', 'laca'));
        }

        $realBase = realpath(self::baseDir());
        if ($realBase === false) {
            return new WP_Error('giapha_server', __('Thư mục ảnh không tồn tại.', 'laca'), ['status' => 500]);
        }

        $srcAbs = realpath($realBase . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $clean));
        if ($srcAbs === false || strpos($srcAbs, $realBase . DIRECTORY_SEPARATOR) !== 0 || !is_file($srcAbs)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tệp ảnh chờ duyệt.', 'laca'), ['status' => 404]);
        }

        $year      = gmdate('Y');
        $targetDir = $realBase . DIRECTORY_SEPARATOR . $targetBucket . DIRECTORY_SEPARATOR . $year;
        if (!wp_mkdir_p($targetDir)) {
            return new WP_Error('giapha_server', __('Không thể tạo thư mục lưu ảnh.', 'laca'), ['status' => 500]);
        }

        $fileName = basename($srcAbs);
        $destAbs  = $targetDir . DIRECTORY_SEPARATOR . $fileName;
        if (!@rename($srcAbs, $destAbs)) {
            if (!@copy($srcAbs, $destAbs)) {
                return new WP_Error('giapha_server', __('Không thể di chuyển tệp ảnh.', 'laca'), ['status' => 500]);
            }
            wp_delete_file($srcAbs);
        }

        return "{$targetBucket}/{$year}/{$fileName}";
    }

    /**
     * Ký URL ảnh qua GET /giapha/v1/media, hạn làm tròn cuối ngày UTC kế tiếp để trình duyệt cache được trong ngày.
     * File trong `pending/` CHỈ ký được cho user quản trị (`giapha_manage`).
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
        if (strpos($cleanPath, 'backups/') === 0) {
            return null;
        }
        if (strpos($cleanPath, 'pending/') === 0 && ($userId === 0 || !Capabilities::can(Capabilities::CAP_MANAGE, $userId))) {
            return null;
        }
        if (strpos($cleanPath, 'documents-private/') === 0 && ($userId === 0 || !Capabilities::can(Capabilities::CAP_VIEW, $userId))) {
            return null;
        }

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
     * Xác thực chữ ký HMAC, hạn dùng, quyền user và chống path traversal.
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
            strpos($cleanPath, "\0") !== false ||
            strpos($cleanPath, 'backups/') === 0
        ) {
            return null;
        }

        $expected = hash_hmac('sha256', "{$cleanPath}|{$userId}|{$exp}", self::getSecret());
        if (!hash_equals($expected, $sig)) {
            return null;
        }

        // Ảnh pending chỉ dành cho admin quản trị gia phả; documents-private chỉ dành cho thành viên đã đăng nhập
        if (strpos($cleanPath, 'pending/') === 0) {
            if ($userId <= 0 || !Capabilities::can(Capabilities::CAP_MANAGE, $userId)) {
                return null;
            }
        } elseif (strpos($cleanPath, 'documents-private/') === 0) {
            if ($userId <= 0 || !Capabilities::can(Capabilities::CAP_VIEW, $userId)) {
                return null;
            }
        } elseif ($userId === 0) {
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
     * Kiểm tra đường dẫn media tương đối có còn được tham chiếu bởi bất kỳ thành viên hoặc ảnh mộ nào không (GP-17c).
     * Cho phép loại trừ dòng đang chuẩn bị xoá qua `$exceptPersonId` hoặc `$exceptPhotoId`.
     */
    public static function isPathReferenced(
        string $relPath,
        ?string $exceptPersonId = null,
        ?string $exceptPhotoId = null
    ): bool {
        $clean = ltrim(str_replace('\\', '/', trim($relPath)), '/');
        if ($clean === '') {
            return false;
        }

        global $wpdb;
        $personsTable = Schema::personsTable();
        if ($exceptPersonId !== null && $exceptPersonId !== '') {
            $personCount = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$personsTable} WHERE (avatar_path = %s OR grave_photo_path = %s) AND id <> %s",
                    $clean,
                    $clean,
                    $exceptPersonId
                )
            );
        } else {
            $personCount = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$personsTable} WHERE avatar_path = %s OR grave_photo_path = %s",
                    $clean,
                    $clean
                )
            );
        }
        if ($personCount > 0) {
            return true;
        }

        $gravePhotosTable = Schema::gravePhotosTable();
        if ($exceptPhotoId !== null && $exceptPhotoId !== '') {
            $graveCount = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$gravePhotosTable} WHERE path = %s AND id <> %s",
                    $clean,
                    $exceptPhotoId
                )
            );
        } else {
            $graveCount = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$gravePhotosTable} WHERE path = %s",
                    $clean
                )
            );
        }

        return $graveCount > 0;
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

    /**
     * Đọc ngày chụp (YYYY-MM-DD) và góc xoay EXIF trước khi encode lại.
     *
     * @return array{taken_at: ?string, orientation: int}
     */
    private static function extractExifMeta(string $filePath, string $mime): array
    {
        $takenAt     = null;
        $orientation = 1;

        if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {
            $exif = @exif_read_data($filePath, 'EXIF,IFD0', false);
            if (is_array($exif)) {
                if (!empty($exif['Orientation']) && is_numeric($exif['Orientation'])) {
                    $orientation = (int) $exif['Orientation'];
                }
                $rawDate = (string) ($exif['DateTimeOriginal'] ?? $exif['DateTimeDigitized'] ?? $exif['DateTime'] ?? '');
                if (preg_match('/^(\d{4})[:\-](\d{2})[:\-](\d{2})/', trim($rawDate), $m)) {
                    $y  = (int) $m[1];
                    $mo = (int) $m[2];
                    $d  = (int) $m[3];
                    if ($y >= 1900 && $y <= 2100 && checkdate($mo, $d, $y)) {
                        $takenAt = sprintf('%04d-%02d-%02d', $y, $mo, $d);
                    }
                }
            }
        }

        return [
            'taken_at'    => $takenAt,
            'orientation' => $orientation,
        ];
    }

    /**
     * @param \WP_Image_Editor $editor
     */
    private static function applyOrientation($editor, int $orientation): void
    {
        switch ($orientation) {
            case 3:
                $editor->rotate(180);
                break;
            case 6:
                $editor->rotate(-90);
                break;
            case 8:
                $editor->rotate(90);
                break;
            default:
                break;
        }
    }

    /**
     * Đếm số khung hình GIF theo khối Graphic Control Extension (`\x00\x21\xF9\x04`), dừng sớm tại `$cap`.
     */
    public static function countGifFrames(string $filePath, int $cap = 51): int
    {
        $fh = @fopen($filePath, 'rb');
        if ($fh === false) {
            return 1;
        }
        $count = 0;
        $tail  = '';
        try {
            while (!feof($fh) && $count < $cap) {
                $chunk = fread($fh, 102400);
                if ($chunk === false || $chunk === '') {
                    break;
                }
                $buf   = $tail . $chunk;
                $count += preg_match_all('#\x00\x21\xF9\x04.{4}\x00(\x2C|\x21)#s', $buf);
                $tail  = substr($buf, -16);
            }
        } finally {
            fclose($fh);
        }
        return max(1, $count);
    }

    /**
     * R5 + R15: Luôn strip EXIF/GPS (kể cả khi Imagick không chạy resize) và lấy khung đầu cho GIF động.
     *
     * @param \WP_Image_Editor         $editor
     * @param array<string, int>|mixed $dims
     */
    private static function forceStripMetadataAndFlatten($editor, string $realMime, bool $didResize, $dims): void
    {
        if (class_exists('WP_Image_Editor_Imagick') && $editor instanceof \WP_Image_Editor_Imagick) {
            try {
                $ref = new \ReflectionProperty($editor, 'image');
                $ref->setAccessible(true);
                $imagick = $ref->getValue($editor);
                if ($imagick instanceof \Imagick) {
                    if ($realMime === 'image/gif' && $imagick->getNumberImages() > 1) {
                        $imagick->setFirstIterator();
                        $first = $imagick->getImage();
                        $imagick->clear();
                        $imagick->addImage($first);
                        $first->destroy();
                    }
                    $imagick->stripImage();
                }
            } catch (\Throwable $e) {
                // Fallback bên dưới gọi resize() kích thước hiện tại để kích hoạt strip_meta của WP.
            }
            if (!$didResize && is_array($dims) && !empty($dims['width']) && !empty($dims['height'])) {
                $editor->resize((int) $dims['width'], (int) $dims['height'], false);
            }
        }
    }

    public static function ensureBaseDir(): void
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
