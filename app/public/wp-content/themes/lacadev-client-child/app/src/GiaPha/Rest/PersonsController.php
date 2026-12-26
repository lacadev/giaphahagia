<?php
/**
 * REST endpoints cho thành viên: GET/POST/PATCH/DELETE /giapha/v1/persons.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Services\GenerationService;
use App\GiaPha\Services\MemberService;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class PersonsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/persons', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireEdit'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/generations', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'updateGenerations'],
                'permission_callback' => [self::class, 'requireEdit'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/avatar', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'uploadAvatar'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteAvatar'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/grave-photo', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'uploadGravePhoto'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteGravePhoto'],
                'permission_callback' => [self::class, 'requireEdit'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'getOne'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => ['id' => self::uuidArg()],
            ],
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
                'args'                => [
                    'id'               => self::uuidArg(),
                    'require_unlinked' => [
                        'required' => false,
                        'type'     => 'boolean',
                        'default'  => false,
                    ],
                ],
            ],
        ]);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function getOne(WP_REST_Request $request)
    {
        $id             = (string) $request->get_param('id');
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        $res            = self::respond(MemberService::getPerson($id, $includePrivate), 200);
        if ($res instanceof WP_REST_Response) {
            return self::maybeMarkOfflineCacheable($res);
        }
        return $res;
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

        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::createPerson($body, $canManagePrivate), 201);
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

        $id               = (string) $request->get_param('id');
        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::updatePerson($id, $body, $canManagePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id              = (string) $request->get_param('id');
        $requireUnlinked = Validator::validateBool($request->get_param('require_unlinked'));
        return self::respond(MemberService::deletePerson($id, $requireUnlinked), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadAvatar(WP_REST_Request $request)
    {
        $files = $request->get_file_params();
        $file  = $files['file'] ?? $files['avatar'] ?? null;
        if (!is_array($file)) {
            return Validator::invalid('file', __('Vui lòng chọn tệp ảnh để tải lên.', 'laca'));
        }

        $id             = (string) $request->get_param('id');
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::uploadAvatar($id, $file, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteAvatar(WP_REST_Request $request)
    {
        $id             = (string) $request->get_param('id');
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::deleteAvatar($id, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadGravePhoto(WP_REST_Request $request)
    {
        $files = $request->get_file_params();
        $file  = $files['file'] ?? $files['photo'] ?? null;
        if (!is_array($file)) {
            return Validator::invalid('file', __('Vui lòng chọn tệp ảnh mộ phần để tải lên.', 'laca'));
        }
        $id             = (string) $request->get_param('id');
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::uploadGravePhoto($id, $file, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteGravePhoto(WP_REST_Request $request)
    {
        $id             = (string) $request->get_param('id');
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::deleteGravePhoto($id, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function updateGenerations(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $updates = isset($body['updates']) && is_array($body['updates']) ? $body['updates'] : null;
        if ($updates === null) {
            return Validator::invalid('updates', __('Danh sách cập nhật thế hệ không hợp lệ.', 'laca'));
        }

        return self::respond(GenerationService::updateBatch($updates), 200);
    }
}
