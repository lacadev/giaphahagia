<?php
/**
 * Đăng ký toàn bộ REST routes cho namespace giapha/v1.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

if (!defined('ABSPATH')) {
    exit;
}

final class RestRoutes
{
    public static function register(): void
    {
        BootstrapController::register();
        SnapshotController::register();
        PersonsController::register();
        RelationshipsController::register();
        MediaController::register();
        SettingsController::register();
        EventsController::register();
        UsersController::register();
        GalleryController::register();
        DataController::register();
        AuditController::register();
        SubmissionsController::register();
        RemindersController::register();
        BackupController::register();
        HealthController::register();
        BranchesController::register();
        DocumentsController::register();
        DvhcController::register();
        ViewsController::register();
        NotificationsController::register();
    }
}
