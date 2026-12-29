<?php
/**
 * REST endpoints cho mối quan hệ: POST, POST /batch, PATCH, DELETE /giapha/v1/relationships.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Services\BranchService;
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
                'permission_callback' => [self::class, 'requireEditOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/batch', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'createBatch'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/replace', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'replace'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/bulk-link-parent', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'bulkLinkParent'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/relationships/(?P<id>' . self::UUID_PATTERN . ')', [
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
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);
    }

    /**
     * Tính loại quan hệ thực tế (kết hợp `type` và `child_kind`) TRƯỚC khi kiểm quyền chi / người khởi tổ.
     *
     * @param array<string, mixed> $item
     */
    private static function effectiveRelType(array $item): string
    {
        $type = isset($item['type']) && is_string($item['type']) ? trim($item['type']) : '';
        $ck   = isset($item['child_kind']) && is_string($item['child_kind']) ? trim($item['child_kind']) : '';
        if ($ck === 'nuoi') {
            return 'adopted_child';
        }
        if ($ck === 'roi' || $ck === 'ruot') {
            return 'biological_child';
        }
        return $type;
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

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $a     = isset($body['person_a']) && is_string($body['person_a']) ? trim($body['person_a']) : '';
            $b     = isset($body['person_b']) && is_string($body['person_b']) ? trim($body['person_b']) : '';
            $type  = self::effectiveRelType($body);
            $other = isset($body['other_parent_id']) && is_string($body['other_parent_id']) ? trim($body['other_parent_id']) : '';
            if (
                $a === '' ||
                $b === '' ||
                !Capabilities::canEditPerson($uid, $a) ||
                !Capabilities::canEditPerson($uid, $b) ||
                ($other !== '' && !Capabilities::canEditPerson($uid, $other))
            ) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Cả hai thành viên trong mối quan hệ phải thuộc chi bạn quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            if (($type === 'biological_child' || $type === 'adopted_child') && BranchService::isFounder($b)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Không thể gắn cha/mẹ cho người khởi chi vì nằm ngoài phạm vi chi của bạn.', 'laca'),
                    ['status' => 403]
                );
            }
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

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $newPersonIds = [];
            foreach ((array) ($body['persons'] ?? []) as $p) {
                if (!is_array($p)) {
                    continue;
                }
                if (!empty($p['temp_id']) && is_string($p['temp_id'])) {
                    $newPersonIds[trim($p['temp_id'])] = true;
                }
                if (!empty($p['id']) && is_string($p['id'])) {
                    $newPersonIds[trim($p['id'])] = true;
                }
            }
            $rels = (array) ($body['relationships'] ?? []);
            if ($rels === []) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Trưởng chi phải gắn thành viên mới với người thuộc chi mình quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            foreach ($rels as $rel) {
                if (!is_array($rel)) {
                    continue;
                }
                $a     = isset($rel['person_a']) && is_string($rel['person_a']) ? trim($rel['person_a']) : '';
                $b     = isset($rel['person_b']) && is_string($rel['person_b']) ? trim($rel['person_b']) : '';
                $other = isset($rel['other_parent_id']) && is_string($rel['other_parent_id']) ? trim($rel['other_parent_id']) : '';
                $type  = self::effectiveRelType($rel);
                $aNew  = isset($newPersonIds[$a]);
                $bNew  = isset($newPersonIds[$b]);
                if (!$aNew && !Capabilities::canEditPerson($uid, $a)) {
                    return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                }
                if (!$bNew && !Capabilities::canEditPerson($uid, $b)) {
                    return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                }
                if ($other !== '' && !isset($newPersonIds[$other]) && !Capabilities::canEditPerson($uid, $other)) {
                    return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                }
                if (($type === 'biological_child' || $type === 'adopted_child') && !$bNew && BranchService::isFounder($b)) {
                    return new WP_Error('giapha_forbidden', __('Không thể gắn cha/mẹ cho người khởi chi.', 'laca'), ['status' => 403]);
                }
            }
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

        $id  = (string) $request->get_param('id');
        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $rel = RelationshipRepository::findById($id);
            if ($rel === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
            }
            if (
                !Capabilities::canEditPerson($uid, (string) $rel['person_a']) ||
                !Capabilities::canEditPerson($uid, (string) $rel['person_b'])
            ) {
                return new WP_Error('giapha_forbidden', __('Bạn không có quyền sửa mối quan hệ ngoài chi của mình.', 'laca'), ['status' => 403]);
            }
        }

        return self::respond(MemberService::updateRelationship($id, $body), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $rel = RelationshipRepository::findById($id);
            if ($rel === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ.', 'laca'), ['status' => 404]);
            }
            if (
                !Capabilities::canEditPerson($uid, (string) $rel['person_a']) ||
                !Capabilities::canEditPerson($uid, (string) $rel['person_b'])
            ) {
                return new WP_Error('giapha_forbidden', __('Bạn không có quyền xoá mối quan hệ ngoài chi của mình.', 'laca'), ['status' => 403]);
            }
        }

        return self::respond(MemberService::deleteRelationship($id), 200);
    }

    /**
     * Thay thế 1 mối quan hệ cũ bằng 1 mối quan hệ mới trong cùng 1 transaction (GP-12 E.2).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function replace(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $oldId = isset($body['old_id']) && is_string($body['old_id']) ? trim($body['old_id']) : '';
            $old   = $oldId !== '' ? RelationshipRepository::findById($oldId) : null;
            if ($old === null) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy mối quan hệ cần thay thế.', 'laca'), ['status' => 404]);
            }
            if (
                !Capabilities::canEditPerson($uid, (string) $old['person_a']) ||
                !Capabilities::canEditPerson($uid, (string) $old['person_b'])
            ) {
                return new WP_Error('giapha_forbidden', __('Bạn không có quyền sửa mối quan hệ ngoài chi của mình.', 'laca'), ['status' => 403]);
            }

            $a    = isset($body['person_a']) && is_string($body['person_a']) ? trim($body['person_a']) : '';
            $b    = isset($body['person_b']) && is_string($body['person_b']) ? trim($body['person_b']) : '';
            $type = isset($body['type']) && is_string($body['type']) ? trim($body['type']) : '';
            $other = isset($body['other_parent_id']) && is_string($body['other_parent_id']) ? trim($body['other_parent_id']) : '';
            if (
                $a === '' ||
                $b === '' ||
                !Capabilities::canEditPerson($uid, $a) ||
                !Capabilities::canEditPerson($uid, $b) ||
                ($other !== '' && !Capabilities::canEditPerson($uid, $other))
            ) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Cả hai thành viên trong mối quan hệ mới phải thuộc chi bạn quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            if (($type === 'biological_child' || $type === 'adopted_child') && BranchService::isFounder($b)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Không thể gắn cha/mẹ cho người khởi chi vì nằm ngoài phạm vi chi của bạn.', 'laca'),
                    ['status' => 403]
                );
            }
        }

        return self::respond(MemberService::replaceRelationship($body), 200);
    }

    /**
     * Nối hàng loạt quan hệ cha/mẹ – con cho các trường hợp cha/mẹ chỉ có 1 vợ/chồng (GP-12 F.3).
     * Chỉ dành cho quản trị viên (cap giapha_manage).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function bulkLinkParent(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        return self::respond(MemberService::bulkLinkParent($body), 200);
    }
}
