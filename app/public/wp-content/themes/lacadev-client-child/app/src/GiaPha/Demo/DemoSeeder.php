<?php
/**
 * Seeder dữ liệu mẫu họ Hà cho WP-CLI (`wp giapha demo seed|status|remove`).
 * Chỉ sử dụng qua CLI; không đăng ký REST endpoint hay trang admin.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Demo;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Services\DataTransferService;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\MediaStorage;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class DemoSeeder
{
    public const MANIFEST_OPTION = 'giapha_demo_manifest';
    public const SCOPE_ALL       = 'toan-bo';
    public const SCOPE_GIAPHA    = 'gia-pha';

    /**
     * Trả về manifest hiện tại hoặc null nếu chưa seed.
     *
     * @return array<string, mixed>|null
     */
    public static function getManifest(): ?array
    {
        $raw = get_option(self::MANIFEST_OPTION, null);
        return is_array($raw) && !empty($raw) ? $raw : null;
    }

    /**
     * Nạp toàn bộ dữ liệu mẫu. Từ chối nếu đã có manifest hoặc bảng gia phả không rỗng.
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function seed()
    {
        Schema::maybeUpgrade();
        Capabilities::maybeInstall();

        if (self::getManifest() !== null) {
            return new WP_Error(
                'giapha_demo_exists',
                __('Dữ liệu mẫu đã tồn tại (tìm thấy manifest). Hãy chạy `wp giapha demo remove --yes` trước nếu muốn nạp lại.', 'laca')
            );
        }

        $nonEmptyError = self::assertGiaPhaTablesEmpty();
        if ($nonEmptyError instanceof WP_Error) {
            return $nonEmptyError;
        }

        $dataDir     = __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR;
        $siteConfig  = require $dataDir . 'site.php';
        $familyRaw   = file_get_contents($dataDir . 'family.json');
        $familyData  = is_string($familyRaw) ? json_decode($familyRaw, true) : null;
        if (!is_array($siteConfig) || !is_array($familyData)) {
            return new WP_Error('giapha_demo_data', __('Không đọc được tệp dữ liệu mẫu.', 'laca'));
        }

        $prevUserId = get_current_user_id();
        $blockMail  = static fn() => false;
        add_filter('pre_wp_mail', $blockMail, 999);

        $warnings      = [];
        $userPasswords = [];

        try {
            $adminId = self::resolveAdminUserId();
            wp_set_current_user($adminId);

            // Bước 0: Khởi tạo manifest và chụp toàn bộ giá trị option cũ TRƯỚC khi sửa.
            $wpOptionKeys    = array_unique(array_merge(
                array_keys($siteConfig['wp_options']),
                ['show_on_front', 'page_on_front', 'page_for_posts']
            ));
            $oldWpOptions    = self::snapshotWpOptions($wpOptionKeys);
            $oldThemeOptions = self::snapshotThemeOptions(array_keys($siteConfig['theme_options']));
            $oldMenuLocs     = get_theme_mod('nav_menu_locations', []);
            if (!is_array($oldMenuLocs)) {
                $oldMenuLocs = [];
            }

            $sentinel        = '__GIAPHA_OPTION_MISSING__';
            $oldFamilyRaw    = get_option(SettingsRepository::OPTION_KEY, $sentinel);
            $oldFamilyExists = ($oldFamilyRaw !== $sentinel);

            $manifest = [
                'version'                => 1,
                'seeded_at'              => gmdate('Y-m-d\TH:i:s\Z'),
                'old_wp_options'         => $oldWpOptions,
                'old_theme_options'      => $oldThemeOptions,
                'old_nav_menu_locations' => $oldMenuLocs,
                'old_family_settings'    => [
                    'existed' => $oldFamilyExists,
                    'value'   => $oldFamilyExists ? $oldFamilyRaw : null,
                ],
                'persons'                => [],
                'events'                 => [],
                'gallery'                => [],
                'categories'             => [],
                'pages'                  => [],
                'posts'                  => [],
                'menus'                  => [],
                'users'                  => [],
            ];
            self::saveManifest($manifest);

            // Bước 1: Áp dụng cấu hình site & Laca Theme options + giới thiệu gia phả.
            foreach ($siteConfig['wp_options'] as $optKey => $optVal) {
                update_option($optKey, $optVal);
            }

            foreach ($siteConfig['theme_options'] as $tKey => $tVal) {
                if (function_exists('carbon_set_theme_option')) {
                    carbon_set_theme_option($tKey, $tVal);
                } else {
                    update_option('_' . $tKey, $tVal);
                }
            }

            SettingsRepository::saveIntroduction((string) $siteConfig['family_introduction']);

            // Bước 2: Nạp gia phả họ Hà qua DataTransferService::restoreBackup().
            $manifest['persons'] = array_values(array_filter(array_map(
                static fn($p): string => is_array($p) && isset($p['id']) ? (string) $p['id'] : '',
                $familyData['persons'] ?? []
            )));
            $manifest['events'] = array_values(array_filter(array_map(
                static fn($e): string => is_array($e) && isset($e['id']) ? (string) $e['id'] : '',
                $familyData['custom_events'] ?? []
            )));
            self::saveManifest($manifest);

            $restoreCounts = DataTransferService::restoreBackup($familyData);
            if ($restoreCounts instanceof WP_Error) {
                return $restoreCounts;
            }

            // Bước 3: Chuyên mục tin tức.
            $categoryMap = [];
            foreach ($siteConfig['categories'] as $catSpec) {
                $existing = get_term_by('slug', $catSpec['slug'], 'category');
                if ($existing instanceof \WP_Term) {
                    $categoryMap[$catSpec['slug']] = (int) $existing->term_id;
                    continue;
                }
                $inserted = wp_insert_term(
                    $catSpec['name'],
                    'category',
                    [
                        'slug'        => $catSpec['slug'],
                        'description' => $catSpec['description'],
                    ]
                );
                if (is_wp_error($inserted)) {
                    return $inserted;
                }
                $termId                        = (int) $inserted['term_id'];
                $categoryMap[$catSpec['slug']] = $termId;
                $manifest['categories'][]      = $termId;
                self::saveManifest($manifest);
            }

            // Bước 4: 8 trang tĩnh (Core Gutenberg blocks).
            $pageMap = [];
            foreach ($siteConfig['pages'] as $pageSpec) {
                $htmlPath = $dataDir . $pageSpec['file'];
                $content  = is_readable($htmlPath) ? (string) file_get_contents($htmlPath) : '';
                $parentId = 0;
                if (!empty($pageSpec['parent']) && isset($pageMap[$pageSpec['parent']])) {
                    $parentId = (int) $pageMap[$pageSpec['parent']];
                }

                $postId = wp_insert_post([
                    'post_type'    => 'page',
                    'post_status'  => 'publish',
                    'post_title'   => $pageSpec['title'],
                    'post_name'    => $pageSpec['slug'],
                    'post_content' => $content,
                    'post_parent'  => $parentId,
                    'post_author'  => $adminId,
                ], true);

                if (is_wp_error($postId)) {
                    return $postId;
                }

                $postId = (int) $postId;
                if (!empty($pageSpec['template'])) {
                    update_post_meta($postId, '_wp_page_template', $pageSpec['template']);
                }

                $pageMap[$pageSpec['slug']]           = $postId;
                $manifest['pages'][$pageSpec['slug']] = $postId;
                self::saveManifest($manifest);
            }

            if (isset($pageMap['trang-chu'], $pageMap['tin-tuc'])) {
                update_option('show_on_front', 'page');
                update_option('page_on_front', $pageMap['trang-chu']);
                update_option('page_for_posts', $pageMap['tin-tuc']);
            }

            // Bước 5: 5 bài viết tin tức.
            foreach ($siteConfig['posts'] as $postSpec) {
                $htmlPath = $dataDir . $postSpec['file'];
                $content  = is_readable($htmlPath) ? (string) file_get_contents($htmlPath) : '';
                $catId    = $categoryMap[$postSpec['category']] ?? (int) get_option('default_category');

                $postId = wp_insert_post([
                    'post_type'     => 'post',
                    'post_status'   => 'publish',
                    'post_title'    => $postSpec['title'],
                    'post_name'     => $postSpec['slug'],
                    'post_content'  => $content,
                    'post_excerpt'  => $postSpec['excerpt'],
                    'post_date'     => $postSpec['date'],
                    'post_author'   => $adminId,
                    'post_category' => [$catId],
                ], true);

                if (is_wp_error($postId)) {
                    return $postId;
                }

                $manifest['posts'][$postSpec['slug']] = (int) $postId;
                self::saveManifest($manifest);
            }

            // Bước 6: 2 menu (main-menu và footer-menu).
            $mainMenuId = self::createMainMenu($pageMap);
            if ($mainMenuId instanceof WP_Error) {
                return $mainMenuId;
            }
            $manifest['menus']['main-menu'] = $mainMenuId;
            self::saveManifest($manifest);

            $footerMenuId = self::createFooterMenu($pageMap);
            if ($footerMenuId instanceof WP_Error) {
                return $footerMenuId;
            }
            $manifest['menus']['footer-menu'] = $footerMenuId;
            self::saveManifest($manifest);

            $locations                = $oldMenuLocs;
            $locations['main-menu']   = $mainMenuId;
            $locations['footer-menu'] = $footerMenuId;
            set_theme_mod('nav_menu_locations', $locations);

            // Bước 7: 5 tài khoản mẫu (mật khẩu sinh ngẫu nhiên, KHÔNG lưu vào đâu).
            foreach ($siteConfig['demo_users'] as $uSpec) {
                $existing = get_user_by('login', $uSpec['login']);
                if ($existing instanceof \WP_User) {
                    $warnings[] = sprintf('Tài khoản %s đã tồn tại — bỏ qua tạo mới.', $uSpec['login']);
                    continue;
                }

                $password = wp_generate_password(16, true, false);
                $userId   = wp_insert_user([
                    'user_login'   => $uSpec['login'],
                    'user_pass'    => $password,
                    'user_email'   => $uSpec['email'],
                    'display_name' => $uSpec['display_name'],
                    'role'         => $uSpec['role'],
                ]);

                if (is_wp_error($userId)) {
                    return $userId;
                }

                $userId = (int) $userId;
                AccountStatus::setStatus($userId, $uSpec['status']);

                $manifest['users'][$uSpec['login']] = $userId;
                self::saveManifest($manifest);

                $userPasswords[] = [
                    'login'    => $uSpec['login'],
                    'email'    => $uSpec['email'],
                    'role'     => $uSpec['role'],
                    'status'   => $uSpec['status'],
                    'password' => $password,
                ];
            }

            // Bước 8: Tạo các album ảnh mẫu bằng GD (R21: gồm album nhiều ảnh >= 11 ảnh + album 1 ảnh).
            if (function_exists('imagecreatetruecolor') && function_exists('imagepng')) {
                if (!isset($manifest['gallery_albums']) || !is_array($manifest['gallery_albums'])) {
                    $manifest['gallery_albums'] = [];
                }
                foreach ($siteConfig['gallery'] as $gSpec) {
                    $seededAlbum = self::createDemoAlbumWithPhotos($gSpec, $adminId);
                    if ($seededAlbum instanceof WP_Error) {
                        $warnings[] = sprintf('Không thể tạo album ảnh mẫu "%s": %s', $gSpec['title'], $seededAlbum->get_error_message());
                        continue;
                    }
                    $manifest['gallery_albums'][] = $seededAlbum['album_id'];
                    foreach ($seededAlbum['photos'] as $ph) {
                        $manifest['gallery'][] = $ph;
                    }
                    self::saveManifest($manifest);
                }
            } else {
                $warnings[] = 'PHP GD không khả dụng — bỏ qua bước tạo ảnh mẫu thư viện.';
            }

            PublicShortcodes::flushCache();
            flush_rewrite_rules(false);

            return [
                'counts'    => self::collectLiveCounts($manifest),
                'users'     => $userPasswords,
                'warnings'  => $warnings,
                'seeded_at' => $manifest['seeded_at'],
            ];
        } finally {
            remove_filter('pre_wp_mail', $blockMail, 999);
            wp_set_current_user($prevUserId);
        }
    }

    /**
     * Báo cáo trạng thái hiện tại của dữ liệu mẫu.
     *
     * @return array<string, mixed>
     */
    public static function status(): array
    {
        $manifest = self::getManifest();
        if ($manifest === null) {
            return [
                'seeded' => false,
                'counts' => self::collectDatabaseTotals(),
            ];
        }

        return [
            'seeded'    => true,
            'seeded_at' => (string) ($manifest['seeded_at'] ?? ''),
            'counts'    => self::collectLiveCounts($manifest),
            'db_totals' => self::collectDatabaseTotals(),
        ];
    }

    /**
     * Gỡ bỏ CHỈ những dữ liệu đã ghi trong manifest.
     *
     * @param string $scope  'toan-bo' (gỡ tất cả + khôi phục option) | 'gia-pha' (chỉ gỡ bảng gia phả + ảnh + tài khoản demo-*).
     * @param bool   $dryRun Khi true: chỉ đếm và trả kết quả dự kiến, KHÔNG ghi DB hay xoá tệp.
     * @return array<string, mixed>|WP_Error
     */
    public static function remove(string $scope = self::SCOPE_ALL, bool $dryRun = false)
    {
        if (!in_array($scope, [self::SCOPE_ALL, self::SCOPE_GIAPHA], true)) {
            return new WP_Error(
                'giapha_demo_invalid_scope',
                __('Phạm vi gỡ không hợp lệ (chỉ hỗ trợ `toan-bo` hoặc `gia-pha`).', 'laca')
            );
        }

        $manifest = self::getManifest();
        if ($manifest === null) {
            return new WP_Error(
                'giapha_demo_missing',
                __('Chưa có dữ liệu mẫu (không tìm thấy manifest `giapha_demo_manifest`).', 'laca')
            );
        }

        if ($dryRun) {
            return self::planDryRun($manifest, $scope);
        }

        $prevUserId = get_current_user_id();
        $adminId    = self::resolveAdminUserId();
        wp_set_current_user($adminId);

        $removed = [
            'persons'        => 0,
            'relationships'  => 0,
            'private'        => 0,
            'events'         => 0,
            'gallery_albums' => 0,
            'gallery'        => 0,
            'attachments'    => 0,
            'pages'          => 0,
            'posts'          => 0,
            'menus'          => 0,
            'categories'     => 0,
            'users'          => 0,
        ];

        $galleryPathsToDelete = [];

        try {
            // 1. Xoá dữ liệu bảng wp_gp_* theo manifest trong 1 Transaction.
            $personIds      = is_array($manifest['persons'] ?? null) ? array_values($manifest['persons']) : [];
            $eventIds       = is_array($manifest['events'] ?? null) ? array_values($manifest['events']) : [];
            $albumIds       = is_array($manifest['gallery_albums'] ?? null) ? array_values($manifest['gallery_albums']) : [];
            $galleryArr     = is_array($manifest['gallery'] ?? null) ? array_values($manifest['gallery']) : [];
            $galleryIds     = [];
            foreach ($galleryArr as $g) {
                if (is_array($g) && !empty($g['id'])) {
                    $galleryIds[] = (string) $g['id'];
                    if (!empty($g['storage_path'])) {
                        $galleryPathsToDelete[] = (string) $g['storage_path'];
                    }
                    if (!empty($g['thumb_path']) && $g['thumb_path'] !== ($g['storage_path'] ?? '')) {
                        $galleryPathsToDelete[] = (string) $g['thumb_path'];
                    }
                }
            }

            $txResult = Transaction::run(static function () use ($personIds, $eventIds, $albumIds, $galleryIds, &$removed) {
                global $wpdb;

                $personsTable = Schema::personsTable();
                $albumsTable  = Schema::galleryAlbumsTable();
                if ($albumIds !== []) {
                    $inAl = implode(',', array_fill(0, count($albumIds), '%s'));
                    $delA = $wpdb->query($wpdb->prepare("DELETE FROM {$albumsTable} WHERE id IN ({$inAl})", ...$albumIds));
                    $removed['gallery_albums'] = max(0, (int) $delA);
                }
                $relsTable    = Schema::relationshipsTable();
                $privTable    = Schema::privateTable();
                $eventsTable  = Schema::eventsTable();
                $galleryTable = Schema::galleryTable();
                $tagsTable    = Schema::galleryPersonsTable();

                if ($galleryIds !== []) {
                    $in = implode(',', array_fill(0, count($galleryIds), '%s'));
                    $wpdb->query($wpdb->prepare("DELETE FROM {$tagsTable} WHERE gallery_item_id IN ({$in})", ...$galleryIds));
                    $delG               = $wpdb->query($wpdb->prepare("DELETE FROM {$galleryTable} WHERE id IN ({$in})", ...$galleryIds));
                    $removed['gallery'] = max(0, (int) $delG);
                }

                if ($eventIds !== []) {
                    $in                = implode(',', array_fill(0, count($eventIds), '%s'));
                    $delE              = $wpdb->query($wpdb->prepare("DELETE FROM {$eventsTable} WHERE id IN ({$in})", ...$eventIds));
                    $removed['events'] = max(0, (int) $delE);
                }

                if ($personIds !== []) {
                    $in = implode(',', array_fill(0, count($personIds), '%s'));
                    // Quan hệ xoá theo person_a / person_b (không theo id vì restore sinh lại id).
                    $delR = $wpdb->query(
                        $wpdb->prepare(
                            "DELETE FROM {$relsTable} WHERE person_a IN ({$in}) OR person_b IN ({$in})",
                            ...array_merge($personIds, $personIds)
                        )
                    );
                    $removed['relationships'] = max(0, (int) $delR);

                    $delPriv            = $wpdb->query($wpdb->prepare("DELETE FROM {$privTable} WHERE person_id IN ({$in})", ...$personIds));
                    $removed['private'] = max(0, (int) $delPriv);

                    $wpdb->query($wpdb->prepare("DELETE FROM {$tagsTable} WHERE person_id IN ({$in})", ...$personIds));

                    $delP               = $wpdb->query($wpdb->prepare("DELETE FROM {$personsTable} WHERE id IN ({$in})", ...$personIds));
                    $removed['persons'] = max(0, (int) $delP);
                }

                DataVersion::bump();
                return true;
            });

            if ($txResult instanceof WP_Error) {
                return $txResult;
            }

            // 2. Xoá tệp ảnh thư viện sau khi commit.
            foreach ($galleryPathsToDelete as $relPath) {
                MediaStorage::deleteFile($relPath);
            }
            PublicShortcodes::flushCache();

            // 3. Xoá tài khoản mẫu demo-* (reassign sang admin hiện tại hoặc 1).
            if (!function_exists('wp_delete_user')) {
                require_once ABSPATH . 'wp-admin/includes/user.php';
            }
            foreach ((array) ($manifest['users'] ?? []) as $userId) {
                $uid = (int) $userId;
                if ($uid > 0 && $uid !== $adminId && get_userdata($uid)) {
                    if (wp_delete_user($uid, $adminId)) {
                        $removed['users']++;
                    }
                }
            }

            // Phạm vi chỉ gỡ dữ liệu gia phả: GIỮ nguyên trang, bài viết, menu, chuyên mục, Theme Options;
            // cập nhật manifest bỏ các mục đã gỡ.
            if ($scope === self::SCOPE_GIAPHA) {
                $manifest['persons']           = [];
                $manifest['events']            = [];
                $manifest['gallery_albums']    = [];
                $manifest['gallery']           = [];
                $manifest['users']             = [];
                $manifest['giapha_removed_at'] = gmdate('c');

                $hasSiteItems = !empty($manifest['pages'])
                    || !empty($manifest['posts'])
                    || !empty($manifest['menus'])
                    || !empty($manifest['categories'])
                    || !empty($manifest['attachments']);

                if ($hasSiteItems) {
                    self::saveManifest($manifest);
                } else {
                    delete_option(self::MANIFEST_OPTION);
                }

                return $removed;
            }

            // 4. Xoá bài viết, trang mẫu và tệp đính kèm trong Media Library (R11, chỉ khi scope = toan-bo).
            foreach ((array) ($manifest['attachments'] ?? []) as $attId) {
                $aid = (int) $attId;
                if ($aid > 0 && get_post_type($aid) === 'attachment' && wp_delete_attachment($aid, true)) {
                    $removed['attachments']++;
                }
            }
            foreach ((array) ($manifest['posts'] ?? []) as $postId) {
                $pid = (int) $postId;
                if ($pid > 0 && get_post($pid) && wp_delete_post($pid, true)) {
                    $removed['posts']++;
                }
            }
            foreach ((array) ($manifest['pages'] ?? []) as $pageId) {
                $pid = (int) $pageId;
                if ($pid > 0 && get_post($pid) && wp_delete_post($pid, true)) {
                    $removed['pages']++;
                }
            }

            // 5. Xoá menu mẫu.
            foreach ((array) ($manifest['menus'] ?? []) as $menuId) {
                $mid = (int) $menuId;
                if ($mid > 0 && !is_wp_error(wp_delete_nav_menu($mid))) {
                    $removed['menus']++;
                }
            }

            // 6. Xoá chuyên mục mẫu (chỉ chuyên mục do seeder tạo).
            foreach ((array) ($manifest['categories'] ?? []) as $termId) {
                $tid = (int) $termId;
                if ($tid > 0 && term_exists($tid, 'category')) {
                    $res = wp_delete_term($tid, 'category');
                    if ($res === true) {
                        $removed['categories']++;
                    }
                }
            }

            // 7. Khôi phục nav_menu_locations theme mod.
            $oldLocs = is_array($manifest['old_nav_menu_locations'] ?? null)
                ? $manifest['old_nav_menu_locations']
                : [];
            set_theme_mod('nav_menu_locations', $oldLocs);

            // 8. Khôi phục giapha_family_settings.
            $oldFam = is_array($manifest['old_family_settings'] ?? null) ? $manifest['old_family_settings'] : [];
            if (!empty($oldFam['existed'])) {
                update_option(SettingsRepository::OPTION_KEY, $oldFam['value'], false);
            } else {
                delete_option(SettingsRepository::OPTION_KEY);
            }

            // 9. Khôi phục theme options (Carbon Fields).
            foreach ((array) ($manifest['old_theme_options'] ?? []) as $tKey => $meta) {
                $existed = is_array($meta) && !empty($meta['existed']);
                $oldVal  = is_array($meta) ? ($meta['value'] ?? '') : '';
                if (function_exists('carbon_set_theme_option')) {
                    if (is_array($oldVal)) {
                        carbon_set_theme_option((string) $tKey, $oldVal);
                    } else {
                        carbon_set_theme_option((string) $tKey, $existed ? (string) $oldVal : '');
                        if (!$existed) {
                            delete_option('_' . (string) $tKey);
                        }
                    }
                } else {
                    if ($existed) {
                        update_option('_' . (string) $tKey, $oldVal);
                    } else {
                        delete_option('_' . (string) $tKey);
                    }
                }
            }

            // 10. Khôi phục WP options.
            foreach ((array) ($manifest['old_wp_options'] ?? []) as $optKey => $meta) {
                $existed = is_array($meta) && !empty($meta['existed']);
                if ($existed) {
                    update_option((string) $optKey, $meta['value'] ?? '');
                } else {
                    delete_option((string) $optKey);
                }
            }

            // 11. Xoá manifest cuối cùng.
            delete_option(self::MANIFEST_OPTION);
            flush_rewrite_rules(false);

            return $removed;
        } finally {
            wp_set_current_user($prevUserId);
        }
    }

    /**
     * Đếm chính xác những gì sẽ bị gỡ theo phạm vi (không ghi DB, không xoá tệp).
     *
     * @param array<string, mixed> $manifest
     * @return array<string, mixed>
     */
    private static function planDryRun(array $manifest, string $scope): array
    {
        global $wpdb;

        $live    = self::collectLiveCounts($manifest);
        $adminId = self::resolveAdminUserId();

        // Đếm số bản ghi private thuộc personIds trong manifest.
        $personIds    = is_array($manifest['persons'] ?? null) ? array_values($manifest['persons']) : [];
        $privateCount = 0;
        if ($personIds !== []) {
            $privTable    = Schema::privateTable();
            $in           = implode(',', array_fill(0, count($personIds), '%s'));
            $privateCount = (int) $wpdb->get_var(
                $wpdb->prepare("SELECT COUNT(*) FROM {$privTable} WHERE person_id IN ({$in})", ...$personIds)
            );
        }

        // Tài khoản sẽ gỡ (loại trừ admin đang chạy).
        $usersWillRemove = 0;
        foreach ((array) ($manifest['users'] ?? []) as $uid) {
            $id = (int) $uid;
            if ($id > 0 && $id !== $adminId && get_userdata($id)) {
                $usersWillRemove++;
            }
        }

        $willRemove = [
            'persons'        => (int) ($live['persons'] ?? 0),
            'relationships'  => (int) ($live['relationships'] ?? 0),
            'private'        => $privateCount,
            'events'         => (int) ($live['events'] ?? 0),
            'gallery_albums' => (int) ($live['gallery_albums'] ?? 0),
            'gallery'        => (int) ($live['gallery'] ?? 0),
            'users'          => $usersWillRemove,
            'attachments'    => $scope === self::SCOPE_ALL ? (int) ($live['attachments'] ?? 0) : 0,
            'pages'          => $scope === self::SCOPE_ALL ? (int) ($live['pages'] ?? 0) : 0,
            'posts'          => $scope === self::SCOPE_ALL ? (int) ($live['posts'] ?? 0) : 0,
            'menus'          => $scope === self::SCOPE_ALL ? (int) ($live['menus'] ?? 0) : 0,
            'categories'     => $scope === self::SCOPE_ALL ? (int) ($live['categories'] ?? 0) : 0,
        ];

        $kept = $scope === self::SCOPE_GIAPHA
            ? [
                'attachments' => (int) ($live['attachments'] ?? 0),
                'pages'       => (int) ($live['pages'] ?? 0),
                'posts'       => (int) ($live['posts'] ?? 0),
                'menus'       => (int) ($live['menus'] ?? 0),
                'categories'  => (int) ($live['categories'] ?? 0),
            ]
            : [];

        // Đếm thành viên ngoài manifest (người tự thêm, vd Hà Duy An) sẽ được giữ lại.
        $personsTable       = Schema::personsTable();
        $totalPersonsInDb   = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$personsTable}");
        $outsideManifestQty = max(0, $totalPersonsInDb - $willRemove['persons']);

        return [
            'dry_run'             => true,
            'scope'               => $scope,
            'will_remove'         => $willRemove,
            'kept'                => $kept,
            'persons_kept_custom' => $outsideManifestQty,
        ];
    }

    /**
     * Kiểm tra các bảng gia phả phải hoàn toàn trống trước khi seed (tránh ghi đè dữ liệu thật).
     */
    private static function assertGiaPhaTablesEmpty(): ?WP_Error
    {
        global $wpdb;

        $checks = [
            'wp_gp_persons' => Schema::personsTable(),
            'wp_gp_events'  => Schema::eventsTable(),
            'wp_gp_gallery' => Schema::galleryTable(),
        ];

        foreach ($checks as $label => $table) {
            $count = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$table}");
            if ($count > 0) {
                return new WP_Error(
                    'giapha_demo_non_empty',
                    sprintf(
                        /* translators: 1: tên bảng, 2: số dòng hiện có */
                        __('Bảng %1$s đã có %2$d dòng dữ liệu ngoài manifest. Từ chối nạp dữ liệu mẫu.', 'laca'),
                        $label,
                        $count
                    )
                );
            }
        }

        return null;
    }

    /**
     * @param string[] $keys
     * @return array<string, array{existed: bool, value: mixed}>
     */
    private static function snapshotWpOptions(array $keys): array
    {
        $sentinel = '__GIAPHA_OPTION_MISSING__';
        $snap     = [];
        foreach ($keys as $key) {
            $val        = get_option($key, $sentinel);
            $existed    = ($val !== $sentinel);
            $snap[$key] = [
                'existed' => $existed,
                'value'   => $existed ? $val : null,
            ];
        }
        return $snap;
    }

    /**
     * @param string[] $keys
     * @return array<string, array{existed: bool, value: mixed}>
     */
    private static function snapshotThemeOptions(array $keys): array
    {
        $sentinel = '__GIAPHA_OPTION_MISSING__';
        $snap     = [];
        foreach ($keys as $key) {
            $rawOpt = get_option('_' . $key, $sentinel);
            $val    = function_exists('carbon_get_theme_option')
                ? carbon_get_theme_option($key)
                : ($rawOpt !== $sentinel ? $rawOpt : '');

            $existed    = ($rawOpt !== $sentinel) || (is_array($val) && $val !== []) || (is_string($val) && $val !== '');
            $snap[$key] = [
                'existed' => $existed,
                'value'   => $existed ? $val : (is_array($val) ? [] : ''),
            ];
        }
        return $snap;
    }

    /**
     * @param array<string, int> $pageMap
     * @return int|WP_Error
     */
    private static function createMainMenu(array $pageMap)
    {
        $menuName = 'Menu chính';
        $existing = wp_get_nav_menu_object($menuName);
        if ($existing instanceof \WP_Term) {
            $menuName = 'Menu chính (mẫu)';
        }

        $menuId = wp_create_nav_menu($menuName);
        if (is_wp_error($menuId)) {
            return $menuId;
        }
        $menuId = (int) $menuId;

        $addPage = static function (string $slug, string $title = '', int $parentItemId = 0) use ($menuId, $pageMap): int {
            $pageId = $pageMap[$slug] ?? 0;
            if ($pageId <= 0) {
                return 0;
            }
            $args = [
                'menu-item-object-id' => $pageId,
                'menu-item-object'    => 'page',
                'menu-item-type'      => 'post_type',
                'menu-item-status'    => 'publish',
                'menu-item-parent-id' => $parentItemId,
            ];
            if ($title !== '') {
                $args['menu-item-title'] = $title;
            }
            $res = wp_update_nav_menu_item($menuId, 0, $args);
            return is_wp_error($res) ? 0 : (int) $res;
        };

        $addPage('trang-chu', 'Trang chủ');
        $introParent = $addPage('gioi-thieu', 'Giới thiệu');
        if ($introParent > 0) {
            $addPage('gioi-thieu', 'Lịch sử dòng họ', $introParent);
            $addPage('nha-tho-ho', 'Nhà thờ họ', $introParent);
            $addPage('toc-uoc', 'Tộc ước', $introParent);
        }
        $addPage('tin-tuc', 'Tin tức');
        $addPage('lich-gio-chap', 'Lịch giỗ chạp');
        $addPage('thu-vien-anh', 'Thư viện ảnh');

        wp_update_nav_menu_item($menuId, 0, [
            'menu-item-title'  => 'Gia phả',
            'menu-item-url'    => home_url('/gia-pha/'),
            'menu-item-type'   => 'custom',
            'menu-item-status' => 'publish',
        ]);

        $addPage('lien-he', 'Liên hệ');

        return $menuId;
    }

    /**
     * @param array<string, int> $pageMap
     * @return int|WP_Error
     */
    private static function createFooterMenu(array $pageMap)
    {
        $menuName = 'Menu cuối trang';
        $existing = wp_get_nav_menu_object($menuName);
        if ($existing instanceof \WP_Term) {
            $menuName = 'Menu cuối trang (mẫu)';
        }

        $menuId = wp_create_nav_menu($menuName);
        if (is_wp_error($menuId)) {
            return $menuId;
        }
        $menuId = (int) $menuId;

        $items = [
            'gioi-thieu' => 'Lịch sử dòng họ',
            'toc-uoc'    => 'Tộc ước',
            'huong-dan'  => 'Hướng dẫn sử dụng',
            'lien-he'    => 'Liên hệ',
        ];
        foreach ($items as $slug => $label) {
            $pageId = $pageMap[$slug] ?? 0;
            if ($pageId <= 0) {
                continue;
            }
            wp_update_nav_menu_item($menuId, 0, [
                'menu-item-title'     => $label,
                'menu-item-object-id' => $pageId,
                'menu-item-object'    => 'page',
                'menu-item-type'      => 'post_type',
                'menu-item-status'    => 'publish',
            ]);
        }

        return $menuId;
    }

    /**
     * Tạo ảnh PNG 1200×800 bằng GD và nạp qua MediaStorage::uploadImage + GalleryRepository.
     *
     * @param array<string, mixed> $spec
     * @return array{id: string, storage_path: string}|WP_Error
     */
    private static function createAndUploadDemoPhoto(array $spec, int $adminId)
    {
        $w  = 1200;
        $h  = 800;
        $im = imagecreatetruecolor($w, $h);
        if ($im === false) {
            return new WP_Error('giapha_gd', __('Không tạo được khung ảnh GD.', 'laca'));
        }

        $bgRgb     = $spec['bg_rgb'] ?? [106, 20, 20];
        $accentRgb = $spec['accent_rgb'] ?? [176, 125, 43];

        $bg     = imagecolorallocate($im, (int) $bgRgb[0], (int) $bgRgb[1], (int) $bgRgb[2]);
        $accent = imagecolorallocate($im, (int) $accentRgb[0], (int) $accentRgb[1], (int) $accentRgb[2]);
        $cream  = imagecolorallocate($im, 251, 249, 244);

        imagefilledrectangle($im, 0, 0, $w, $h, $bg);

        // Khung viền đôi cổ điển.
        imagerectangle($im, 36, 36, $w - 37, $h - 37, $accent);
        imagerectangle($im, 48, 48, $w - 49, $h - 49, $accent);
        imagerectangle($im, 49, 49, $w - 50, $h - 50, $accent);

        // Đường kẻ ngang trang trí giữa ảnh.
        imagefilledrectangle($im, 260, 340, $w - 260, 343, $accent);
        imagefilledrectangle($im, 260, 460, $w - 260, 463, $accent);

        // Chữ tiêu đề (ASCII không dấu cho font GD built-in để không lỗi ký tự trên mọi máy).
        $headerLine = 'GIA PHA HO HA - DU LIEU MAU';
        $mainLine   = (string) ($spec['label'] ?? 'Anh mau');
        $dateLine   = (string) ($spec['event_date'] ?? '');

        $font    = 5;
        $charW   = imagefontwidth($font);
        $charH   = imagefontheight($font);
        $drawStr = static function ($img, string $text, int $y, int $color) use ($w, $font, $charW): void {
            $x = max(60, (int) (($w - strlen($text) * $charW) / 2));
            imagestring($img, $font, $x, $y, $text, $color);
        };

        $drawStr($im, $headerLine, 300, $accent);
        $drawStr($im, $mainLine, (int) (400 - $charH / 2), $cream);
        if ($dateLine !== '') {
            $drawStr($im, $dateLine, 485, $accent);
        }

        if (!function_exists('wp_tempnam')) {
            require_once ABSPATH . 'wp-admin/includes/file.php';
        }
        $tmpPath = wp_tempnam('giapha-demo-photo.png');
        $saved   = imagepng($im, $tmpPath, 6);
        imagedestroy($im);

        if (!$saved || !is_readable($tmpPath)) {
            wp_delete_file($tmpPath);
            return new WP_Error('giapha_gd', __('Không ghi được tệp PNG tạm.', 'laca'));
        }

        $uploadFile = [
            'name'     => sanitize_title((string) $spec['title']) . '.png',
            'type'     => 'image/png',
            'tmp_name' => $tmpPath,
            'error'    => UPLOAD_ERR_OK,
            'size'     => (int) filesize($tmpPath),
        ];

        $opt = MediaStorage::uploadOptimized($uploadFile, 'gallery', [
            'max_edge'   => 1600,
            'thumb_edge' => 480,
            'make_thumb' => true,
        ]);
        wp_delete_file($tmpPath);

        if ($opt instanceof WP_Error) {
            return $opt;
        }

        $storagePath = $opt['path'];
        $thumbPath   = $opt['thumb_path'];

        $row = GalleryRepository::insert([
            'album_id'     => isset($spec['album_id']) ? (string) $spec['album_id'] : null,
            'sort_order'   => isset($spec['sort_order']) ? (int) $spec['sort_order'] : 0,
            'title'        => (string) $spec['title'],
            'description'  => (string) ($spec['description'] ?? ''),
            'category'     => isset($spec['category']) ? (string) $spec['category'] : null,
            'storage_path' => $storagePath,
            'thumb_path'   => $thumbPath,
            'event_date'   => (string) ($spec['event_date'] ?? ''),
            'taken_at'     => (string) ($spec['event_date'] ?? ''),
            'width'        => $opt['width'],
            'height'       => $opt['height'],
            'bytes'        => $opt['bytes'],
        ], $adminId);

        if ($row instanceof WP_Error) {
            MediaStorage::deleteFile($storagePath);
            if ($thumbPath !== null && $thumbPath !== $storagePath) {
                MediaStorage::deleteFile($thumbPath);
            }
            return $row;
        }

        $itemId    = (string) $row['id'];
        $personIds = [];
        foreach ((array) ($spec['person_nns'] ?? []) as $nn) {
            $personIds[] = sprintf('de000000-0000-4000-8000-%012d', (int) $nn);
        }
        if ($personIds !== []) {
            GalleryRepository::replaceTags($itemId, $personIds);
        }

        return [
            'id'           => $itemId,
            'storage_path' => $storagePath,
            'thumb_path'   => $thumbPath,
        ];
    }

    /**
     * Tạo 1 album ảnh mẫu kèm `photo_count` ảnh GD khác sắc độ (R21).
     *
     * @param array<string, mixed> $spec
     * @return array{album_id: string, photos: array<int, array<string, mixed>>}|WP_Error
     */
    public static function createDemoAlbumWithPhotos(array $spec, int $adminId)
    {
        $count = max(1, (int) ($spec['photo_count'] ?? 1));
        $album = GalleryAlbumRepository::insert([
            'title'       => (string) $spec['title'],
            'description' => (string) ($spec['description'] ?? ''),
            'category'    => isset($spec['category']) ? (string) $spec['category'] : null,
            'event_date'  => (string) ($spec['event_date'] ?? ''),
            'status'      => GalleryAlbumRepository::STATUS_APPROVED,
        ], $adminId);
        if ($album instanceof WP_Error) {
            return $album;
        }

        $albumId = (string) $album['id'];
        $photos  = [];
        $baseRgb = is_array($spec['bg_rgb'] ?? null) ? $spec['bg_rgb'] : [60, 50, 45];

        for ($i = 0; $i < $count; $i++) {
            $shift = ($i * 11) % 45;
            $subSpec = $spec;
            $subSpec['album_id']   = $albumId;
            $subSpec['sort_order'] = $i;
            $subSpec['title']      = $count > 1
                ? sprintf('%s — Ảnh %d', (string) $spec['title'], $i + 1)
                : (string) $spec['title'];
            $subSpec['label']      = $count > 1
                ? sprintf('%s #%d/%d', (string) ($spec['label'] ?? 'Anh mau'), $i + 1, $count)
                : (string) ($spec['label'] ?? 'Anh mau');
            $subSpec['bg_rgb']     = [
                min(220, max(20, (int) $baseRgb[0] + (($i % 2 === 0) ? $shift : -$shift / 2))),
                min(220, max(20, (int) $baseRgb[1] + (($i % 3) * 8))),
                min(220, max(20, (int) $baseRgb[2] + (($i % 4) * 7))),
            ];
            $ph = self::createAndUploadDemoPhoto($subSpec, $adminId);
            if ($ph instanceof WP_Error) {
                continue;
            }
            $photos[] = $ph;
        }

        if ($photos !== []) {
            GalleryAlbumRepository::update($albumId, ['cover_id' => (string) $photos[0]['id']]);
        }

        return [
            'album_id' => $albumId,
            'photos'   => $photos,
        ];
    }

    /**
     * @param array<string, mixed> $manifest
     */
    private static function saveManifest(array $manifest): void
    {
        update_option(self::MANIFEST_OPTION, $manifest, false);
    }

    private static function resolveAdminUserId(): int
    {
        $cur = get_current_user_id();
        if ($cur > 0 && user_can($cur, 'manage_options')) {
            return $cur;
        }
        $admins = get_users([
            'role'   => 'administrator',
            'number' => 1,
            'fields' => 'ID',
        ]);
        if (is_array($admins) && !empty($admins)) {
            return (int) $admins[0];
        }
        return 1;
    }

    /**
     * Đếm số bản ghi thực tế còn sống trong DB thuộc manifest.
     *
     * @param array<string, mixed> $manifest
     * @return array<string, int>
     */
    private static function collectLiveCounts(array $manifest): array
    {
        global $wpdb;

        $personsTable = Schema::personsTable();
        $relsTable    = Schema::relationshipsTable();
        $privTable    = Schema::privateTable();
        $eventsTable  = Schema::eventsTable();
        $albumsTable  = Schema::galleryAlbumsTable();
        $galleryTable = Schema::galleryTable();

        $personIds  = is_array($manifest['persons'] ?? null) ? array_values($manifest['persons']) : [];
        $eventIds   = is_array($manifest['events'] ?? null) ? array_values($manifest['events']) : [];
        $albumIds   = is_array($manifest['gallery_albums'] ?? null) ? array_values($manifest['gallery_albums']) : [];
        $galleryIds = array_values(array_filter(array_map(
            static fn($g): string => is_array($g) && !empty($g['id']) ? (string) $g['id'] : '',
            (array) ($manifest['gallery'] ?? [])
        )));

        $personsCount = 0;
        $relsCount    = 0;
        $privCount    = 0;
        if ($personIds !== []) {
            $in           = implode(',', array_fill(0, count($personIds), '%s'));
            $personsCount = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$personsTable} WHERE id IN ({$in})", ...$personIds));
            $relsCount    = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$relsTable} WHERE person_a IN ({$in}) OR person_b IN ({$in})", ...array_merge($personIds, $personIds)));
            $privCount    = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$privTable} WHERE person_id IN ({$in})", ...$personIds));
        }

        $eventsCount = 0;
        if ($eventIds !== []) {
            $in          = implode(',', array_fill(0, count($eventIds), '%s'));
            $eventsCount = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$eventsTable} WHERE id IN ({$in})", ...$eventIds));
        }

        $albumsCount = 0;
        if ($albumIds !== []) {
            $in          = implode(',', array_fill(0, count($albumIds), '%s'));
            $albumsCount = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$albumsTable} WHERE id IN ({$in})", ...$albumIds));
        }

        $galleryCount = 0;
        if ($galleryIds !== []) {
            $in           = implode(',', array_fill(0, count($galleryIds), '%s'));
            $galleryCount = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$galleryTable} WHERE id IN ({$in})", ...$galleryIds));
        }

        $attachmentsCount = 0;
        foreach ((array) ($manifest['attachments'] ?? []) as $aid) {
            if (get_post_type((int) $aid) === 'attachment') {
                $attachmentsCount++;
            }
        }

        $pagesCount = 0;
        foreach ((array) ($manifest['pages'] ?? []) as $pid) {
            if (get_post((int) $pid)) {
                $pagesCount++;
            }
        }

        $postsCount = 0;
        foreach ((array) ($manifest['posts'] ?? []) as $pid) {
            if (get_post((int) $pid)) {
                $postsCount++;
            }
        }

        $catsCount = 0;
        foreach ((array) ($manifest['categories'] ?? []) as $tid) {
            if (term_exists((int) $tid, 'category')) {
                $catsCount++;
            }
        }

        $menusCount = 0;
        foreach ((array) ($manifest['menus'] ?? []) as $mid) {
            if (wp_get_nav_menu_object((int) $mid)) {
                $menusCount++;
            }
        }

        $usersCount = 0;
        foreach ((array) ($manifest['users'] ?? []) as $uid) {
            if (get_userdata((int) $uid)) {
                $usersCount++;
            }
        }

        return [
            'persons'        => $personsCount,
            'relationships'  => $relsCount,
            'private'        => $privCount,
            'events'         => $eventsCount,
            'gallery_albums' => $albumsCount,
            'gallery'        => $galleryCount,
            'attachments'    => $attachmentsCount,
            'pages'          => $pagesCount,
            'posts'          => $postsCount,
            'categories'     => $catsCount,
            'menus'          => $menusCount,
            'users'          => $usersCount,
        ];
    }

    /**
     * @return array<string, int>
     */
    private static function collectDatabaseTotals(): array
    {
        global $wpdb;

        return [
            'persons'        => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::personsTable()),
            'relationships'  => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::relationshipsTable()),
            'private'        => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::privateTable()),
            'events'         => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::eventsTable()),
            'gallery_albums' => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::galleryAlbumsTable()),
            'gallery'        => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::galleryTable()),
            'gallery_tags'   => (int) $wpdb->get_var('SELECT COUNT(*) FROM ' . Schema::galleryPersonsTable()),
        ];
    }
}
