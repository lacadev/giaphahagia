<?php
/**
 * Khởi tạo và nâng cấp bảng dữ liệu gia phả (wp_gp_*) bằng dbDelta.
 *
 * v1.1.0 (GP-08): thêm giờ sinh/mất, mộ phần, search_text; mở rộng gallery (trạng thái,
 * phân loại, ngày chụp, thumbnail, kích thước); thêm 3 bảng wp_gp_submissions,
 * wp_gp_audit_log, wp_gp_subscribers.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Database;

if (!defined('ABSPATH')) {
    exit;
}

final class Schema
{
    public const DB_VERSION = '1.6.1';
    public const OPTION_KEY = 'giapha_db_version';

    public static function personsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_persons';
    }

    public static function privateTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_person_private';
    }

    public static function relationshipsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_relationships';
    }

    public static function eventsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_events';
    }

    public static function galleryTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_gallery';
    }

    public static function galleryAlbumsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_gallery_albums';
    }

    public static function galleryPersonsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_gallery_persons';
    }

    public static function galleryAlbumPersonsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_gallery_album_persons';
    }

    public static function submissionsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_submissions';
    }

    public static function auditLogTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_audit_log';
    }

    public static function subscribersTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_subscribers';
    }

    public static function documentsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_documents';
    }

    public static function documentPagesTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_document_pages';
    }

    public static function personSourcesTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_person_sources';
    }

    public static function branchesTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_branches';
    }

    public static function branchManagersTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_branch_managers';
    }

    public static function gravePhotosTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_grave_photos';
    }

    public static function viewStatsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_view_stats';
    }

    public static function viewDedupeTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_view_dedupe';
    }

    public static function maybeUpgrade(): void
    {
        if (get_option(self::OPTION_KEY) === self::DB_VERSION) {
            return;
        }

        self::install();
    }

    public static function install(): void
    {
        global $wpdb;

        require_once ABSPATH . 'wp-admin/includes/upgrade.php';

        $charsetCollate = $wpdb->get_charset_collate();
        $persons        = self::personsTable();
        $private        = self::privateTable();
        $relationships  = self::relationshipsTable();
        $events         = self::eventsTable();
        $gallery        = self::galleryTable();
        $galleryAlbums       = self::galleryAlbumsTable();
        $galleryPersons      = self::galleryPersonsTable();
        $galleryAlbumPersons = self::galleryAlbumPersonsTable();
        $submissions    = self::submissionsTable();
        $auditLog       = self::auditLogTable();
        $subscribers    = self::subscribersTable();
        $documents      = self::documentsTable();
        $documentPages  = self::documentPagesTable();
        $personSources  = self::personSourcesTable();
        $branches       = self::branchesTable();
        $branchManagers = self::branchManagersTable();
        $gravePhotos    = self::gravePhotosTable();
        $viewStats      = self::viewStatsTable();
        $viewDedupe     = self::viewDedupeTable();

        $sql = [];

        $sql[] = "CREATE TABLE {$persons} (
            id CHAR(36) NOT NULL,
            full_name VARCHAR(200) NOT NULL,
            gender VARCHAR(10) NOT NULL,
            birth_year SMALLINT NULL,
            birth_month TINYINT NULL,
            birth_day TINYINT NULL,
            birth_time TIME NULL,
            death_year SMALLINT NULL,
            death_month TINYINT NULL,
            death_day TINYINT NULL,
            death_time TIME NULL,
            death_lunar_year SMALLINT NULL,
            death_lunar_month TINYINT NULL,
            death_lunar_day TINYINT NULL,
            is_deceased TINYINT(1) NOT NULL DEFAULT 0,
            status_confirmed TINYINT(1) NOT NULL DEFAULT 0,
            is_in_law TINYINT(1) NOT NULL DEFAULT 0,
            birth_order INT NULL,
            generation INT NULL,
            other_names TEXT NULL,
            avatar_path VARCHAR(255) NULL,
            note TEXT NULL,
            burial_place TEXT NULL,
            grave_area VARCHAR(200) NULL,
            grave_row VARCHAR(50) NULL,
            grave_number VARCHAR(50) NULL,
            grave_lat DECIMAL(10,7) NULL,
            grave_lng DECIMAL(10,7) NULL,
            grave_photo_path VARCHAR(255) NULL,
            search_text TEXT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY full_name (full_name(191)),
            KEY generation (generation),
            KEY gender (gender),
            KEY is_deceased (is_deceased),
            KEY birth_year (birth_year),
            KEY search_text (search_text(191))
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$private} (
            person_id CHAR(36) NOT NULL,
            phone_number VARCHAR(500) NULL,
            occupation VARCHAR(500) NULL,
            current_residence VARCHAR(500) NULL,
            residence_street VARCHAR(255) NULL,
            residence_old_ward_code VARCHAR(10) NULL,
            residence_new_ward_code VARCHAR(10) NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (person_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$relationships} (
            id CHAR(36) NOT NULL,
            type VARCHAR(20) NOT NULL,
            person_a CHAR(36) NOT NULL,
            person_b CHAR(36) NOT NULL,
            note TEXT NULL,
            status VARCHAR(12) NOT NULL DEFAULT 'active',
            ended_year SMALLINT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY pair_type (person_a, person_b, type),
            KEY person_b (person_b),
            KEY type (type)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$events} (
            id CHAR(36) NOT NULL,
            name VARCHAR(200) NOT NULL,
            content TEXT NULL,
            event_date DATE NOT NULL,
            location TEXT NULL,
            recurrence VARCHAR(20) NOT NULL DEFAULT 'none',
            created_by BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY event_date (event_date),
            KEY created_by (created_by)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$galleryAlbums} (
            id CHAR(36) NOT NULL,
            title VARCHAR(200) NOT NULL,
            description TEXT NULL,
            category VARCHAR(50) NULL,
            event_date DATE NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'approved',
            cover_id CHAR(36) NULL,
            submitter_name VARCHAR(100) NULL,
            submitter_contact VARCHAR(150) NULL,
            submitter_ip_hash CHAR(64) NULL,
            submission_id CHAR(36) NULL,
            created_by BIGINT UNSIGNED NULL,
            reviewed_by BIGINT UNSIGNED NULL,
            reviewed_at DATETIME NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY status (status),
            KEY category (category),
            KEY event_date (event_date),
            KEY created_at (created_at)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$gallery} (
            id CHAR(36) NOT NULL,
            album_id CHAR(36) NULL,
            sort_order INT NOT NULL DEFAULT 0,
            title VARCHAR(200) NOT NULL,
            description TEXT NULL,
            storage_path VARCHAR(255) NOT NULL,
            event_date DATE NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'approved',
            category VARCHAR(50) NULL,
            taken_at DATE NULL,
            thumb_path VARCHAR(255) NULL,
            width INT NULL,
            height INT NULL,
            bytes INT NULL,
            submitter_name VARCHAR(100) NULL,
            submitter_contact VARCHAR(150) NULL,
            submission_id CHAR(36) NULL,
            approved_by BIGINT UNSIGNED NULL,
            approved_at DATETIME NULL,
            created_by BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY album_lookup (album_id, sort_order),
            KEY created_at (created_at),
            KEY status (status),
            KEY category (category),
            KEY taken_at (taken_at)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$galleryPersons} (
            gallery_item_id CHAR(36) NOT NULL,
            person_id CHAR(36) NOT NULL,
            PRIMARY KEY  (gallery_item_id, person_id),
            KEY person_id (person_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$galleryAlbumPersons} (
            album_id CHAR(36) NOT NULL,
            person_id CHAR(36) NOT NULL,
            PRIMARY KEY  (album_id, person_id),
            KEY person_id (person_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$submissions} (
            id CHAR(36) NOT NULL,
            type VARCHAR(20) NOT NULL,
            target_id CHAR(36) NULL,
            payload LONGTEXT NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            submitter_user_id BIGINT UNSIGNED NULL,
            submitter_name VARCHAR(100) NOT NULL,
            submitter_contact VARCHAR(150) NULL,
            submitter_note TEXT NULL,
            ip_hash CHAR(64) NOT NULL,
            captcha_score DECIMAL(3,2) NULL,
            review_note TEXT NULL,
            reviewed_by BIGINT UNSIGNED NULL,
            reviewed_at DATETIME NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY status (status),
            KEY type (type),
            KEY created_at (created_at)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$auditLog} (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            entity_type VARCHAR(20) NOT NULL,
            entity_id CHAR(36) NOT NULL,
            action VARCHAR(20) NOT NULL,
            before_json LONGTEXT NULL,
            after_json LONGTEXT NULL,
            user_id BIGINT UNSIGNED NULL,
            source VARCHAR(20) NOT NULL DEFAULT 'app',
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY entity_lookup (entity_type, entity_id),
            KEY created_at (created_at)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$subscribers} (
            id CHAR(36) NOT NULL,
            email VARCHAR(190) NOT NULL,
            token CHAR(64) NOT NULL,
            confirmed_at DATETIME NULL,
            days_before VARCHAR(20) NOT NULL DEFAULT '7,1',
            notify_longevity TINYINT(1) NOT NULL DEFAULT 1,
            created_at DATETIME NOT NULL,
            unsubscribed_at DATETIME NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY email (email),
            KEY token (token)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$documents} (
            id CHAR(36) NOT NULL,
            title VARCHAR(255) NOT NULL,
            kind VARCHAR(30) NOT NULL DEFAULT 'gia_pha',
            author VARCHAR(200) NULL,
            date_text VARCHAR(100) NULL,
            description TEXT NULL,
            visibility VARCHAR(20) NOT NULL DEFAULT 'public',
            cover_page_id CHAR(36) NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY visibility (visibility),
            KEY kind (kind),
            KEY sort_order (sort_order)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$documentPages} (
            id CHAR(36) NOT NULL,
            document_id CHAR(36) NOT NULL,
            page_label VARCHAR(20) NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            storage_path VARCHAR(255) NOT NULL,
            thumb_path VARCHAR(255) NULL,
            width INT NULL,
            height INT NULL,
            transcript TEXT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY doc_order (document_id, sort_order),
            KEY doc_label (document_id, page_label)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$personSources} (
            id CHAR(36) NOT NULL,
            person_id CHAR(36) NOT NULL,
            document_id CHAR(36) NOT NULL,
            page_id CHAR(36) NULL,
            field VARCHAR(20) NOT NULL DEFAULT 'all',
            quote TEXT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY person_id (person_id),
            KEY document_id (document_id),
            KEY page_id (page_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$branches} (
            id CHAR(36) NOT NULL,
            name VARCHAR(200) NOT NULL,
            founder_person_id CHAR(36) NOT NULL,
            parent_branch_id CHAR(36) NULL,
            description TEXT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY founder_person_id (founder_person_id),
            KEY parent_branch_id (parent_branch_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$branchManagers} (
            branch_id CHAR(36) NOT NULL,
            user_id BIGINT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (branch_id, user_id),
            KEY user_id (user_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$gravePhotos} (
            id CHAR(36) NOT NULL,
            person_id CHAR(36) NOT NULL,
            path VARCHAR(255) NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_by BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY person_order (person_id, sort_order)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$viewStats} (
            object_type VARCHAR(16) NOT NULL,
            object_id VARCHAR(36) NOT NULL DEFAULT '',
            view_date DATE NOT NULL,
            views INT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY  (object_type, object_id, view_date),
            KEY type_date (object_type, view_date)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$viewDedupe} (
            hash CHAR(64) NOT NULL,
            view_date DATE NOT NULL,
            ip_key CHAR(24) NOT NULL DEFAULT '',
            obj_key CHAR(24) NOT NULL DEFAULT '',
            PRIMARY KEY  (hash),
            KEY view_date (view_date),
            KEY ip_date (ip_key, view_date, obj_key)
        ) ENGINE=InnoDB {$charsetCollate};";

        foreach ($sql as $statement) {
            dbDelta($statement);
        }

        // Ảnh cũ (trước 1.1.0) chắc chắn ở trạng thái approved
        $wpdb->query("UPDATE {$gallery} SET status = 'approved' WHERE status = '' OR status IS NULL");

        // R21 (DB 1.2.0): Chuyển ảnh lẻ chưa thuộc album sang album 1 ảnh (idempotent)
        self::migrateUngroupedPhotosToAlbums();

        // GP-11 (DB 1.3.0): Khởi tạo chi thật đầu tiên "Chi ông Hà Văn Hanh" (chạy 1 lần, idempotent)
        self::seedInitialBranchIfNeeded();

        // GP-17 (DB 1.5.0): Di chuyển grave_photo_path sang bảng wp_gp_grave_photos (idempotent)
        self::migrateLegacyGravePhotos();

        update_option(self::OPTION_KEY, self::DB_VERSION, true);
    }

    /**
     * Tạo chi mặc định "Chi ông Hà Văn Hanh" (khởi chi Hà Văn Hanh đời 12) nếu chưa có chi nào.
     * Chỉ chạy đúng 1 lần nhờ option cờ `giapha_branch_seeded_hanh`.
     */
    public static function seedInitialBranchIfNeeded(): bool
    {
        if (get_option('giapha_branch_seeded_hanh')) {
            return false;
        }
        global $wpdb;
        $branchesTable = self::branchesTable();
        $personsTable  = self::personsTable();

        $existingCount = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$branchesTable}");
        if ($existingCount > 0) {
            update_option('giapha_branch_seeded_hanh', '1', false);
            return false;
        }

        $hanhId = $wpdb->get_var(
            $wpdb->prepare("SELECT id FROM {$personsTable} WHERE full_name = %s ORDER BY generation ASC LIMIT 1", 'Hà Văn Hanh')
        );
        if (!is_string($hanhId) || $hanhId === '') {
            return false;
        }

        $now = current_time('mysql', true);
        $ok  = $wpdb->insert(
            $branchesTable,
            [
                'id'                => wp_generate_uuid4(),
                'name'              => __('Chi ông Hà Văn Hanh', 'laca'),
                'founder_person_id' => $hanhId,
                'parent_branch_id'  => null,
                'description'       => null,
                'sort_order'        => 0,
                'created_at'        => $now,
                'updated_at'        => $now,
            ],
            ['%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s']
        );

        if ($ok !== false) {
            update_option('giapha_branch_seeded_hanh', '1', false);
            return true;
        }
        return false;
    }

    /**
     * Mỗi ảnh hiện có chưa có `album_id` -> tạo 1 album 1 ảnh giữ nguyên tiêu đề, phân loại, ngày, trạng thái.
     * Idempotent: chạy nhiều lần chỉ xử lý ảnh chưa có album_id.
     */
    public static function migrateUngroupedPhotosToAlbums(): int
    {
        global $wpdb;
        $gallery = self::galleryTable();
        $albums  = self::galleryAlbumsTable();

        $rows = $wpdb->get_results(
            "SELECT * FROM {$gallery} WHERE album_id IS NULL OR album_id = '' ORDER BY created_at ASC",
            ARRAY_A
        );
        if (!is_array($rows) || $rows === []) {
            return 0;
        }

        $migrated = 0;
        foreach ($rows as $row) {
            $albumId   = wp_generate_uuid4();
            $createdAt = !empty($row['created_at']) ? (string) $row['created_at'] : gmdate('Y-m-d H:i:s');
            $evDate    = !empty($row['taken_at'])
                ? (string) $row['taken_at']
                : (!empty($row['event_date']) ? (string) $row['event_date'] : null);
            $status    = !empty($row['status']) ? (string) $row['status'] : 'approved';

            $ok = $wpdb->insert(
                $albums,
                [
                    'id'                => $albumId,
                    'title'             => (string) ($row['title'] ?? __('Ảnh tư liệu dòng họ', 'laca')),
                    'description'       => $row['description'] ?? null,
                    'category'          => $row['category'] ?? null,
                    'event_date'        => $evDate,
                    'status'            => $status,
                    'cover_id'          => (string) $row['id'],
                    'submitter_name'    => $row['submitter_name'] ?? null,
                    'submitter_contact' => $row['submitter_contact'] ?? null,
                    'submitter_ip_hash' => null,
                    'submission_id'     => $row['submission_id'] ?? null,
                    'created_by'        => isset($row['created_by']) && $row['created_by'] !== null ? (int) $row['created_by'] : null,
                    'reviewed_by'       => isset($row['approved_by']) && $row['approved_by'] !== null ? (int) $row['approved_by'] : null,
                    'reviewed_at'       => $row['approved_at'] ?? null,
                    'created_at'        => $createdAt,
                    'updated_at'        => $createdAt,
                ]
            );
            if ($ok !== false) {
                $wpdb->update(
                    $gallery,
                    ['album_id' => $albumId, 'sort_order' => 0],
                    ['id' => (string) $row['id']],
                    ['%s', '%d'],
                    ['%s']
                );
                $migrated++;
            }
        }

        return $migrated;
    }

    /**
     * Chuyển ảnh mộ đơn lẻ (`wp_gp_persons.grave_photo_path`) sang bảng `wp_gp_grave_photos` (sort_order=0).
     * Idempotent: không chèn trùng nếu đã tồn tại dòng cùng `person_id` và `path`.
     */
    public static function migrateLegacyGravePhotos(): int
    {
        global $wpdb;
        $personsTable = self::personsTable();
        $photosTable  = self::gravePhotosTable();

        $rows = $wpdb->get_results(
            "SELECT id, grave_photo_path, created_at FROM {$personsTable} WHERE grave_photo_path IS NOT NULL AND grave_photo_path <> ''",
            ARRAY_A
        );
        if (!is_array($rows) || $rows === []) {
            return 0;
        }

        $migrated = 0;
        foreach ($rows as $row) {
            $pid  = (string) ($row['id'] ?? '');
            $path = trim((string) ($row['grave_photo_path'] ?? ''));
            if ($pid === '' || $path === '') {
                continue;
            }
            $exists = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$photosTable} WHERE person_id = %s AND path = %s",
                    $pid,
                    $path
                )
            );
            if ($exists > 0) {
                continue;
            }
            $createdAt = !empty($row['created_at']) ? (string) $row['created_at'] : current_time('mysql', true);
            $ok = $wpdb->insert(
                $photosTable,
                [
                    'id'         => wp_generate_uuid4(),
                    'person_id'  => $pid,
                    'path'       => $path,
                    'sort_order' => 0,
                    'created_by' => null,
                    'created_at' => $createdAt,
                ],
                ['%s', '%s', '%s', '%d', '%s', '%s']
            );
            if ($ok !== false) {
                $migrated++;
            }
        }

        return $migrated;
    }
}
