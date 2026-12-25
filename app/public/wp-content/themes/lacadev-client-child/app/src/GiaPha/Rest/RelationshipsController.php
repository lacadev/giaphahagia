<?php
/**
 * REST endpoints cho mối quan hệ: POST, POST /batch, PATCH, DELETE /giapha/v1/relationships.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Services\MemberService;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class RelationshipsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/relationships', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireEdit'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/batch', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'createBatch'],
                'permission_callback' => [self::class, 'requireEdit'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'update'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function create(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        return self::respond(MemberService::createRelationship($body), 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function createBatch(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::createBatch($body, $canManagePrivate), 201);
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

        $id = (string) $request->get_param('id');
        return self::respond(MemberService::updateRelationship($id, $body), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        return self::respond(MemberService::deleteRelationship($id), 200);
    }
}
