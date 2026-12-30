<?php
/**
 * Gom thông báo chờ xử lý cho quản trị viên từ các bảng hiện có (không tạo bảng DB mới — GP-23).
 *
 * Nguồn:
 * - new_person / edit_person: wp_gp_submissions (status = pending)
 * - photos (album mới): wp_gp_gallery_albums (status = pending)
 * - photos (ảnh bổ sung): wp_gp_gallery (status = pending) thuộc album status = approved, gom theo album + submission_id
 * - accounts: user có AccountStatus pending
 * - expiring: ảnh pending còn <= 2 ngày trước khi tự xoá (chỉ cảnh báo, không cộng vào total)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Database\Schema;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\SettingsRepository;
use WP_User;
use WP_User_Query;

if (!defined('ABSPATH')) {
    exit;
}

final class AdminNotificationService
{
    public const USER_META_SEEN_AT = 'gp_notif_seen_at';
    private const CACHE_KEY        = 'gp_admin_notifications_raw_v1';
    private const CACHE_GROUP      = 'giapha';
    private const CACHE_TTL        = 30;
    private const MAX_RAW_ITEMS    = 50;

    /**
     * Xoá cache thông báo dùng chung khi dữ liệu chờ duyệt thay đổi.
     */
    public static function invalidateCache(): void
    {
        wp_cache_delete(self::CACHE_KEY, self::CACHE_GROUP);
    }

    /**
     * Đánh dấu quản trị viên đã xem bảng thông báo tới thời điểm hiện tại (UTC ISO).
     *
     * @return array{seen_at: string, unread: int}
     */
    public static function markSeen(int $userId): array
    {
        $seenAt = gmdate('Y-m-d\TH:i:s\Z');
        if ($userId > 0) {
            update_user_meta($userId, self::USER_META_SEEN_AT, $seenAt);
        }

        return [
            'seen_at' => $seenAt,
            'unread'  => 0,
        ];
    }

    /**
     * Gom danh sách thông báo cho quản trị viên.
     *
     * @return array{
     *   total: int,
     *   unread: int,
     *   seen_at: ?string,
     *   counts: array{new_person: int, edit_person: int, photos: int, accounts: int, expiring: int},
     *   items: array<int, array{id: string, type: string, actor: string, action: string, created_at: string, url: string, unread: bool}>
     * }
     */
    public static function collect(int $limit = 30, ?int $userId = null): array
    {
        $limit = max(1, min(self::MAX_RAW_ITEMS, $limit));
        $uid   = $userId ?? get_current_user_id();

        $raw = self::getRawSnapshot();

        $seenAt = null;
        if ($uid > 0) {
            $metaVal = get_user_meta($uid, self::USER_META_SEEN_AT, true);
            if (is_string($metaVal) && trim($metaVal) !== '') {
                $seenAt = trim($metaVal);
            }
        }

        $formatted = [];
        $unread    = 0;
        foreach ($raw['items'] as $entry) {
            $createdAt = (string) $entry['created_at'];
            $isUnread  = ($seenAt === null) ? true : (strcmp($createdAt, $seenAt) > 0);
            if ($isUnread) {
                $unread++;
            }
            if (count($formatted) < $limit) {
                $formatted[] = self::formatEntry($entry, $isUnread);
            }
        }

        return [
            'total'   => (int) $raw['total'],
            'unread'  => $unread,
            'seen_at' => $seenAt,
            'counts'  => $raw['counts'],
            'items'   => $formatted,
        ];
    }

    /**
     * Đọc/cache dữ liệu thô không phụ thuộc user (và chưa dịch chuỗi để hỗ trợ switch_to_locale).
     *
     * @return array{
     *   total: int,
     *   counts: array{new_person: int, edit_person: int, photos: int, accounts: int, expiring: int},
     *   items: array<int, array<string, mixed>>
     * }
     */
    private static function getRawSnapshot(): array
    {
        $cached = wp_cache_get(self::CACHE_KEY, self::CACHE_GROUP);
        if (is_array($cached) && isset($cached['counts'], $cached['items'])) {
            return $cached;
        }

        $subCounts = SubmissionService::pendingCounts();
        $items     = [];

        // 1 & 2. Submissions: new_person + edit_person (1 truy vấn + 1 batch tên người sửa)
        foreach (self::fetchPendingSubmissionEntries() as $entry) {
            $items[] = $entry;
        }

        // 3. Album ảnh mới chờ duyệt (1 truy vấn)
        foreach (self::fetchPendingAlbumEntries() as $entry) {
            $items[] = $entry;
        }

        // 4. Ảnh bổ sung chờ duyệt vào album đã duyệt, gom theo album + submission_id (1 truy vấn)
        foreach (self::fetchPendingAdditionEntries() as $entry) {
            $items[] = $entry;
        }

        // 5. Tài khoản đăng ký chờ duyệt (1 truy vấn WP_User_Query)
        $accountsData  = self::fetchPendingAccountEntries();
        $accountsCount = $accountsData['count'];
        foreach ($accountsData['items'] as $entry) {
            $items[] = $entry;
        }

        // 6. Ảnh chờ duyệt sắp hết hạn tự xoá (<= 2 ngày) — cảnh báo, KHÔNG cộng vào total
        $expiringData  = self::fetchExpiringPhotoEntry();
        $expiringCount = $expiringData['count'];
        if ($expiringData['item'] !== null) {
            $items[] = $expiringData['item'];
        }

        // Sắp xếp mới nhất lên trên theo ISO UTC string
        usort(
            $items,
            static fn(array $a, array $b): int => strcmp((string) $b['created_at'], (string) $a['created_at'])
        );

        $items = array_slice($items, 0, self::MAX_RAW_ITEMS);

        $counts = [
            'new_person'  => (int) $subCounts['new_person'],
            'edit_person' => (int) $subCounts['edit_person'],
            'photos'      => (int) $subCounts['photos'],
            'accounts'    => $accountsCount,
            'expiring'    => $expiringCount,
        ];

        $snapshot = [
            'total'  => (int) $subCounts['total'] + $accountsCount,
            'counts' => $counts,
            'items'  => $items,
        ];

        wp_cache_set(self::CACHE_KEY, $snapshot, self::CACHE_GROUP, self::CACHE_TTL);

        return $snapshot;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private static function fetchPendingSubmissionEntries(): array
    {
        global $wpdb;
        $table = Schema::submissionsTable();

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT id, type, target_id, payload, submitter_name, created_at
                 FROM {$table}
                 WHERE status = %s AND type IN (%s, %s)
                 ORDER BY created_at DESC
                 LIMIT %d",
                SubmissionService::STATUS_PENDING,
                SubmissionService::TYPE_NEW_PERSON,
                SubmissionService::TYPE_EDIT_PERSON,
                self::MAX_RAW_ITEMS
            ),
            ARRAY_A
        );

        if (!is_array($rows) || $rows === []) {
            return [];
        }

        // Gom batch target_id cho các đề xuất sửa để không N+1
        $editTargetIds = [];
        foreach ($rows as $row) {
            if ((string) $row['type'] === SubmissionService::TYPE_EDIT_PERSON && !empty($row['target_id'])) {
                $tid = (string) $row['target_id'];
                if (Validator::isUuid($tid)) {
                    $editTargetIds[$tid] = true;
                }
            }
        }

        $personNameMap = [];
        if ($editTargetIds !== []) {
            $pTable = Schema::personsTable();
            $ids    = array_keys($editTargetIds);
            $ph     = implode(',', array_fill(0, count($ids), '%s'));
            $pRows  = $wpdb->get_results(
                $wpdb->prepare("SELECT id, full_name FROM {$pTable} WHERE id IN ({$ph})", ...$ids),
                ARRAY_A
            );
            if (is_array($pRows)) {
                foreach ($pRows as $pr) {
                    $personNameMap[(string) $pr['id']] = (string) $pr['full_name'];
                }
            }
        }

        $out = [];
        foreach ($rows as $row) {
            $id      = (string) $row['id'];
            $type    = (string) $row['type'];
            $payload = json_decode((string) ($row['payload'] ?? ''), true);
            if (!is_array($payload)) {
                $payload = [];
            }

            $actor      = trim((string) ($row['submitter_name'] ?? ''));
            $targetName = '';
            if ($type === SubmissionService::TYPE_NEW_PERSON) {
                $targetName = isset($payload['person']['full_name']) && is_string($payload['person']['full_name'])
                    ? trim($payload['person']['full_name'])
                    : '';
            } elseif ($type === SubmissionService::TYPE_EDIT_PERSON) {
                $tid = (string) ($row['target_id'] ?? '');
                if ($tid !== '' && isset($personNameMap[$tid])) {
                    $targetName = trim($personNameMap[$tid]);
                } elseif (isset($payload['changes']['full_name']['to']) && is_string($payload['changes']['full_name']['to'])) {
                    $targetName = trim($payload['changes']['full_name']['to']);
                }
            }

            $out[] = [
                'id'          => $type . ':' . $id,
                'kind'        => $type,
                'type'        => $type,
                'actor'       => $actor,
                'target_name' => $targetName,
                'created_at'  => self::toUtcIso((string) $row['created_at']),
            ];
        }

        return $out;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private static function fetchPendingAlbumEntries(): array
    {
        global $wpdb;
        $albTable = Schema::galleryAlbumsTable();
        $galTable = Schema::galleryTable();

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT a.id, a.title, a.submitter_name, a.created_at,
                        COUNT(g.id) AS photo_count
                 FROM {$albTable} a
                 LEFT JOIN {$galTable} g ON g.album_id = a.id AND g.status = %s
                 WHERE a.status = %s
                 GROUP BY a.id
                 ORDER BY a.created_at DESC
                 LIMIT %d",
                GalleryRepository::STATUS_PENDING,
                GalleryAlbumRepository::STATUS_PENDING,
                self::MAX_RAW_ITEMS
            ),
            ARRAY_A
        );

        if (!is_array($rows) || $rows === []) {
            return [];
        }

        $out = [];
        foreach ($rows as $row) {
            $out[] = [
                'id'          => 'photo_album:' . (string) $row['id'],
                'kind'        => 'photo_album',
                'type'        => 'photos',
                'actor'       => trim((string) ($row['submitter_name'] ?? '')),
                'album_title' => trim((string) ($row['title'] ?? '')),
                'photo_count' => max(1, (int) ($row['photo_count'] ?? 0)),
                'created_at'  => self::toUtcIso((string) $row['created_at']),
            ];
        }

        return $out;
    }

    /**
     * Ảnh pending thuộc album đã duyệt, gom 1 dòng / album / lượt gửi (submission_id).
     *
     * @return array<int, array<string, mixed>>
     */
    private static function fetchPendingAdditionEntries(): array
    {
        global $wpdb;
        $albTable = Schema::galleryAlbumsTable();
        $galTable = Schema::galleryTable();

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT g.album_id,
                        COALESCE(NULLIF(g.submission_id, ''), g.id) AS batch_key,
                        a.title AS album_title,
                        COUNT(g.id) AS photo_count,
                        MAX(g.submitter_name) AS submitter_name,
                        MAX(g.created_at) AS latest_created_at
                 FROM {$galTable} g
                 INNER JOIN {$albTable} a ON a.id = g.album_id
                 WHERE a.status = %s AND g.status = %s
                 GROUP BY g.album_id, COALESCE(NULLIF(g.submission_id, ''), g.id), a.title
                 ORDER BY latest_created_at DESC
                 LIMIT %d",
                GalleryAlbumRepository::STATUS_APPROVED,
                GalleryRepository::STATUS_PENDING,
                self::MAX_RAW_ITEMS
            ),
            ARRAY_A
        );

        if (!is_array($rows) || $rows === []) {
            return [];
        }

        $out = [];
        foreach ($rows as $row) {
            $out[] = [
                'id'          => 'photo_add:' . (string) $row['album_id'] . ':' . (string) $row['batch_key'],
                'kind'        => 'photo_addition',
                'type'        => 'photos',
                'actor'       => trim((string) ($row['submitter_name'] ?? '')),
                'album_title' => trim((string) ($row['album_title'] ?? '')),
                'photo_count' => max(1, (int) ($row['photo_count'] ?? 0)),
                'created_at'  => self::toUtcIso((string) $row['latest_created_at']),
            ];
        }

        return $out;
    }

    /**
     * @return array{count: int, items: array<int, array<string, mixed>>}
     */
    private static function fetchPendingAccountEntries(): array
    {
        $query = new WP_User_Query([
            'meta_key'    => AccountStatus::META_STATUS,
            'meta_value'  => AccountStatus::STATUS_PENDING,
            'orderby'     => 'registered',
            'order'       => 'DESC',
            'number'      => self::MAX_RAW_ITEMS,
            'count_total' => true,
        ]);

        $users = $query->get_results();
        if (!is_array($users)) {
            $users = [];
        }

        $total = (int) $query->get_total();
        $out   = [];
        foreach ($users as $u) {
            if (!$u instanceof WP_User) {
                continue;
            }
            if (user_can($u->ID, 'manage_options')) {
                $total = max(0, $total - 1);
                continue;
            }
            $name = trim((string) ($u->display_name ?: $u->user_login));
            $out[] = [
                'id'         => 'account:' . (int) $u->ID,
                'kind'       => 'accounts',
                'type'       => 'accounts',
                'actor'      => $name,
                'created_at' => self::toUtcIso((string) $u->user_registered),
            ];
        }

        return [
            'count' => max(count($out), $total),
            'items' => $out,
        ];
    }

    /**
     * Ảnh chờ duyệt còn <= 2 ngày trước khi cron tự xoá (theo gallery_pending_ttl_days).
     *
     * @return array{count: int, item: ?array<string, mixed>}
     */
    private static function fetchExpiringPhotoEntry(): array
    {
        global $wpdb;
        $galTable = Schema::galleryTable();
        $settings = SettingsRepository::get();
        $ttlDays  = max(1, (int) ($settings['gallery_pending_ttl_days'] ?? 14));
        $warnAge  = max(0, $ttlDays - 2);
        $cutoff   = gmdate('Y-m-d H:i:s', time() - $warnAge * DAY_IN_SECONDS);

        $row = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT COUNT(*) AS cnt,
                        MIN(created_at) AS oldest_created_at,
                        MAX(created_at) AS newest_created_at
                 FROM {$galTable}
                 WHERE status = %s AND created_at <= %s",
                GalleryRepository::STATUS_PENDING,
                $cutoff
            ),
            ARRAY_A
        );

        $count = is_array($row) ? (int) ($row['cnt'] ?? 0) : 0;
        if ($count <= 0) {
            return ['count' => 0, 'item' => null];
        }

        $oldestTs = strtotime((string) ($row['oldest_created_at'] ?? '') . ' UTC');
        $daysLeft = 1;
        if ($oldestTs !== false) {
            $expireTs = $oldestTs + $ttlDays * DAY_IN_SECONDS;
            $daysLeft = max(1, (int) ceil(($expireTs - time()) / DAY_IN_SECONDS));
        }

        return [
            'count' => $count,
            'item'  => [
                'id'         => 'expiring:photos',
                'kind'       => 'expiring',
                'type'       => 'expiring',
                'actor'      => '',
                'count'      => $count,
                'days_left'  => $daysLeft,
                'created_at' => self::toUtcIso((string) ($row['newest_created_at'] ?? gmdate('Y-m-d H:i:s'))),
            ],
        ];
    }

    /**
     * Dịch và định dạng 1 dòng thông báo theo locale hiện hành.
     *
     * @param array<string, mixed> $entry
     * @return array{id: string, type: string, actor: string, action: string, created_at: string, url: string, unread: bool}
     */
    private static function formatEntry(array $entry, bool $unread): array
    {
        $kind  = (string) ($entry['kind'] ?? '');
        $type  = (string) ($entry['type'] ?? 'new_person');
        $actor = trim((string) ($entry['actor'] ?? ''));

        if ($kind !== 'expiring' && $actor === '') {
            $actor = __('Khách đóng góp', 'laca');
        }

        switch ($kind) {
            case SubmissionService::TYPE_NEW_PERSON:
                $name   = trim((string) ($entry['target_name'] ?? ''));
                $action = $name !== ''
                    ? sprintf(
                        /* translators: %s: tên thành viên được đề xuất thêm */
                        __('đề xuất thêm thành viên %s', 'laca'),
                        $name
                    )
                    : __('đề xuất thêm thành viên mới', 'laca');
                $url = home_url('/gia-pha/dashboard/cho-duyet?tab=new_person');
                break;

            case SubmissionService::TYPE_EDIT_PERSON:
                $name   = trim((string) ($entry['target_name'] ?? ''));
                $action = $name !== ''
                    ? sprintf(
                        /* translators: %s: tên thành viên được đề xuất chỉnh sửa */
                        __('đề xuất sửa thông tin %s', 'laca'),
                        $name
                    )
                    : __('đề xuất sửa thông tin thành viên', 'laca');
                $url = home_url('/gia-pha/dashboard/cho-duyet?tab=edit_person');
                break;

            case 'photo_album':
                $title  = trim((string) ($entry['album_title'] ?? ''));
                $cnt    = max(1, (int) ($entry['photo_count'] ?? 1));
                $action = sprintf(
                    /* translators: 1: tiêu đề album ảnh, 2: số lượng ảnh */
                    __('gửi album ảnh "%1$s" (%2$d ảnh)', 'laca'),
                    $title !== '' ? $title : __('Album ảnh dòng họ', 'laca'),
                    $cnt
                );
                $url = home_url('/gia-pha/dashboard/cho-duyet?tab=photos');
                break;

            case 'photo_addition':
                $title  = trim((string) ($entry['album_title'] ?? ''));
                $cnt    = max(1, (int) ($entry['photo_count'] ?? 1));
                $action = sprintf(
                    /* translators: 1: số ảnh bổ sung, 2: tên album ảnh */
                    __('thêm %1$d ảnh vào album "%2$s"', 'laca'),
                    $cnt,
                    $title !== '' ? $title : __('Album ảnh dòng họ', 'laca')
                );
                $url = home_url('/gia-pha/dashboard/cho-duyet?tab=photos');
                break;

            case 'accounts':
                $action = __('đăng ký tài khoản, chờ duyệt', 'laca');
                $url    = home_url('/gia-pha/dashboard/users');
                break;

            case 'expiring':
                $cnt      = max(1, (int) ($entry['count'] ?? 1));
                $daysLeft = max(1, (int) ($entry['days_left'] ?? 1));
                $action   = sprintf(
                    /* translators: 1: số ảnh chờ duyệt sắp hết hạn, 2: số ngày còn lại trước khi tự xoá */
                    _n(
                        '%1$d ảnh chờ duyệt sẽ tự xoá trong %2$d ngày',
                        '%1$d ảnh chờ duyệt sẽ tự xoá trong %2$d ngày',
                        $cnt,
                        'laca'
                    ),
                    $cnt,
                    $daysLeft
                );
                $actor = '';
                $url   = home_url('/gia-pha/dashboard/cho-duyet?tab=photos');
                break;

            default:
                $action = __('có mục mới chờ duyệt', 'laca');
                $url    = home_url('/gia-pha/dashboard/cho-duyet');
                break;
        }

        return [
            'id'         => (string) ($entry['id'] ?? ''),
            'type'       => $type,
            'actor'      => $actor,
            'action'     => $action,
            'created_at' => (string) ($entry['created_at'] ?? gmdate('Y-m-d\TH:i:s\Z')),
            'url'        => $url,
            'unread'     => $unread,
        ];
    }

    private static function toUtcIso(string $mysqlDatetime): string
    {
        $trimmed = trim($mysqlDatetime);
        if ($trimmed === '') {
            return gmdate('Y-m-d\TH:i:s\Z');
        }
        if (str_contains($trimmed, 'T') && str_ends_with($trimmed, 'Z')) {
            return $trimmed;
        }
        $formatted = Validator::formatUtcIso($trimmed);
        return is_string($formatted) && $formatted !== '' ? $formatted : gmdate('Y-m-d\TH:i:s\Z');
    }
}
