<?php
/**
 * Quản lý và đồng bộ danh mục Đơn vị hành chính Việt Nam (GP-11 F):
 * - Bản gói sẵn trong theme (`resources/data/dvhc/`) làm nguồn dự phòng mặc định.
 * - Bản đồng bộ hằng tháng từ `provinces.open-api.vn` (v1 3 cấp cũ, v2 2 cấp mới)
 *   lưu dạng JSON tách theo tỉnh trong `wp-content/uploads/giapha-dvhc/`.
 * - Chỉ thay bản cũ khi dữ liệu mới vượt qua toàn bộ kiểm tra tính hợp lệ
 *   (đủ số tỉnh, lệch <= 5% số xã so với bản trước, không rỗng). Lỗi mạng/timeout
 *   (10 giây) giữ nguyên bản đang dùng và ghi trạng thái lỗi để quản trị xem.
 * - Chỉ tải danh mục công khai; KHÔNG gửi bất kỳ thông tin thành viên nào ra ngoài.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class DvhcSyncService
{
    public const API_V1_URL          = 'https://provinces.open-api.vn/api/v1/?depth=3';
    public const API_V2_URL          = 'https://provinces.open-api.vn/api/v2/?depth=2';
    public const OPTION_STATUS       = 'giapha_dvhc_sync_status';
    public const HTTP_TIMEOUT        = 10;
    public const MAX_WARD_DRIFT_PCT  = 0.05;
    public const UPLOAD_SUBDIR       = 'giapha-dvhc';

    /** @var array<string, mixed> */
    private static array $memo = [];

    public static function flushCache(): void
    {
        self::$memo = [];
    }

    public static function bundledDir(): string
    {
        return dirname(rtrim(get_stylesheet_directory(), '/\\'))
            . DIRECTORY_SEPARATOR . 'resources'
            . DIRECTORY_SEPARATOR . 'data'
            . DIRECTORY_SEPARATOR . 'dvhc';
    }

    public static function syncedDir(): string
    {
        $uploads = wp_upload_dir();
        return rtrim((string) $uploads['basedir'], '/\\') . DIRECTORY_SEPARATOR . self::UPLOAD_SUBDIR;
    }

    /**
     * Trả về thư mục danh mục đang dùng: bản đồng bộ hợp lệ -> bản gói sẵn trong theme.
     *
     * @return array{dir: string, source: 'synced'|'bundled', meta: array<string, mixed>}
     */
    public static function resolveActiveCatalog(): array
    {
        if (isset(self::$memo['active_catalog'])) {
            return self::$memo['active_catalog'];
        }

        $synced = self::syncedDir();
        $sMeta  = self::readJsonFile($synced . DIRECTORY_SEPARATOR . 'meta.json');
        if (
            is_array($sMeta)
            && !empty($sMeta['new_provinces'])
            && (int) $sMeta['new_provinces'] >= 30
            && (int) ($sMeta['new_wards'] ?? 0) >= 2500
            && file_exists($synced . DIRECTORY_SEPARATOR . 'new' . DIRECTORY_SEPARATOR . 'provinces.json')
            && file_exists($synced . DIRECTORY_SEPARATOR . 'old' . DIRECTORY_SEPARATOR . 'provinces.json')
        ) {
            self::$memo['active_catalog'] = [
                'dir'    => $synced,
                'source' => 'synced',
                'meta'   => $sMeta,
            ];
            return self::$memo['active_catalog'];
        }

        $bundled = self::bundledDir();
        $bMeta   = self::readJsonFile($bundled . DIRECTORY_SEPARATOR . 'meta.json');
        self::$memo['active_catalog'] = [
            'dir'    => $bundled,
            'source' => 'bundled',
            'meta'   => is_array($bMeta) ? $bMeta : [],
        ];
        return self::$memo['active_catalog'];
    }

    /**
     * Trạng thái đồng bộ + thông tin bộ dữ liệu đang dùng (cho trang Cài đặt).
     *
     * @return array<string, mixed>
     */
    public static function getStatus(): array
    {
        $active = self::resolveActiveCatalog();
        $status = get_option(self::OPTION_STATUS, []);
        if (!is_array($status)) {
            $status = [];
        }

        $meta = $active['meta'];
        return [
            'active_source'   => $active['source'],
            'source_label'    => (string) ($meta['source'] ?? 'provinces.open-api.vn'),
            'converter_source' => (string) ($meta['converter_source'] ?? 'tranngocminhhieu/vietnamadminunits (MIT)'),
            'updated_at'      => (string) ($meta['updated_at'] ?? ''),
            'new_provinces'   => (int) ($meta['new_provinces'] ?? 0),
            'new_wards'       => (int) ($meta['new_wards'] ?? 0),
            'old_provinces'   => (int) ($meta['old_provinces'] ?? 0),
            'old_districts'   => (int) ($meta['old_districts'] ?? 0),
            'old_wards'       => (int) ($meta['old_wards'] ?? 0),
            'last_checked_at' => isset($status['last_checked_at']) ? (string) $status['last_checked_at'] : null,
            'last_success_at' => isset($status['last_success_at']) ? (string) $status['last_success_at'] : null,
            'last_error_at'   => isset($status['last_error_at']) ? (string) $status['last_error_at'] : null,
            'last_error'      => isset($status['last_error']) ? (string) $status['last_error'] : null,
        ];
    }

    /**
     * Danh sách tỉnh mới (34) + tỉnh cũ (63) + trạng thái (payload gọn ~6 KB).
     *
     * @return array<string, mixed>
     */
    public static function getIndex(): array
    {
        $active  = self::resolveActiveCatalog();
        $dir     = $active['dir'];
        $newProv = self::readJsonFile($dir . '/new/provinces.json');
        $oldProv = self::readJsonFile($dir . '/old/provinces.json');

        return [
            'status'        => self::getStatus(),
            'new_provinces' => is_array($newProv) ? $newProv : [],
            'old_provinces' => is_array($oldProv) ? $oldProv : [],
        ];
    }

    /**
     * Danh sách xã/phường/đặc khu của 1 tỉnh mới (2 cấp) + gợi ý các xã cũ trước sáp nhập.
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function getNewProvince(string $provinceCode)
    {
        $code = self::normalizeCode($provinceCode);
        if ($code === '') {
            return Validator::invalid('code', __('Mã tỉnh/thành không hợp lệ.', 'laca'));
        }

        $active = self::resolveActiveCatalog();
        $dir    = $active['dir'];
        $wards  = self::readJsonFile($dir . "/new/p/{$code}.json");
        if (!is_array($wards)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tỉnh/thành này trong danh mục mới.', 'laca'), ['status' => 404]);
        }

        $provMap  = self::getNewProvinceMap();
        $newToOld = self::getConverterNewToOld();
        $legacies = [];

        foreach ($wards as $w) {
            $wCode = (string) ($w['c'] ?? '');
            if ($wCode === '' || empty($newToOld[$wCode])) {
                continue;
            }
            $items = [];
            foreach ($newToOld[$wCode] as $oldWCode) {
                $resolved = self::lookupOldWard((string) $oldWCode);
                if ($resolved !== null) {
                    $items[] = $resolved;
                }
            }
            if ($items !== []) {
                $legacies[$wCode] = $items;
            }
        }

        return [
            'province'           => ['c' => $code, 'n' => $provMap[$code] ?? ''],
            'wards'              => $wards,
            'legacy_by_new_ward' => $legacies,
        ];
    }

    /**
     * Danh sách quận/huyện và xã/phường/thị trấn của 1 tỉnh cũ (3 cấp)
     * + bảng chuyển đổi sang xã/phường mới tương ứng (tên mới lấy động theo danh mục đang dùng).
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function getOldProvince(string $provinceCode)
    {
        $code = self::normalizeCode($provinceCode);
        if ($code === '') {
            return Validator::invalid('code', __('Mã tỉnh/thành cũ không hợp lệ.', 'laca'));
        }

        $active    = self::resolveActiveCatalog();
        $dir       = $active['dir'];
        $districts = self::readJsonFile($dir . "/old/p/{$code}.json");
        if (!is_array($districts)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tỉnh/thành này trong danh mục cũ.', 'laca'), ['status' => 404]);
        }

        $provMap  = self::getOldProvinceMap();
        $oldToNew = self::getConverterOldToNew();
        $targets  = [];

        foreach ($districts as $d) {
            foreach (($d['w'] ?? []) as $w) {
                $wCode = (string) ($w['c'] ?? '');
                if ($wCode === '' || empty($oldToNew[$wCode])) {
                    continue;
                }
                $resolvedTargets = [];
                foreach ($oldToNew[$wCode] as $newWCode) {
                    $info = self::lookupNewWard((string) $newWCode);
                    if ($info !== null) {
                        $resolvedTargets[] = $info;
                    }
                }
                if ($resolvedTargets !== []) {
                    $targets[$wCode] = $resolvedTargets;
                }
            }
        }

        return [
            'province'            => ['c' => $code, 'n' => $provMap[$code] ?? ''],
            'districts'           => $districts,
            'targets_by_old_ward' => $targets,
        ];
    }

    /**
     * Giải mã ngược `residence_old_ward_code` và `residence_new_ward_code` về đủ cấp trên & tên mới nhất.
     *
     * @return array{old: ?array<string, mixed>, new: ?array<string, mixed>}
     */
    public static function resolveCodes(?string $oldWardCode, ?string $newWardCode): array
    {
        $oldClean = self::normalizeCode((string) ($oldWardCode ?? ''));
        $newClean = self::normalizeCode((string) ($newWardCode ?? ''));

        $oldInfo = null;
        if ($oldClean !== '') {
            $oldInfo = self::lookupOldWard($oldClean);
            if ($oldInfo !== null) {
                $oldToNew = self::getConverterOldToNew();
                $targets  = [];
                foreach ($oldToNew[$oldClean] ?? [] as $nc) {
                    $t = self::lookupNewWard((string) $nc);
                    if ($t !== null) {
                        $targets[] = $t;
                    }
                }
                $oldInfo['targets'] = $targets;
            }
        }

        $newInfo = null;
        if ($newClean !== '') {
            $newInfo = self::lookupNewWard($newClean);
            if ($newInfo !== null) {
                $newToOld = self::getConverterNewToOld();
                $legacies = [];
                foreach ($newToOld[$newClean] ?? [] as $oc) {
                    $l = self::lookupOldWard((string) $oc);
                    if ($l !== null) {
                        $legacies[] = $l;
                    }
                }
                $newInfo['legacies'] = $legacies;
            }
        }

        return [
            'old' => $oldInfo,
            'new' => $newInfo,
        ];
    }

    /**
     * Đồng bộ danh mục từ provinces.open-api.vn (chạy từ WP-Cron hằng tháng hoặc nút "Cập nhật ngay").
     *
     * @param callable|null $httpGet Tuỳ chọn cho unit test: fn(string $url): array|WP_Error
     * @return array<string, mixed>|WP_Error
     */
    public static function syncNow(?callable $httpGet = null)
    {
        $nowIso = wp_date('c');
        $status = get_option(self::OPTION_STATUS, []);
        if (!is_array($status)) {
            $status = [];
        }
        $status['last_checked_at'] = $nowIso;

        $fetcher = $httpGet ?? static function (string $url) {
            return wp_remote_get($url, [
                'timeout'    => self::HTTP_TIMEOUT,
                'user-agent' => 'GiaPhaHoHa/1.0 (+https://provinces.open-api.vn)',
                'headers'    => ['Accept' => 'application/json'],
            ]);
        };

        $v2Data = self::fetchJsonArray($fetcher, self::API_V2_URL, 'v2');
        if ($v2Data instanceof WP_Error) {
            return self::recordSyncError($status, $nowIso, $v2Data->get_error_message());
        }

        $v1Data = self::fetchJsonArray($fetcher, self::API_V1_URL, 'v1');
        if ($v1Data instanceof WP_Error) {
            return self::recordSyncError($status, $nowIso, $v1Data->get_error_message());
        }

        $active   = self::resolveActiveCatalog();
        $prevMeta = $active['meta'];

        $parsed = self::validateAndNormalize($v1Data, $v2Data, $prevMeta);
        if ($parsed instanceof WP_Error) {
            return self::recordSyncError($status, $nowIso, $parsed->get_error_message());
        }

        $targetDir = self::syncedDir();
        $existingSyncedMeta = self::readJsonFile($targetDir . '/meta.json');
        if (
            is_array($existingSyncedMeta)
            && !empty($existingSyncedMeta['content_hash'])
            && hash_equals((string) $existingSyncedMeta['content_hash'], (string) $parsed['meta']['content_hash'])
        ) {
            // Dữ liệu không đổi: không ghi đè lại file, chỉ cập nhật thời điểm kiểm tra thành công
            $status['last_success_at'] = $nowIso;
            $status['last_error']      = null;
            $status['last_error_at']   = null;
            update_option(self::OPTION_STATUS, $status, false);

            return [
                'ok'        => true,
                'unchanged' => true,
                'status'    => self::getStatus(),
            ];
        }

        $writeRes = self::writeCatalogAtomically($targetDir, $parsed, $nowIso);
        if ($writeRes instanceof WP_Error) {
            return self::recordSyncError($status, $nowIso, $writeRes->get_error_message());
        }

        self::flushCache();
        $status['last_success_at'] = $nowIso;
        $status['last_error']      = null;
        $status['last_error_at']   = null;
        update_option(self::OPTION_STATUS, $status, false);

        return [
            'ok'        => true,
            'unchanged' => false,
            'status'    => self::getStatus(),
        ];
    }

    /**
     * Kiểm tra nghiêm ngặt dữ liệu v1 (63 tỉnh) và v2 (34 tỉnh) trước khi chấp nhận.
     *
     * @param array<int, mixed>    $v1Raw
     * @param array<int, mixed>    $v2Raw
     * @param array<string, mixed> $prevMeta
     * @return array<string, mixed>|WP_Error
     */
    public static function validateAndNormalize(array $v1Raw, array $v2Raw, array $prevMeta = [])
    {
        if ($v2Raw === [] || $v1Raw === []) {
            return new WP_Error('dvhc_empty', __('Dữ liệu danh mục từ API bị rỗng.', 'laca'), ['status' => 502]);
        }

        // 1. Chuẩn hoá v2 (mới 2 cấp)
        $newProvinces  = [];
        $newByProv     = [];
        $newWardToProv = [];
        $newWardCount  = 0;

        foreach ($v2Raw as $p) {
            if (!is_array($p)) {
                return new WP_Error('dvhc_invalid', __('Cấu trúc tỉnh/thành mới không hợp lệ.', 'laca'), ['status' => 502]);
            }
            $pCode = self::normalizeCode((string) ($p['code'] ?? ''));
            $pName = trim((string) ($p['name'] ?? ''));
            $wards = $p['wards'] ?? null;
            if ($pCode === '' || $pName === '' || !is_array($wards) || $wards === []) {
                return new WP_Error('dvhc_invalid', __('Thiếu mã/tên tỉnh hoặc danh sách xã mới.', 'laca'), ['status' => 502]);
            }
            $newProvinces[] = ['c' => $pCode, 'n' => $pName];
            $wList = [];
            foreach ($wards as $w) {
                if (!is_array($w)) {
                    return new WP_Error('dvhc_invalid', __('Cấu trúc xã/phường mới không hợp lệ.', 'laca'), ['status' => 502]);
                }
                $wCode = self::normalizeCode((string) ($w['code'] ?? ''));
                $wName = trim((string) ($w['name'] ?? ''));
                if ($wCode === '' || $wName === '') {
                    return new WP_Error('dvhc_invalid', __('Xã/phường mới bị thiếu mã hoặc tên.', 'laca'), ['status' => 502]);
                }
                $wList[]                = ['c' => $wCode, 'n' => $wName];
                $newWardToProv[$wCode]  = $pCode;
                $newWardCount++;
            }
            $newByProv[$pCode] = $wList;
        }

        $newProvCount = count($newProvinces);
        if ($newProvCount !== 34) {
            return new WP_Error(
                'dvhc_count_mismatch',
                sprintf(
                    /* translators: %d: actual province count */
                    __('Số tỉnh/thành mới không hợp lệ (nhận %d, kỳ vọng 34). Giữ nguyên bản đang dùng.', 'laca'),
                    $newProvCount
                ),
                ['status' => 502]
            );
        }

        $prevNewWards = (int) ($prevMeta['new_wards'] ?? 0);
        if ($newWardCount < 2500) {
            return new WP_Error(
                'dvhc_ward_count_low',
                sprintf(
                    /* translators: %d: actual new ward count */
                    __('Số xã/phường mới quá thấp (%d). Giữ nguyên bản đang dùng.', 'laca'),
                    $newWardCount
                ),
                ['status' => 502]
            );
        }
        if ($prevNewWards > 0) {
            $drift = abs($newWardCount - $prevNewWards) / $prevNewWards;
            if ($drift > self::MAX_WARD_DRIFT_PCT) {
                return new WP_Error(
                    'dvhc_ward_drift',
                    sprintf(
                        /* translators: 1: new count, 2: old count */
                        __('Số xã/phường mới lệch quá 5%% so với bản trước (%1$d so với %2$d). Không tự động áp dụng để đảm bảo an toàn.', 'laca'),
                        $newWardCount,
                        $prevNewWards
                    ),
                    ['status' => 502]
                );
            }
        }

        // 2. Chuẩn hoá v1 (cũ 3 cấp)
        $oldProvinces  = [];
        $oldByProv     = [];
        $oldWardToProv = [];
        $oldDistCount  = 0;
        $oldWardCount  = 0;

        foreach ($v1Raw as $p) {
            if (!is_array($p)) {
                return new WP_Error('dvhc_invalid', __('Cấu trúc tỉnh/thành cũ không hợp lệ.', 'laca'), ['status' => 502]);
            }
            $pCode = self::normalizeCode((string) ($p['code'] ?? ''));
            $pName = trim((string) ($p['name'] ?? ''));
            $dists = $p['districts'] ?? null;
            if ($pCode === '' || $pName === '' || !is_array($dists) || $dists === []) {
                return new WP_Error('dvhc_invalid', __('Thiếu mã/tên tỉnh hoặc quận/huyện cũ.', 'laca'), ['status' => 502]);
            }
            $oldProvinces[] = ['c' => $pCode, 'n' => $pName];
            $dList = [];
            foreach ($dists as $d) {
                if (!is_array($d)) {
                    return new WP_Error('dvhc_invalid', __('Cấu trúc quận/huyện cũ không hợp lệ.', 'laca'), ['status' => 502]);
                }
                $dCode = self::normalizeCode((string) ($d['code'] ?? ''));
                $dName = trim((string) ($d['name'] ?? ''));
                $wards = is_array($d['wards'] ?? null) ? $d['wards'] : [];
                if ($dCode === '' || $dName === '') {
                    return new WP_Error('dvhc_invalid', __('Quận/huyện cũ bị thiếu mã hoặc tên.', 'laca'), ['status' => 502]);
                }
                $oldDistCount++;
                $wList = [];
                foreach ($wards as $w) {
                    if (!is_array($w)) {
                        continue;
                    }
                    $wCode = self::normalizeCode((string) ($w['code'] ?? ''));
                    $wName = trim((string) ($w['name'] ?? ''));
                    if ($wCode === '' || $wName === '') {
                        continue;
                    }
                    $wList[]               = ['c' => $wCode, 'n' => $wName];
                    $oldWardToProv[$wCode] = $pCode;
                    $oldWardCount++;
                }
                $dList[] = ['c' => $dCode, 'n' => $dName, 'w' => $wList];
            }
            $oldByProv[$pCode] = $dList;
        }

        if (count($oldProvinces) !== 63 || $oldWardCount < 9000) {
            return new WP_Error(
                'dvhc_old_mismatch',
                sprintf(
                    /* translators: 1: old provinces count, 2: old wards count */
                    __('Danh mục hành chính cũ không đạt ngưỡng (%1$d tỉnh, %2$d xã). Giữ nguyên bản đang dùng.', 'laca'),
                    count($oldProvinces),
                    $oldWardCount
                ),
                ['status' => 502]
            );
        }

        $prevOldWards = (int) ($prevMeta['old_wards'] ?? 0);
        if ($prevOldWards > 0) {
            $oldDrift = abs($oldWardCount - $prevOldWards) / $prevOldWards;
            if ($oldDrift > self::MAX_WARD_DRIFT_PCT) {
                return new WP_Error(
                    'dvhc_old_drift',
                    sprintf(
                        /* translators: 1: new old-ward count, 2: prev old-ward count */
                        __('Số xã cũ lệch quá 5%% so với bản trước (%1$d so với %2$d). Không áp dụng.', 'laca'),
                        $oldWardCount,
                        $prevOldWards
                    ),
                    ['status' => 502]
                );
            }
        }

        $hash = hash(
            'sha256',
            wp_json_encode($newProvinces)
            . wp_json_encode($newWardToProv)
            . wp_json_encode($oldProvinces)
            . wp_json_encode($oldWardToProv)
        );

        return [
            'new_provinces'   => $newProvinces,
            'new_by_province' => $newByProv,
            'new_ward_to_p'   => $newWardToProv,
            'old_provinces'   => $oldProvinces,
            'old_by_province' => $oldByProv,
            'old_ward_to_p'   => $oldWardToProv,
            'meta'            => [
                'schema_version'   => 1,
                'source'           => 'provinces.open-api.vn',
                'converter_source' => 'tranngocminhhieu/vietnamadminunits (MIT)',
                'content_hash'     => $hash,
                'new_provinces'    => $newProvCount,
                'new_wards'        => $newWardCount,
                'old_provinces'    => count($oldProvinces),
                'old_districts'    => $oldDistCount,
                'old_wards'        => $oldWardCount,
            ],
        ];
    }

    /**
     * @param callable $fetcher
     * @return array<int, mixed>|WP_Error
     */
    private static function fetchJsonArray(callable $fetcher, string $url, string $label)
    {
        $res = $fetcher($url);
        if ($res instanceof WP_Error) {
            return new WP_Error(
                'dvhc_http_error',
                sprintf(
                    /* translators: 1: api version label, 2: error message */
                    __('Lỗi kết nối API địa giới (%1$s): %2$s', 'laca'),
                    $label,
                    $res->get_error_message()
                ),
                ['status' => 502]
            );
        }

        $code = (int) wp_remote_retrieve_response_code($res);
        if ($code < 200 || $code >= 300) {
            return new WP_Error(
                'dvhc_http_status',
                sprintf(
                    /* translators: 1: api version label, 2: HTTP status code */
                    __('API địa giới (%1$s) phản hồi mã HTTP %2$d.', 'laca'),
                    $label,
                    $code
                ),
                ['status' => 502]
            );
        }

        $body = (string) wp_remote_retrieve_body($res);
        $decoded = json_decode($body, true);
        if (!is_array($decoded)) {
            return new WP_Error(
                'dvhc_bad_json',
                sprintf(
                    /* translators: %s: api version label */
                    __('Phản hồi API địa giới (%s) không phải JSON hợp lệ.', 'laca'),
                    $label
                ),
                ['status' => 502]
            );
        }

        return $decoded;
    }

    /**
     * Ghi danh mục sang thư mục tạm rồi thay thế an toàn, tránh hỏng dữ liệu giữa chừng.
     *
     * @param array<string, mixed> $parsed
     * @return true|WP_Error
     */
    private static function writeCatalogAtomically(string $targetDir, array $parsed, string $updatedAt)
    {
        $parent = dirname($targetDir);
        if (!is_dir($parent) && !wp_mkdir_p($parent)) {
            return new WP_Error('dvhc_io', __('Không tạo được thư mục lưu danh mục địa chỉ.', 'laca'), ['status' => 500]);
        }

        $stage = $targetDir . '-staging-' . bin2hex(random_bytes(4));
        if (
            !wp_mkdir_p($stage . '/new/p')
            || !wp_mkdir_p($stage . '/old/p')
        ) {
            self::removeDirRecursive($stage);
            return new WP_Error('dvhc_io', __('Không tạo được thư mục tạm để đồng bộ địa chỉ.', 'laca'), ['status' => 500]);
        }

        $write = static function (string $path, $data): bool {
            $json = wp_json_encode($data, JSON_UNESCAPED_UNICODE);
            if (!is_string($json)) {
                return false;
            }
            return file_put_contents($path, $json, LOCK_EX) !== false;
        };

        $ok = $write($stage . '/new/provinces.json', $parsed['new_provinces'])
            && $write($stage . '/new/ward-to-province.json', $parsed['new_ward_to_p'])
            && $write($stage . '/old/provinces.json', $parsed['old_provinces'])
            && $write($stage . '/old/ward-to-province.json', $parsed['old_ward_to_p']);

        if ($ok) {
            foreach ($parsed['new_by_province'] as $pCode => $wards) {
                if (!$write($stage . "/new/p/{$pCode}.json", $wards)) {
                    $ok = false;
                    break;
                }
            }
        }
        if ($ok) {
            foreach ($parsed['old_by_province'] as $pCode => $districts) {
                if (!$write($stage . "/old/p/{$pCode}.json", $districts)) {
                    $ok = false;
                    break;
                }
            }
        }

        $meta = $parsed['meta'];
        $meta['updated_at'] = $updatedAt;
        if ($ok) {
            $ok = $write($stage . '/meta.json', $meta);
            file_put_contents($stage . '/index.php', "<?php\n// Silence is golden.\n");
        }

        if (!$ok) {
            self::removeDirRecursive($stage);
            return new WP_Error('dvhc_io', __('Ghi tệp danh mục địa chỉ thất bại. Giữ nguyên bản đang dùng.', 'laca'), ['status' => 500]);
        }

        $backupOld = $targetDir . '-old-' . bin2hex(random_bytes(4));
        $hadTarget = is_dir($targetDir);
        if ($hadTarget && !@rename($targetDir, $backupOld)) {
            self::removeDirRecursive($stage);
            return new WP_Error('dvhc_io', __('Không thể hoán đổi thư mục danh mục địa chỉ.', 'laca'), ['status' => 500]);
        }

        if (!@rename($stage, $targetDir)) {
            if ($hadTarget && is_dir($backupOld)) {
                @rename($backupOld, $targetDir);
            }
            self::removeDirRecursive($stage);
            return new WP_Error('dvhc_io', __('Hoán đổi danh mục địa chỉ mới thất bại; đã giữ nguyên bản cũ.', 'laca'), ['status' => 500]);
        }

        if ($hadTarget && is_dir($backupOld)) {
            self::removeDirRecursive($backupOld);
        }

        return true;
    }

    /**
     * @param array<string, mixed> $status
     */
    private static function recordSyncError(array $status, string $nowIso, string $message): WP_Error
    {
        $status['last_error_at'] = $nowIso;
        $status['last_error']    = $message;
        update_option(self::OPTION_STATUS, $status, false);
        return new WP_Error('dvhc_sync_failed', $message, ['status' => 502]);
    }

    /**
     * @return array{province_code: string, province_name: string, ward_code: string, ward_name: string}|null
     */
    private static function lookupNewWard(string $wardCode): ?array
    {
        $wCode = self::normalizeCode($wardCode);
        if ($wCode === '') {
            return null;
        }
        $idx = self::getNewWardToProvince();
        $pCode = $idx[$wCode] ?? null;
        if (!is_string($pCode) || $pCode === '') {
            return null;
        }
        $active = self::resolveActiveCatalog();
        $cacheKey = 'new_p_' . $pCode;
        if (!isset(self::$memo[$cacheKey])) {
            $wards = self::readJsonFile($active['dir'] . "/new/p/{$pCode}.json");
            $map   = [];
            if (is_array($wards)) {
                foreach ($wards as $w) {
                    if (isset($w['c'], $w['n'])) {
                        $map[(string) $w['c']] = (string) $w['n'];
                    }
                }
            }
            self::$memo[$cacheKey] = $map;
        }
        $wName = self::$memo[$cacheKey][$wCode] ?? null;
        if (!is_string($wName) || $wName === '') {
            return null;
        }
        $provMap = self::getNewProvinceMap();
        return [
            'province_code' => $pCode,
            'province_name' => $provMap[$pCode] ?? '',
            'ward_code'     => $wCode,
            'ward_name'     => $wName,
        ];
    }

    /**
     * @return array{province_code: string, province_name: string, district_code: string, district_name: string, ward_code: string, ward_name: string}|null
     */
    private static function lookupOldWard(string $wardCode): ?array
    {
        $wCode = self::normalizeCode($wardCode);
        if ($wCode === '') {
            return null;
        }
        $idx   = self::getOldWardToProvince();
        $pCode = $idx[$wCode] ?? null;
        if (!is_string($pCode) || $pCode === '') {
            return null;
        }
        $active   = self::resolveActiveCatalog();
        $cacheKey = 'old_p_' . $pCode;
        if (!isset(self::$memo[$cacheKey])) {
            $dists = self::readJsonFile($active['dir'] . "/old/p/{$pCode}.json");
            $map   = [];
            if (is_array($dists)) {
                foreach ($dists as $d) {
                    $dCode = (string) ($d['c'] ?? '');
                    $dName = (string) ($d['n'] ?? '');
                    foreach (($d['w'] ?? []) as $w) {
                        if (isset($w['c'], $w['n'])) {
                            $map[(string) $w['c']] = [
                                'district_code' => $dCode,
                                'district_name' => $dName,
                                'ward_name'     => (string) $w['n'],
                            ];
                        }
                    }
                }
            }
            self::$memo[$cacheKey] = $map;
        }
        $entry = self::$memo[$cacheKey][$wCode] ?? null;
        if (!is_array($entry)) {
            return null;
        }
        $provMap = self::getOldProvinceMap();
        return [
            'province_code' => $pCode,
            'province_name' => $provMap[$pCode] ?? '',
            'district_code' => $entry['district_code'],
            'district_name' => $entry['district_name'],
            'ward_code'     => $wCode,
            'ward_name'     => $entry['ward_name'],
        ];
    }

    /** @return array<string, string> */
    private static function getNewProvinceMap(): array
    {
        if (!isset(self::$memo['new_prov_map'])) {
            $active = self::resolveActiveCatalog();
            $list   = self::readJsonFile($active['dir'] . '/new/provinces.json');
            $map    = [];
            if (is_array($list)) {
                foreach ($list as $p) {
                    if (isset($p['c'], $p['n'])) {
                        $map[(string) $p['c']] = (string) $p['n'];
                    }
                }
            }
            self::$memo['new_prov_map'] = $map;
        }
        return self::$memo['new_prov_map'];
    }

    /** @return array<string, string> */
    private static function getOldProvinceMap(): array
    {
        if (!isset(self::$memo['old_prov_map'])) {
            $active = self::resolveActiveCatalog();
            $list   = self::readJsonFile($active['dir'] . '/old/provinces.json');
            $map    = [];
            if (is_array($list)) {
                foreach ($list as $p) {
                    if (isset($p['c'], $p['n'])) {
                        $map[(string) $p['c']] = (string) $p['n'];
                    }
                }
            }
            self::$memo['old_prov_map'] = $map;
        }
        return self::$memo['old_prov_map'];
    }

    /** @return array<string, string> */
    private static function getNewWardToProvince(): array
    {
        if (!isset(self::$memo['new_w2p'])) {
            $active = self::resolveActiveCatalog();
            $data   = self::readJsonFile($active['dir'] . '/new/ward-to-province.json');
            self::$memo['new_w2p'] = is_array($data) ? $data : [];
        }
        return self::$memo['new_w2p'];
    }

    /** @return array<string, string> */
    private static function getOldWardToProvince(): array
    {
        if (!isset(self::$memo['old_w2p'])) {
            $active = self::resolveActiveCatalog();
            $data   = self::readJsonFile($active['dir'] . '/old/ward-to-province.json');
            self::$memo['old_w2p'] = is_array($data) ? $data : [];
        }
        return self::$memo['old_w2p'];
    }

    /** @return array<string, string[]> */
    private static function getConverterOldToNew(): array
    {
        if (!isset(self::$memo['conv_old_to_new'])) {
            $data = self::readJsonFile(self::bundledDir() . '/convert/old-to-new.json');
            self::$memo['conv_old_to_new'] = is_array($data) ? $data : [];
        }
        return self::$memo['conv_old_to_new'];
    }

    /** @return array<string, string[]> */
    private static function getConverterNewToOld(): array
    {
        if (!isset(self::$memo['conv_new_to_old'])) {
            $data = self::readJsonFile(self::bundledDir() . '/convert/new-to-old.json');
            self::$memo['conv_new_to_old'] = is_array($data) ? $data : [];
        }
        return self::$memo['conv_new_to_old'];
    }

    private static function normalizeCode(string $raw): string
    {
        $clean = trim($raw);
        if ($clean === '' || !preg_match('/^[0-9]{1,10}$/', $clean)) {
            return '';
        }
        // Giữ nguyên số nguyên không số 0 đầu (khớp mã số nguyên provinces.open-api.vn)
        return (string) ((int) $clean);
    }

    /**
     * @return mixed
     */
    private static function readJsonFile(string $path)
    {
        if (!is_file($path) || !is_readable($path)) {
            return null;
        }
        $raw = file_get_contents($path);
        if (!is_string($raw) || $raw === '') {
            return null;
        }
        return json_decode($raw, true);
    }

    private static function removeDirRecursive(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }
        $items = scandir($dir);
        if (!is_array($items)) {
            return;
        }
        foreach ($items as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            $path = $dir . DIRECTORY_SEPARATOR . $item;
            if (is_dir($path)) {
                self::removeDirRecursive($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }
}
