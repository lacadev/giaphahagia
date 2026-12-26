<?php
/**
 * REST endpoints cho sao lưu tự động (admin) & xuất GEDCOM 5.5.1 (GP-08 P6):
 * - GET  /giapha/v1/backups          (admin giapha_manage)
 * - POST /giapha/v1/backups/run      (admin giapha_manage — "Sao lưu ngay")
 * - GET  /giapha/v1/backups/download (admin giapha_manage — stream zip)
 * - GET  /giapha/v1/export/gedcom    (requireView — stream .ged UTF-8)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Services\AutoBackupService;
use App\GiaPha\Services\GedcomExporter;
use WP_Error;
use WP_HTTP_Response;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class BackupController extends BaseController
{
    private static ?string $pendingZipPath = null;
    private static ?string $pendingGedcom  = null;

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/backups', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'index'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/backups/run', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'runNow'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/backups/download', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'download'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/export/gedcom', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'exportGedcom'],
            'permission_callback' => [self::class, 'requireView'],
        ]);
    }

    public static function index(): WP_REST_Response
    {
        return new WP_REST_Response(AutoBackupService::listBackups(), 200);
    }

    public static function runNow()
    {
        $res = AutoBackupService::runDailyBackup();
        return self::fromResult($res, 201);
    }

    public static function download(WP_REST_Request $request)
    {
        self::$pendingZipPath = null;
        $file                 = (string) ($request->get_param('file') ?? '');
        $path                 = AutoBackupService::resolveSafePath($file);
        if ($path === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tệp sao lưu.', 'laca'), ['status' => 404]);
        }

        self::$pendingZipPath = $path;
        return new WP_REST_Response(['ok' => true], 200);
    }

    public static function exportGedcom(): WP_REST_Response
    {
        self::$pendingGedcom = GedcomExporter::export();
        return new WP_REST_Response(['ok' => true], 200);
    }

    public static function serveBinary(bool $served, WP_HTTP_Response $result, WP_REST_Request $request): bool
    {
        if ($served) {
            return true;
        }

        $route = $request->get_route();
        if ($route === '/' . self::REST_NAMESPACE . '/backups/download' && self::$pendingZipPath !== null) {
            $abs                  = self::$pendingZipPath;
            self::$pendingZipPath = null;
            if (!is_readable($abs)) {
                status_header(404);
                return true;
            }
            status_header(200);
            header('Content-Type: application/zip');
            header('Content-Disposition: attachment; filename="' . basename($abs) . '"');
            header('Content-Length: ' . (string) filesize($abs));
            header('Cache-Control: private, no-store');
            readfile($abs);
            return true;
        }

        if ($route === '/' . self::REST_NAMESPACE . '/export/gedcom' && self::$pendingGedcom !== null) {
            $content             = self::$pendingGedcom;
            self::$pendingGedcom = null;
            $fname               = 'giapha-' . gmdate('Ymd') . '.ged';
            status_header(200);
            header('Content-Type: text/plain; charset=utf-8');
            header('Content-Disposition: attachment; filename="' . $fname . '"');
            header('Content-Length: ' . (string) strlen($content));
            header('Cache-Control: private, no-store');
            echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
            return true;
        }

        return false;
    }
}
