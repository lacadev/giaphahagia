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

        register_rest_route(self::REST_NAMESPACE, '/persons/reorder-children', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'reorderChildren'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/restore', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'restore'],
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

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/grave-photos', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'listGravePhotos'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'uploadGravePhotos'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/grave-photos/order', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'reorderGravePhotos'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(
            self::REST_NAMESPACE,
            '/persons/(?P<id>' . self::UUID_PATTERN . ')/grave-photos/(?P<photo_id>' . self::UUID_PATTERN . ')',
            [
                [
                    'methods'             => WP_REST_Server::DELETABLE,
                    'callback'            => [self::class, 'deleteGravePhotoItem'],
                    'permission_callback' => [self::class, 'requireEditOrBranch'],
                    'args'                => [
                        'id'       => self::uuidArg(),
                        'photo_id' => self::uuidArg(),
                    ],
                ],
            ]
        );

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
            // Trưởng chi không được thêm cha/mẹ hoặc anh/chị/em cho người khởi chi (vì cha/mẹ ở ngoài chi — T4)
            if (($kind === 'parent' || $kind === 'sibling') && BranchService::isFounder($anchorId)) {
                return new WP_Error(
                    'giapha_forbidden',
                    $kind === 'sibling'
                        ? __('Không thể thêm anh/chị/em cho người khởi chi vì cha/mẹ nằm ngoài phạm vi chi bạn quản lý.', 'laca')
                        : __('Không thể thêm cha/mẹ cho người khởi chi vì ở ngoài phạm vi chi bạn quản lý.', 'laca'),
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
            $marryParentId = isset($rel['marry_existing_parent_id']) && is_string($rel['marry_existing_parent_id'])
                ? trim($rel['marry_existing_parent_id'])
                : '';
            if ($marryParentId !== '' && !Capabilities::canEditPerson($uid, $marryParentId)) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Cha/mẹ kết hôn cùng nằm ngoài phạm vi chi bạn quản lý.', 'laca'),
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
        $includePrivate  = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::deletePerson($id, $requireUnlinked, $includePrivate), 200);
    }

    /**
     * Đổi thứ tự sinh (birth_order) các con trong 1 transaction (GP-12 E.2).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function reorderChildren(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $idsToCheck = [];
            if (isset($body['items']) && is_array($body['items'])) {
                foreach ($body['items'] as $it) {
                    if (is_array($it) && isset($it['id']) && is_string($it['id'])) {
                        $idsToCheck[] = trim($it['id']);
                    }
                }
            } elseif (isset($body['ordered_ids']) && is_array($body['ordered_ids'])) {
                foreach ($body['ordered_ids'] as $rawId) {
                    if (is_string($rawId)) {
                        $idsToCheck[] = trim($rawId);
                    }
                }
            }
            if ($idsToCheck === []) {
                return Validator::invalid('ordered_ids', __('Thiếu danh sách thứ tự con cần cập nhật.', 'laca'));
            }
            foreach ($idsToCheck as $pid) {
                if (!Capabilities::canEditPerson($uid, $pid)) {
                    return new WP_Error(
                        'giapha_forbidden',
                        __('Bạn chỉ có quyền sắp xếp thứ tự con thuộc chi mình quản lý.', 'laca'),
                        ['status' => 403]
                    );
                }
            }
        }

        return self::respond(MemberService::reorderChildren($body), 200);
    }

    /**
     * Khôi phục thành viên vừa xoá (cùng quyền với xoá, giữ nguyên id, huỷ hẹn xoá ảnh, GP-12 E.3).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function restore(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $uid = get_current_user_id();
        if (!Capabilities::can(Capabilities::CAP_EDIT, $uid)) {
            $personRaw = isset($body['person']) && is_array($body['person']) ? $body['person'] : [];
            $pid       = isset($personRaw['id']) && is_string($personRaw['id']) ? trim($personRaw['id']) : '';
            $relsRaw   = isset($body['relationships']) && is_array($body['relationships']) ? $body['relationships'] : [];
            if ($pid === '' || $relsRaw === []) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Trưởng chi chỉ có thể khôi phục thành viên có quan hệ thuộc chi mình quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            $linkedInBranch = false;
            foreach ($relsRaw as $rel) {
                if (!is_array($rel)) {
                    continue;
                }
                $a    = isset($rel['person_a']) && is_string($rel['person_a']) ? trim($rel['person_a']) : '';
                $b    = isset($rel['person_b']) && is_string($rel['person_b']) ? trim($rel['person_b']) : '';
                $type = isset($rel['type']) && is_string($rel['type']) ? trim($rel['type']) : '';
                $otherId = $a === $pid ? $b : ($b === $pid ? $a : '');
                if ($otherId === '' || !Capabilities::canEditPerson($uid, $otherId)) {
                    return new WP_Error(
                        'giapha_forbidden',
                        __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'),
                        ['status' => 403]
                    );
                }
                if (($type === 'biological_child' || $type === 'adopted_child') && $b === $otherId && BranchService::isFounder($otherId)) {
                    return new WP_Error(
                        'giapha_forbidden',
                        __('Không thể khôi phục quan hệ cha/mẹ cho người khởi chi.', 'laca'),
                        ['status' => 403]
                    );
                }
                $linkedInBranch = true;
            }
            if (!$linkedInBranch) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Bạn không có quyền khôi phục thành viên này.', 'laca'),
                    ['status' => 403]
                );
            }
        }

        $canManagePrivate = Capabilities::can(Capabilities::CAP_MANAGE);
        return self::respond(MemberService::restorePerson($body, $canManagePrivate), 201);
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
     * GET /persons/{id}/grave-photos (GP-17 K3).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function listGravePhotos(WP_REST_Request $request)
    {
        $id            = (string) $request->get_param('id');
        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
        $res           = self::respond(MemberService::listGravePhotos($id, $signingUserId), 200);
        if ($res instanceof WP_REST_Response) {
            return self::maybeMarkOfflineCacheable($res);
        }
        return $res;
    }

    /**
     * POST /persons/{id}/grave-photos — multipart nhiều `files[]` (hoặc `file`) (GP-17 K3).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadGravePhotos(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $uid = get_current_user_id();
        if (!Capabilities::canEditPerson($uid, $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền cập nhật ảnh mộ phần của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $fileParams = $request->get_file_params();
        $normalized = self::normalizeUploadedFiles($fileParams);
        if ($normalized === []) {
            return Validator::invalid('files', __('Vui lòng chọn ít nhất một tệp ảnh mộ phần.', 'laca'));
        }

        return self::respond(MemberService::addGravePhotos($id, $normalized, $uid), 201);
    }

    /**
     * DELETE /persons/{id}/grave-photos/{photo_id} (GP-17 K3).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteGravePhotoItem(WP_REST_Request $request)
    {
        $id      = (string) $request->get_param('id');
        $photoId = (string) $request->get_param('photo_id');
        $uid     = get_current_user_id();
        if (!Capabilities::canEditPerson($uid, $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền xoá ảnh mộ phần của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        return self::respond(MemberService::deleteGravePhotoItem($id, $photoId, $uid), 200);
    }

    /**
     * PATCH /persons/{id}/grave-photos/order — body `{ids: [...]}` (GP-17 K3).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function reorderGravePhotos(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $uid = get_current_user_id();
        if (!Capabilities::canEditPerson($uid, $id)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền sắp xếp ảnh mộ phần của thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }
        $ids = isset($body['ids']) && is_array($body['ids']) ? $body['ids'] : null;
        if ($ids === null) {
            return Validator::unprocessable('ids', __('Danh sách thứ tự ảnh mộ phần không hợp lệ.', 'laca'));
        }

        return self::respond(MemberService::reorderGravePhotos($id, $ids, $uid), 200);
    }

    /**
     * Chuẩn hoá mảng tệp từ multipart `files[]` / `files` / `file` / `photo`.
     *
     * @param array<string, mixed> $fileParams
     * @return array<int, array<string, mixed>>
     */
    private static function normalizeUploadedFiles(array $fileParams): array
    {
        $raw = $fileParams['files'] ?? $fileParams['file'] ?? $fileParams['photo'] ?? null;
        if (!is_array($raw)) {
            return [];
        }
        if (isset($raw['name']) && is_array($raw['name'])) {
            $list  = [];
            $count = count($raw['name']);
            for ($i = 0; $i < $count; $i++) {
                $list[] = [
                    'name'     => (string) ($raw['name'][$i] ?? ''),
                    'type'     => (string) ($raw['type'][$i] ?? ''),
                    'tmp_name' => (string) ($raw['tmp_name'][$i] ?? ''),
                    'error'    => (int) ($raw['error'][$i] ?? UPLOAD_ERR_NO_FILE),
                    'size'     => (int) ($raw['size'][$i] ?? 0),
                ];
            }
            return $list;
        }
        if (isset($raw['tmp_name']) && is_string($raw['tmp_name'])) {
            return [$raw];
        }
        return [];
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
