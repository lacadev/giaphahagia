<?php
/**
 * REST endpoints cho cài đặt dòng họ: PUT /settings/introduction & PUT /settings/kinship-terms.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Services\Validator;
use stdClass;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class SettingsController extends BaseController
{
    public const MAX_KINSHIP_ENTRIES = 200;
    public const MAX_KINSHIP_TERM    = 100;

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/settings/introduction', [
            'methods'             => WP_REST_Server::EDITABLE,
            'callback'            => [self::class, 'updateIntroduction'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/settings/kinship-terms', [
            'methods'             => WP_REST_Server::EDITABLE,
            'callback'            => [self::class, 'updateKinshipTerms'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/settings/options', [
            'methods'             => WP_REST_Server::EDITABLE,
            'callback'            => [self::class, 'updateOptions'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function updateIntroduction(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $raw   = $body['introduction'] ?? '';
        $clean = Validator::sanitizeMultiLine($raw, 'introduction', Validator::MAX_INTRO, false);
        if ($clean instanceof WP_Error) {
            return $clean;
        }

        $intro = $clean ?? '';
        SettingsRepository::saveIntroduction($intro);

        return new WP_REST_Response(['introduction' => $intro], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function updateKinshipTerms(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $termsInput = $body['kinship_terms'] ?? null;
        if (!is_array($termsInput)) {
            return Validator::invalid('kinship_terms', __('Danh sách xưng hô tuỳ chỉnh không hợp lệ.', 'laca'));
        }

        if (count($termsInput) > self::MAX_KINSHIP_ENTRIES) {
            return new WP_Error(
                'giapha_too_large',
                __('Số lượng danh xưng tuỳ chỉnh vượt quá giới hạn cho phép.', 'laca'),
                ['status' => 413]
            );
        }

        $clean = [];
        foreach ($termsInput as $k => $v) {
            if (!is_string($k)) {
                return Validator::invalid('kinship_terms', __('Khoá xưng hô không hợp lệ.', 'laca'));
            }
            $cleanKey = Validator::sanitizeSingleLine($k, 'kinship_terms', self::MAX_KINSHIP_TERM, true);
            if ($cleanKey instanceof WP_Error) {
                return $cleanKey;
            }
            $cleanVal = Validator::sanitizeSingleLine($v, 'kinship_terms', self::MAX_KINSHIP_TERM, false);
            if ($cleanVal instanceof WP_Error) {
                return $cleanVal;
            }
            if ($cleanVal !== null && $cleanVal !== $cleanKey) {
                $clean[$cleanKey] = $cleanVal;
            }
        }

        SettingsRepository::saveKinshipTerms($clean);

        return new WP_REST_Response([
            'kinship_terms' => empty($clean) ? new stdClass() : $clean,
        ], 200);
    }

    /**
     * Cập nhật các tuỳ chọn GP-08 / GP-09 (quyền riêng tư, đời bắt đầu, danh mục ảnh, TTL, rate limit).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function updateOptions(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $before      = SettingsRepository::get();
        $oldStart    = (int) ($before['generation_start'] ?? 1);
        $oldCats     = (array) ($before['gallery_categories'] ?? []);
        $oldDivDeath = !empty($before['include_divorced_in_death_calendar']);
        $saved       = SettingsRepository::saveOptions($body);
        $newStart    = (int) ($saved['generation_start'] ?? 1);
        $newCats     = (array) ($saved['gallery_categories'] ?? []);
        $newDivDeath = !empty($saved['include_divorced_in_death_calendar']);

        if ($newStart !== $oldStart) {
            \App\GiaPha\Services\GenerationService::syncAll($newStart);
            \App\GiaPha\Services\AuditLog::record(
                'settings',
                '00000000-0000-0000-0000-000000000000',
                'update',
                ['generation_start' => $oldStart],
                ['generation_start' => $newStart],
                'app'
            );
            \App\GiaPha\Frontend\PublicShortcodes::flushCache();
        }

        if ($newCats !== $oldCats) {
            \App\GiaPha\Services\AuditLog::record(
                'settings',
                '00000000-0000-0000-0000-000000000000',
                'update',
                ['gallery_categories' => $oldCats],
                ['gallery_categories' => $newCats],
                'app'
            );
            \App\GiaPha\Frontend\PublicShortcodes::flushCache();
        }

        if ($newDivDeath !== $oldDivDeath) {
            \App\GiaPha\Services\AuditLog::record(
                'settings',
                '00000000-0000-0000-0000-000000000000',
                'update',
                ['include_divorced_in_death_calendar' => $oldDivDeath],
                ['include_divorced_in_death_calendar' => $newDivDeath],
                'app'
            );
            \App\GiaPha\Services\DeathAnniversaryService::flushCache();
            \App\GiaPha\Frontend\PublicShortcodes::flushCache();
        }

        \App\GiaPha\Services\DataVersion::bump();

        return new WP_REST_Response($saved, 200);
    }
}
