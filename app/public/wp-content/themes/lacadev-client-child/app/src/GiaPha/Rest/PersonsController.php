<?php
/**
 * REST endpoints cho thành viên: GET/POST/PATCH/DELETE /giapha/v1/persons.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Services\BranchService;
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

        register_rest_route(self::REST_NAMESPACE, '/persons/quick-add', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'quickAdd'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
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
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteAvatar'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/grave-photo', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'uploadGravePhoto'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteGravePhoto'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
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
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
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
     * Thêm nhanh thành viên kèm quan hệ trong 1 transaction (GP-10 B).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function quickAdd(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $rel      = is_array($body['relation'] ?? null) ? $body['relation'] : [];
            $anchorId = isset($rel['anchor_id']) && is_string($rel['anchor_id']) ? trim($rel['anchor_id']) : '';
            $kind     = isset($rel['kind']) && is_string($rel['kind']) ? trim($rel['kind']) : '';
            if ($anchorId === '' || !Capabilities::canEditPerson($uid, $anchorId)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Thành viên này nằm ngoài phạm vi chi bạn quản lý. Vui lòng gửi đề xuất để duyệt.', 'laca'),
                    ['status' => 403]
                );
            }
            // Trưởng chi không được thêm cha/mẹ cho người khởi chi (vì cha/mẹ ở ngoài chi)
            if ($kind === 'parent' && BranchService::isFounder($anchorId)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Không thể thêm cha/mẹ cho người khởi chi vì ở ngoài phạm vi chi bạn quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            $otherParentId = isset($rel['other_parent_id']) && is_string($rel['other_parent_id'])
                ? trim($rel['other_parent_id'])
                : '';
            if ($otherParentId !== '' && !Capabilities::canEditPerson($uid, $otherParentId)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Cha/mẹ liên kết nằm ngoài phạm vi chi bạn quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
        }

        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::quickAdd($body, $canManagePrivate), 201);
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
        if (!Capabilities::canEditPerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền sửa thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::updatePerson($id, $body, $canManagePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Capabilities::canDeletePerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền xoá thành viên này (hoặc đây là người khởi chi).', 'laca'),
                ['status' => 403]
            );
        }

        $requireUnlinked = Validator::validateBool($request->get_param('require_unlinked'));
        return self::respond(MemberService::deletePerson($id, $requireUnlinked), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadAvatar(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Capabilities::canEditPerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền cập nhật ảnh cho thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $files = $request->get_file_params();
        $file  = $files['file'] ?? $files['avatar'] ?? null;
        if (!is_array($file)) {
            return Validator::invalid('file', __('Vui lòng chọn tệp ảnh để tải lên.', 'laca'));
        }

        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::uploadAvatar($id, $file, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteAvatar(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Capabilities::canEditPerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền xoá ảnh của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::deleteAvatar($id, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadGravePhoto(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Capabilities::canEditPerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền cập nhật ảnh mộ phần của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }
        $files = $request->get_file_params();
        $file  = $files['file'] ?? $files['photo'] ?? null;
        if (!is_array($file)) {
            return Validator::invalid('file', __('Vui lòng chọn tệp ảnh mộ phần để tải lên.', 'laca'));
        }
        $includePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::uploadGravePhoto($id, $file, $includePrivate), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteGravePhoto(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Capabilities::canEditPerson(get_current_user_id(), $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền xoá ảnh mộ phần của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }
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
