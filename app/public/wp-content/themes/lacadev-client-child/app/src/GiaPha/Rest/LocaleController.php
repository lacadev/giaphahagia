<?php
/**
 * REST endpoint POST /giapha/v1/me/locale để người dùng đổi ngôn ngữ hiển thị.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class LocaleController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/me/locale', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'update'],
            'permission_callback' => [self::class, 'requireLoggedIn'],
        ]);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $raw = isset($body['locale']) && is_string($body['locale']) ? trim($body['locale']) : null;
        if ($raw === null || !in_array($raw, ['', 'vi', 'en', 'en_US'], true)) {
            return new WP_Error(
                'giapha_invalid',
                __('Ngôn ngữ không hợp lệ.', 'laca'),
                ['status' => 400, 'field' => 'locale']
            );
        }

        $wpLocale = ($raw === 'en' || $raw === 'en_US') ? 'en_US' : '';
        update_user_meta(get_current_user_id(), 'locale', $wpLocale);

        return new WP_REST_Response([
            'locale' => $wpLocale === 'en_US' ? 'en_US' : 'vi',
        ], 200);
    }
}
