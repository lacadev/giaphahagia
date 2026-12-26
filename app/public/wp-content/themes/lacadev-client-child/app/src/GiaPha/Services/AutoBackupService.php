<?php
/**
 * Sao lưu tự động hằng ngày (02:00 giờ VN) ra file zip ngoài web root (GP-08 P6 + R1).
 *
 * - Ưu tiên thư mục ngoài web root: `dirname(ABSPATH) . '/giapha-backups'`; nếu hosting không cho ghi
 *   ngoài web root thì rơi về `uploads/giapha-private/backups`.
 * - Tên tệp kèm hậu tố ngẫu nhiên 24 ký tự không đoán được: `gp-YYYYMMDD-HHMM-<random24>.zip`.
 * - Chính sách lưu giữ: giữ 14 bản gần nhất + bản đầu mỗi tháng trong 12 tháng; tự xoá bản cũ hơn.
 * - Kiểm tra tự động xem `uploads/giapha-private/` có đang bị tải trực tiếp qua HTTP (nginx thiếu rule chặn) hay không.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use WP_Error;
use ZipArchive;

if (!defined('ABSPATH')) {
    exit;
}

final class AutoBackupService
{
    public const STATUS_OPTION          = 'giapha_auto_backup_status';
    public const PROBE_TRANSIENT        = 'giapha_private_dir_exposed_probe';
    public const DAILY_KEEP             = 14;
    public const MONTHLY_KEEP           = 12;
    public const BACKUP_FILENAME_REGEX  = '/^gp-(\d{4})(\d{2})(\d{2})-(\d{4})-[a-zA-Z0-9]{16,32}\.zip$/';

    /**
     * Ưu tiên thư mục ngoài web root `dirname(ABSPATH) . '/giapha-backups'`; fallback về `giapha-private/backups`.
     */
    public static function backupsDir(): string
    {
        $outsideParent = dirname(rtrim((string) ABSPATH, '/\\'));
        if ($outsideParent !== '' && $outsideParent !== '/' && $outsideParent !== '.') {
            $outsideDir = $outsideParent . DIRECTORY_SEPARATOR . 'giapha-backups';
            if (is_dir($outsideDir) && is_writable($outsideDir)) {
                return $outsideDir;
            }
            if (!file_exists($outsideDir) && is_writable($outsideParent)) {
                return $outsideDir;
            }
        }

        return self::legacyBackupsDir();
    }

    public static function legacyBackupsDir(): string
    {
        return MediaStorage::baseDir() . DIRECTORY_SEPARATOR . 'backups';
    }

    public static function isOutsideWebRoot(): bool
    {
        return self::backupsDir() !== self::legacyBackupsDir();
    }

    public static function ensureDir(): bool
    {
        MediaStorage::ensureBaseDir();
        $dir = self::backupsDir();
        if (!is_dir($dir) && !wp_mkdir_p($dir)) {
            $dir = self::legacyBackupsDir();
            if (!is_dir($dir) && !wp_mkdir_p($dir)) {
                return false;
            }
        }
        $idx = $dir . DIRECTORY_SEPARATOR . 'index.php';
        if (!file_exists($idx)) {
            @file_put_contents($idx, "<?php\n// Silence is golden.\n");
        }
        $ht = $dir . DIRECTORY_SEPARATOR . '.htaccess';
        if (!file_exists($ht)) {
            @file_put_contents($ht, "Require all denied\n");
        }
        return true;
    }

    /**
     * Di chuyển các tệp zip sao lưu cũ từ thư mục trong web root sang thư mục ngoài web root (nếu có)
     * và đổi tên sang định dạng có hậu tố ngẫu nhiên.
     */
    public static function migrateLegacyBackups(): int
    {
        $targetDir = self::backupsDir();
        $legacyDir = self::legacyBackupsDir();
        if (!self::ensureDir()) {
            return 0;
        }
        if (!is_dir($legacyDir)) {
            return 0;
        }

        $moved = 0;
        foreach (scandir($legacyDir) ?: [] as $f) {
            if (!preg_match('/^gp-(\d{8}-\d{4})(?:-[a-zA-Z0-9]{16,32})?\.zip$/', $f, $m)) {
                continue;
            }
            $src = $legacyDir . DIRECTORY_SEPARATOR . $f;
            if (!is_file($src)) {
                continue;
            }
            if ($targetDir === $legacyDir && preg_match(self::BACKUP_FILENAME_REGEX, $f)) {
                continue;
            }
            $newName = preg_match(self::BACKUP_FILENAME_REGEX, $f)
                ? $f
                : 'gp-' . $m[1] . '-' . wp_generate_password(24, false, false) . '.zip';
            $dest = $targetDir . DIRECTORY_SEPARATOR . $newName;
            if (@rename($src, $dest)) {
                $moved++;
            } elseif (@copy($src, $dest)) {
                wp_delete_file($src);
                $moved++;
            }
        }

        return $moved;
    }

    /**
     * Kiểm tra tự động xem `uploads/giapha-private/` có đang truy cập được trực tiếp qua HTTP hay không.
     * Tạo tệp mồi ngẫu nhiên -> wp_remote_head -> xoá tệp mồi ngay lập tức.
     * Cache kết quả 5 phút để không spam request nội bộ.
     */
    public static function checkPrivateDirExposed(bool $force = false): bool
    {
        if (!$force) {
            $cached = get_transient(self::PROBE_TRANSIENT);
            if ($cached === '1' || $cached === '0') {
                return $cached === '1';
            }
        }

        MediaStorage::ensureBaseDir();
        // Không bắt đầu bằng dấu chấm vì nginx thường mặc định chặn dotfile nhưng vẫn lộ file thường (.webp/.zip).
        $probeName = 'gp-probe-' . bin2hex(random_bytes(8)) . '.txt';
        $probePath = MediaStorage::baseDir() . DIRECTORY_SEPARATOR . $probeName;
        $exposed   = false;

        try {
            if (@file_put_contents($probePath, 'giapha-probe') !== false) {
                $uploads  = wp_upload_dir();
                $probeUrl = rtrim((string) $uploads['baseurl'], '/') . '/' . MediaStorage::BASE_SUBDIR . '/' . $probeName;
                $res      = wp_remote_head($probeUrl, [
                    'timeout'     => 3,
                    'redirection' => 0,
                    'sslverify'   => false,
                ]);
                if (!is_wp_error($res)) {
                    $code    = (int) wp_remote_retrieve_response_code($res);
                    $exposed = ($code === 200);
                }
            }
        } finally {
            if (is_file($probePath)) {
                wp_delete_file($probePath);
            }
        }

        set_transient(self::PROBE_TRANSIENT, $exposed ? '1' : '0', 5 * MINUTE_IN_SECONDS);
        return $exposed;
    }

    /**
     * Chạy sao lưu JSON -> ZIP và áp dụng chính sách dọn bản cũ.
     *
     * @return array{filename: string, size: int, created_at: string, pruned: int}|WP_Error
     */
    public static function runDailyBackup()
    {
        if (!class_exists(ZipArchive::class)) {
            $err = __('Máy chủ chưa bật tiện ích ZipArchive để nén bản sao lưu.', 'laca');
            self::saveStatus(false, null, 0, $err);
            return new WP_Error('giapha_backup_no_zip', $err, ['status' => 500]);
        }

        if (!self::ensureDir()) {
            $err = __('Không thể tạo thư mục lưu bản sao lưu.', 'laca');
            self::saveStatus(false, null, 0, $err);
            return new WP_Error('giapha_backup_dir', $err, ['status' => 500]);
        }

        $payload = DataTransferService::exportJson(null);
        $json    = wp_json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        if (!is_string($json) || $json === '') {
            $err = __('Không thể xuất dữ liệu JSON sao lưu.', 'laca');
            self::saveStatus(false, null, 0, $err);
            return new WP_Error('giapha_backup_json', $err, ['status' => 500]);
        }

        $tz       = DeathAnniversaryService::vnTimeZone();
        $nowVn    = new \DateTimeImmutable('now', $tz);
        $suffix   = wp_generate_password(24, false, false);
        $filename = 'gp-' . $nowVn->format('Ymd-Hi') . '-' . $suffix . '.zip';
        $absPath  = self::backupsDir() . DIRECTORY_SEPARATOR . $filename;

        $zip = new ZipArchive();
        if ($zip->open($absPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            $err = __('Không thể mở tệp zip sao lưu để ghi.', 'laca');
            self::saveStatus(false, null, 0, $err);
            return new WP_Error('giapha_backup_zip', $err, ['status' => 500]);
        }

        $zip->addFromString('giapha-backup.json', $json);
        $zip->close();

        $size   = is_file($absPath) ? (int) filesize($absPath) : 0;
        $pruned = self::pruneOldBackups();
        self::saveStatus(true, $filename, $size, null);

        return [
            'filename'   => $filename,
            'size'       => $size,
            'created_at' => gmdate('Y-m-d\TH:i:s\Z'),
            'pruned'     => $pruned,
        ];
    }

    /**
     * Liệt kê các bản sao lưu + trạng thái lần chạy gần nhất + cảnh báo nếu > 48h hoặc thư mục riêng tư bị lộ.
     *
     * @return array{items: array<int, array{filename: string, size: int, created_at: string}>, last_status: array<string, mixed>, stale_warning: bool, private_dir_exposed: bool, outside_web_root: bool}
     */
    public static function listBackups(): array
    {
        $dir   = self::backupsDir();
        $items = [];

        if (is_dir($dir)) {
            $files = scandir($dir);
            if (is_array($files)) {
                foreach ($files as $f) {
                    if (!preg_match(self::BACKUP_FILENAME_REGEX, $f)) {
                        continue;
                    }
                    $abs = $dir . DIRECTORY_SEPARATOR . $f;
                    if (!is_file($abs)) {
                        continue;
                    }
                    $mtime   = (int) filemtime($abs);
                    $items[] = [
                        'filename'   => $f,
                        'size'       => (int) filesize($abs),
                        'created_at' => gmdate('Y-m-d\TH:i:s\Z', $mtime ?: time()),
                        '_mtime'     => $mtime,
                    ];
                }
            }
        }

        usort($items, static fn(array $a, array $b): int => $b['_mtime'] <=> $a['_mtime']);
        $clean = array_map(static function (array $it): array {
            unset($it['_mtime']);
            return $it;
        }, $items);

        $status = get_option(self::STATUS_OPTION, []);
        if (!is_array($status)) {
            $status = [];
        }

        $latestMtime  = $items !== [] ? (int) $items[0]['_mtime'] : 0;
        $staleWarning = ($latestMtime === 0) || ((time() - $latestMtime) > 48 * HOUR_IN_SECONDS);

        return [
            'items'               => $clean,
            'last_status'         => [
                'ok'          => !empty($status['ok']),
                'last_run_at' => isset($status['last_run_at']) ? (string) $status['last_run_at'] : null,
                'filename'    => isset($status['filename']) ? (string) $status['filename'] : null,
                'size'        => isset($status['size']) ? (int) $status['size'] : 0,
                'error'       => isset($status['error']) ? (string) $status['error'] : null,
            ],
            'stale_warning'       => $staleWarning,
            'private_dir_exposed' => self::checkPrivateDirExposed(),
            'outside_web_root'    => self::isOutsideWebRoot(),
        ];
    }

    /**
     * Trả về đường dẫn tuyệt đối an toàn của 1 bản sao lưu theo tên tệp hợp lệ.
     */
    public static function resolveSafePath(string $filename): ?string
    {
        $clean = basename(trim($filename));
        if (!preg_match(self::BACKUP_FILENAME_REGEX, $clean)) {
            return null;
        }
        $realDir = realpath(self::backupsDir());
        if ($realDir === false) {
            return null;
        }
        $realFile = realpath($realDir . DIRECTORY_SEPARATOR . $clean);
        if ($realFile === false || strpos($realFile, $realDir . DIRECTORY_SEPARATOR) !== 0 || !is_file($realFile)) {
            return null;
        }
        return $realFile;
    }

    /**
     * Giữ 14 bản gần nhất + bản đầu mỗi tháng trong 12 tháng gần đây; xoá các bản cũ hơn.
     */
    private static function pruneOldBackups(): int
    {
        $dir = self::backupsDir();
        if (!is_dir($dir)) {
            return 0;
        }

        $entries = [];
        foreach (scandir($dir) ?: [] as $f) {
            if (!preg_match(self::BACKUP_FILENAME_REGEX, $f, $m)) {
                continue;
            }
            $abs = $dir . DIRECTORY_SEPARATOR . $f;
            if (!is_file($abs)) {
                continue;
            }
            $entries[] = [
                'file'  => $f,
                'abs'   => $abs,
                'ym'    => $m[1] . '-' . $m[2],
                'stamp' => $m[1] . $m[2] . $m[3] . $m[4],
            ];
        }

        usort($entries, static fn(array $a, array $b): int => strcmp($b['stamp'], $a['stamp']));

        $keep = [];
        foreach (array_slice($entries, 0, self::DAILY_KEEP) as $e) {
            $keep[$e['file']] = true;
        }

        $byMonth = [];
        foreach ($entries as $e) {
            $ym = $e['ym'];
            if (!isset($byMonth[$ym]) || strcmp($e['stamp'], $byMonth[$ym]['stamp']) < 0) {
                $byMonth[$ym] = $e;
            }
        }
        krsort($byMonth);
        foreach (array_slice($byMonth, 0, self::MONTHLY_KEEP, true) as $e) {
            $keep[$e['file']] = true;
        }

        $pruned = 0;
        foreach ($entries as $e) {
            if (!isset($keep[$e['file']])) {
                wp_delete_file($e['abs']);
                $pruned++;
            }
        }
        return $pruned;
    }

    private static function saveStatus(bool $ok, ?string $filename, int $size, ?string $error): void
    {
        update_option(self::STATUS_OPTION, [
            'ok'          => $ok,
            'last_run_at' => gmdate('Y-m-d\TH:i:s\Z'),
            'filename'    => $filename,
            'size'        => $size,
            'error'       => $error,
        ], false);
    }
}
