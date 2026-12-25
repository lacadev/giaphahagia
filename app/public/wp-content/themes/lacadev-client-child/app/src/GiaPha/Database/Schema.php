<?php
/**
 * Khởi tạo và nâng cấp 6 bảng dữ liệu gia phả (wp_gp_*) bằng dbDelta.
 *
 * Ported from giapha-os docs/schema.sql (Copyright (c) 2026 HomieLab, MIT License).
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
    public const DB_VERSION = '1.0.0';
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

    public static function galleryPersonsTable(): string
    {
        global $wpdb;
        return $wpdb->prefix . 'gp_gallery_persons';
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
        $galleryPersons = self::galleryPersonsTable();

        $sql = [];

        $sql[] = "CREATE TABLE {$persons} (
            id CHAR(36) NOT NULL,
            full_name VARCHAR(200) NOT NULL,
            gender VARCHAR(10) NOT NULL,
            birth_year SMALLINT NULL,
            birth_month TINYINT NULL,
            birth_day TINYINT NULL,
            death_year SMALLINT NULL,
            death_month TINYINT NULL,
            death_day TINYINT NULL,
            death_lunar_year SMALLINT NULL,
            death_lunar_month TINYINT NULL,
            death_lunar_day TINYINT NULL,
            is_deceased TINYINT(1) NOT NULL DEFAULT 0,
            is_in_law TINYINT(1) NOT NULL DEFAULT 0,
            birth_order INT NULL,
            generation INT NULL,
            other_names TEXT NULL,
            avatar_path VARCHAR(255) NULL,
            note TEXT NULL,
            burial_place TEXT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY full_name (full_name(191)),
            KEY generation (generation),
            KEY gender (gender),
            KEY is_deceased (is_deceased),
            KEY birth_year (birth_year)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$private} (
            person_id CHAR(36) NOT NULL,
            phone_number VARCHAR(500) NULL,
            occupation VARCHAR(500) NULL,
            current_residence VARCHAR(500) NULL,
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

        $sql[] = "CREATE TABLE {$gallery} (
            id CHAR(36) NOT NULL,
            title VARCHAR(200) NOT NULL,
            description TEXT NULL,
            storage_path VARCHAR(255) NOT NULL,
            event_date DATE NULL,
            created_by BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY  (id),
            KEY created_at (created_at)
        ) ENGINE=InnoDB {$charsetCollate};";

        $sql[] = "CREATE TABLE {$galleryPersons} (
            gallery_item_id CHAR(36) NOT NULL,
            person_id CHAR(36) NOT NULL,
            PRIMARY KEY  (gallery_item_id, person_id),
            KEY person_id (person_id)
        ) ENGINE=InnoDB {$charsetCollate};";

        foreach ($sql as $statement) {
            dbDelta($statement);
        }

        update_option(self::OPTION_KEY, self::DB_VERSION, true);
    }
}
