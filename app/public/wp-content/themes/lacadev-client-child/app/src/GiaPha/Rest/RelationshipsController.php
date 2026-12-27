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
            $a    = isset($body['person_a']) && is_string($body['person_a']) ? trim($body['person_a']) : '';
            $b    = isset($body['person_b']) && is_string($body['person_b']) ? trim($body['person_b']) : '';
            $type = isset($body['type']) && is_string($body['type']) ? trim($body['type']) : '';
            if (
                $a === '' ||
                $b === '' ||
                !Capabilities::canEditPerson($uid, $a) ||
                !Capabilities::canEditPerson($uid, $b)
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
                if (is_array($p) && !empty($p['id']) && is_string($p['id'])) {
                    $newPersonIds[$p['id']] = true;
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
                $a    = isset($rel['person_a']) && is_string($rel['person_a']) ? trim($rel['person_a']) : '';
                $b    = isset($rel['person_b']) && is_string($rel['person_b']) ? trim($rel['person_b']) : '';
                $type = isset($rel['type']) && is_string($rel['type']) ? trim($rel['type']) : '';
                $aNew = isset($newPersonIds[$a]);
                $bNew = isset($newPersonIds[$b]);
                if (!$aNew && !Capabilities::canEditPerson($uid, $a)) {
                    return new WP_Error('giapha_forbidden', __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'), ['status' => 403]);
                }
                if (!$bNew && !Capabilities::canEditPerson($uid, $b)) {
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
}
