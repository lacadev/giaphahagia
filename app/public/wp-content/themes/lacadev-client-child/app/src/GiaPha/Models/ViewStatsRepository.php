<?php
/**
 * Quản lý lượt xem công khai cho gia phả, từng album ảnh và từng thành viên (GP-19).
 *
 * - Mỗi thiết bị (IP hash + User-Agent) chỉ tính 1 lần/ngày cho mỗi đối tượng qua bảng wp_gp_view_dedupe.
 * - Tổng hợp theo ngày trong bảng wp_gp_view_stats; không lưu IP hay hash định danh trong phản hồi API.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Models;

use App\GiaPha\Database\Schema;
use App\GiaPha\Security\GuestGuard;

if (!defined('ABSPATH')) {
    exit;
}

final class ViewStatsRepository
{
    public const TYPES = ['site', 'album', 'person'];

    /** Một IP tối đa 5 máy (UA khác nhau) được tính cho cùng 1 đối tượng trong 1 ngày (GP-19b). */
    public const MAX_DEVICES_PER_IP_OBJECT_DAY = 5;

    /** Một IP tối đa 300 lượt được tính mỗi ngày, cộng mọi đối tượng (GP-19b). */
    public const MAX_VIEWS_PER_IP_DAY = 300;

    /**
     * Ghi nhận 1 lượt xem nếu máy này chưa được tính hôm nay và IP chưa vượt trần ngày.
     * Trả true khi tăng lượt xem, false khi trùng trong ngày, vượt trần hoặc loại không hợp lệ.
     */
    public static function recordIfNew(
        string $type,
        string $id = '',
        ?string $dateOverride = null,
        ?string $uaOverride = null
    ): bool {
        if (!in_array($type, self::TYPES, true)) {
            return false;
        }

        $objectId = $type === 'site' ? '' : trim($id);
        $date     = ($dateOverride !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateOverride) === 1)
            ? $dateOverride
            : wp_date('Y-m-d');
        $ua       = $uaOverride !== null
            ? $uaOverride
            : (isset($_SERVER['HTTP_USER_AGENT']) && is_string($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '');

        $ipHash = GuestGuard::getIpHash();
        $ipKey  = substr($ipHash, 0, 24);
        $objKey = substr(hash('sha256', $type . '|' . $objectId), 0, 24);
        $hash   = hash(
            'sha256',
            $ipHash . '|' . substr($ua, 0, 255) . '|' . $type . '|' . $objectId . '|' . $date
        );

        global $wpdb;
        $dedupeTable = Schema::viewDedupeTable();
        $statsTable  = Schema::viewStatsTable();

        // 1. Trùng hash trong ngày -> dừng ngay bằng 1 query SELECT, không kiểm trần và không ghi dedupe.
        $exists = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT 1 FROM {$dedupeTable} WHERE hash = %s LIMIT 1",
                $hash
            )
        );
        if ($exists !== null) {
            return false;
        }

        // 2. Kiểm trần theo IP trong 1 query: <= 5 máy/đối tượng/ngày và <= 300 lượt/IP/ngày.
        $caps = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT COUNT(*) AS day_total, COALESCE(SUM(obj_key = %s), 0) AS obj_total
                 FROM {$dedupeTable}
                 WHERE ip_key = %s AND view_date = %s",
                $objKey,
                $ipKey,
                $date
            ),
            ARRAY_A
        );
        $dayTotal = is_array($caps) ? (int) ($caps['day_total'] ?? 0) : 0;
        $objTotal = is_array($caps) ? (int) ($caps['obj_total'] ?? 0) : 0;
        if ($objTotal >= self::MAX_DEVICES_PER_IP_OBJECT_DAY || $dayTotal >= self::MAX_VIEWS_PER_IP_DAY) {
            return false;
        }

        // 3. Ghi dedupe an toàn với request song song (INSERT IGNORE).
        $wpdb->query(
            $wpdb->prepare(
                "INSERT IGNORE INTO {$dedupeTable} (hash, view_date, ip_key, obj_key)
                 VALUES (%s, %s, %s, %s)",
                $hash,
                $date,
                $ipKey,
                $objKey
            )
        );
        if ((int) $wpdb->rows_affected === 0) {
            return false;
        }

        // 4. Cộng dồn vào bảng thống kê theo ngày.
        $wpdb->query(
            $wpdb->prepare(
                "INSERT INTO {$statsTable} (object_type, object_id, view_date, views)
                 VALUES (%s, %s, %s, 1)
                 ON DUPLICATE KEY UPDATE views = views + 1",
                $type,
                $objectId,
                $date
            )
        );

        return true;
    }

    public static function getTotal(string $type, string $id = ''): int
    {
        if (!in_array($type, self::TYPES, true)) {
            return 0;
        }
        $objectId = $type === 'site' ? '' : trim($id);

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT COALESCE(SUM(views), 0) FROM {$statsTable} WHERE object_type = %s AND object_id = %s",
                $type,
                $objectId
            )
        );
    }

    public static function getToday(string $type, string $id = '', ?string $dateOverride = null): int
    {
        if (!in_array($type, self::TYPES, true)) {
            return 0;
        }
        $objectId = $type === 'site' ? '' : trim($id);
        $date     = ($dateOverride !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateOverride) === 1)
            ? $dateOverride
            : wp_date('Y-m-d');

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        return (int) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT COALESCE(views, 0) FROM {$statsTable} WHERE object_type = %s AND object_id = %s AND view_date = %s",
                $type,
                $objectId,
                $date
            )
        );
    }

    /**
     * Lấy tổng lượt xem cho nhiều đối tượng bằng đúng 1 câu truy vấn (không N+1).
     *
     * @param string[] $ids
     * @return array<string, int>
     */
    public static function getTotalsMap(string $type, array $ids): array
    {
        if (!in_array($type, self::TYPES, true)) {
            return [];
        }
        $cleanIds = array_values(array_unique(array_filter(
            array_map(static fn($v): string => is_string($v) ? trim($v) : '', $ids),
            static fn(string $v): bool => $v !== ''
        )));
        if ($cleanIds === []) {
            return [];
        }

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        $in         = implode(',', array_fill(0, count($cleanIds), '%s'));
        $rows       = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT object_id, SUM(views) AS total
                 FROM {$statsTable}
                 WHERE object_type = %s AND object_id IN ({$in})
                 GROUP BY object_id",
                $type,
                ...$cleanIds
            ),
            ARRAY_A
        );

        $map = [];
        if (is_array($rows)) {
            foreach ($rows as $row) {
                $oid = (string) ($row['object_id'] ?? '');
                if ($oid !== '') {
                    $map[$oid] = (int) ($row['total'] ?? 0);
                }
            }
        }
        return $map;
    }

    /**
     * Chuỗi lượt xem theo ngày (mặc định 30 ngày gần nhất, ngày không có dữ liệu = 0).
     *
     * @return array<int, array{date: string, views: int}>
     */
    public static function getDailySeries(
        string $type,
        string $id = '',
        int $days = 30,
        ?string $todayOverride = null
    ): array {
        if (!in_array($type, self::TYPES, true)) {
            return [];
        }
        $days     = max(1, min(365, $days));
        $objectId = $type === 'site' ? '' : trim($id);
        $tz       = wp_timezone();
        $endStr   = ($todayOverride !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $todayOverride) === 1)
            ? $todayOverride
            : wp_date('Y-m-d');

        $endDt   = \DateTimeImmutable::createFromFormat('!Y-m-d', $endStr, $tz) ?: new \DateTimeImmutable('today', $tz);
        $startDt = $endDt->modify('-' . ($days - 1) . ' days');

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        $rows       = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT view_date, views
                 FROM {$statsTable}
                 WHERE object_type = %s AND object_id = %s AND view_date >= %s AND view_date <= %s",
                $type,
                $objectId,
                $startDt->format('Y-m-d'),
                $endDt->format('Y-m-d')
            ),
            ARRAY_A
        );

        $byDate = [];
        if (is_array($rows)) {
            foreach ($rows as $row) {
                $d = (string) ($row['view_date'] ?? '');
                if ($d !== '') {
                    $byDate[$d] = (int) ($row['views'] ?? 0);
                }
            }
        }

        $series = [];
        for ($i = 0; $i < $days; $i++) {
            $d        = $startDt->modify("+{$i} days")->format('Y-m-d');
            $series[] = [
                'date'  => $d,
                'views' => $byDate[$d] ?? 0,
            ];
        }
        return $series;
    }

    /**
     * Danh sách top đối tượng được xem nhiều nhất (kèm tiêu đề/họ tên).
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getTop(string $type, int $limit = 10): array
    {
        $limit = max(1, min(50, $limit));
        global $wpdb;
        $statsTable = Schema::viewStatsTable();

        if ($type === 'album') {
            $albumsTable = Schema::galleryAlbumsTable();
            $rows        = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT s.object_id AS id, a.title, SUM(s.views) AS views
                     FROM {$statsTable} s
                     INNER JOIN {$albumsTable} a ON a.id = s.object_id AND a.status = %s
                     WHERE s.object_type = 'album'
                     GROUP BY s.object_id, a.title
                     HAVING SUM(s.views) > 0
                     ORDER BY views DESC, a.title ASC
                     LIMIT %d",
                    GalleryAlbumRepository::STATUS_APPROVED,
                    $limit
                ),
                ARRAY_A
            );
            if (!is_array($rows)) {
                return [];
            }
            return array_map(
                static fn(array $r): array => [
                    'id'    => (string) $r['id'],
                    'title' => (string) $r['title'],
                    'views' => (int) $r['views'],
                ],
                $rows
            );
        }

        if ($type === 'person') {
            // wp_gp_persons xoá cứng (không có cột deleted_at); INNER JOIN tự động loại người đã xoá.
            $personsTable = Schema::personsTable();
            $rows         = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT s.object_id AS id, p.full_name, p.generation, SUM(s.views) AS views
                     FROM {$statsTable} s
                     INNER JOIN {$personsTable} p ON p.id = s.object_id
                     WHERE s.object_type = 'person'
                     GROUP BY s.object_id, p.full_name, p.generation
                     HAVING SUM(s.views) > 0
                     ORDER BY views DESC, p.full_name ASC
                     LIMIT %d",
                    $limit
                ),
                ARRAY_A
            );
            if (!is_array($rows)) {
                return [];
            }
            return array_map(
                static fn(array $r): array => [
                    'id'         => (string) $r['id'],
                    'full_name'  => (string) $r['full_name'],
                    'generation' => $r['generation'] !== null ? (int) $r['generation'] : null,
                    'views'      => (int) $r['views'],
                ],
                $rows
            );
        }

        return [];
    }

    /**
     * Xoá toàn bộ thống kê lượt xem của một đối tượng (dùng khi xoá album vĩnh viễn).
     */
    public static function deleteFor(string $type, string $id): void
    {
        if (!in_array($type, self::TYPES, true)) {
            return;
        }
        $objectId = $type === 'site' ? '' : trim($id);

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        $wpdb->delete(
            $statsTable,
            [
                'object_type' => $type,
                'object_id'   => $objectId,
            ],
            ['%s', '%s']
        );
    }

    /**
     * Cộng dồn lượt xem theo từng ngày khi gộp 2 thành viên ($fromPersonId → $toPersonId), sau đó xoá dòng cũ.
     */
    public static function mergePersonViews(string $fromPersonId, string $toPersonId): void
    {
        if ($fromPersonId === '' || $toPersonId === '' || $fromPersonId === $toPersonId) {
            return;
        }

        global $wpdb;
        $statsTable = Schema::viewStatsTable();
        $rows       = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT view_date, views FROM {$statsTable} WHERE object_type = 'person' AND object_id = %s",
                $fromPersonId
            ),
            ARRAY_A
        );

        if (is_array($rows)) {
            foreach ($rows as $row) {
                $viewDate = (string) ($row['view_date'] ?? '');
                $views    = (int) ($row['views'] ?? 0);
                if ($viewDate === '' || $views <= 0) {
                    continue;
                }
                $wpdb->query(
                    $wpdb->prepare(
                        "INSERT INTO {$statsTable} (object_type, object_id, view_date, views)
                         VALUES ('person', %s, %s, %d)
                         ON DUPLICATE KEY UPDATE views = views + %d",
                        $toPersonId,
                        $viewDate,
                        $views,
                        $views
                    )
                );
            }
        }

        self::deleteFor('person', $fromPersonId);
    }

    /**
     * Dọn các bản ghi chặn trùng cũ hơn ngày `$date` (YYYY-MM-DD). Bảng view_stats không bao giờ bị xoá.
     */
    public static function purgeDedupeBefore(string $date): int
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) !== 1) {
            return 0;
        }

        global $wpdb;
        $dedupeTable = Schema::viewDedupeTable();
        $wpdb->query(
            $wpdb->prepare(
                "DELETE FROM {$dedupeTable} WHERE view_date < %s",
                $date
            )
        );
        return (int) $wpdb->rows_affected;
    }
}
