<?php
/**
 * REST endpoints quản lý Chi họ & phân công trưởng chi (GP-11 C).
 *
 * - GET  /giapha/v1/branches                  (requireView; kèm managers nếu giapha_manage)
 * - POST /giapha/v1/branches                  (requireManage)
 * - PATCH /giapha/v1/branches/{id}            (requireManage)
 * - DELETE /giapha/v1/branches/{id}           (requireManage — không xoá thành viên)
 * - PUT  /giapha/v1/branches/{id}/managers    (requireManage — gán danh sách user_id trưởng chi)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\BranchRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Services\AuditLog;
use App\GiaPha\Services\BranchService;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class BranchesController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/branches', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireView'],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/branches/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'update'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/branches/(?P<id>' . self::UUID_PATTERN . ')/managers', [
            [
                'methods'             => WP_REST_Server::EDITABLE,
                'callback'            => [self::class, 'setManagers'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);
    }

    public static function index(): WP_REST_Response
    {
        $canManage   = Capabilities::can(Capabilities::CAP_MANAGE);
        $computed    = BranchService::getComputed();
        $branches    = $computed['branches'] ?? [];
        $membersMap  = $computed['branch_to_members'] ?? [];
        $managersMap = $canManage ? BranchRepository::findAllManagersMap() : [];

        // Nạp thông tin hiển thị user cho trưởng chi bằng 1 query get_users nếu cần
        $userInfoMap = [];
        if ($canManage && $managersMap !== []) {
            $allUids = [];
            foreach ($managersMap as $uids) {
                foreach ($uids as $uid) {
                    $allUids[$uid] = true;
                }
            }
            if ($allUids !== []) {
                $users = get_users(['include' => array_keys($allUids)]);
                foreach ($users as $u) {
                    $userInfoMap[(int) $u->ID] = [
                        'id'           => (int) $u->ID,
                        'display_name' => (string) $u->display_name,
                        'email'        => (string) $u->user_email,
                    ];
                }
            }
        }

        $items = [];
        foreach ($branches as $b) {
            $bid              = (string) $b['id'];
            $b['member_count'] = count($membersMap[$bid] ?? []);
            if ($canManage) {
                $mgrs = [];
                foreach ($managersMap[$bid] ?? [] as $uid) {
                    if (isset($userInfoMap[$uid])) {
                        $mgrs[] = $userInfoMap[$uid];
                    }
                }
                $b['managers'] = $mgrs;
            }
            $items[] = $b;
        }

        $res = new WP_REST_Response(['items' => $items], 200);
        return self::maybeMarkOfflineCacheable($res);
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

        $name = Validator::sanitizeSingleLine($body['name'] ?? null, 'name', 200, true);
        if ($name instanceof WP_Error) {
            return $name;
        }

        $founderId = isset($body['founder_person_id']) && is_string($body['founder_person_id'])
            ? trim($body['founder_person_id'])
            : '';
        if (!Validator::isUuid($founderId) || !PersonRepository::exists($founderId)) {
            return Validator::invalid('founder_person_id', __('Người khởi chi không hợp lệ hoặc không tồn tại.', 'laca'));
        }

        $parentBranchId = null;
        if (isset($body['parent_branch_id']) && is_string($body['parent_branch_id']) && trim($body['parent_branch_id']) !== '') {
            $parentBranchId = trim($body['parent_branch_id']);
            if (!Validator::isUuid($parentBranchId) || BranchRepository::findById($parentBranchId) === null) {
                return Validator::invalid('parent_branch_id', __('Chi cha không tồn tại.', 'laca'));
            }
        }

        $desc = Validator::sanitizeMultiLine($body['description'] ?? null, 'description', 1000, false);
        if ($desc instanceof WP_Error) {
            return $desc;
        }

        $sortOrder = isset($body['sort_order']) && is_numeric($body['sort_order']) ? (int) $body['sort_order'] : 0;

        $created = BranchRepository::insert([
            'name'              => $name,
            'founder_person_id' => $founderId,
            'parent_branch_id'  => $parentBranchId,
            'description'       => $desc,
            'sort_order'        => $sortOrder,
        ]);
        if ($created instanceof WP_Error) {
            return $created;
        }

        AuditLog::record('branch', (string) $created['id'], 'create', null, $created, 'app');
        BranchService::flushCache();
        DataVersion::bump();

        return new WP_REST_Response(BranchRepository::formatForApi($created), 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = BranchRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy chi họ.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $patch = [];
        if (array_key_exists('name', $body)) {
            $name = Validator::sanitizeSingleLine($body['name'], 'name', 200, true);
            if ($name instanceof WP_Error) {
                return $name;
            }
            $patch['name'] = $name;
        }
        if (array_key_exists('founder_person_id', $body)) {
            $founderId = is_string($body['founder_person_id']) ? trim($body['founder_person_id']) : '';
            if (!Validator::isUuid($founderId) || !PersonRepository::exists($founderId)) {
                return Validator::invalid('founder_person_id', __('Người khởi chi không hợp lệ hoặc không tồn tại.', 'laca'));
            }
            $patch['founder_person_id'] = $founderId;
        }
        if (array_key_exists('parent_branch_id', $body)) {
            $pid = is_string($body['parent_branch_id']) ? trim($body['parent_branch_id']) : '';
            if ($pid === '') {
                $patch['parent_branch_id'] = null;
            } else {
                if ($pid === $id) {
                    return Validator::invalid('parent_branch_id', __('Chi họ không thể là chi cha của chính mình.', 'laca'));
                }
                if (!Validator::isUuid($pid) || BranchRepository::findById($pid) === null) {
                    return Validator::invalid('parent_branch_id', __('Chi cha không tồn tại.', 'laca'));
                }
                // Chặn vòng lặp chi cha/chi con
                $computed = BranchService::getComputed();
                $desc     = $computed['branch_descendants'][$id] ?? [$id];
                if (in_array($pid, $desc, true)) {
                    return Validator::invalid('parent_branch_id', __('Không thể chọn chi con làm chi cha.', 'laca'));
                }
                $patch['parent_branch_id'] = $pid;
            }
        }
        if (array_key_exists('description', $body)) {
            $desc = Validator::sanitizeMultiLine($body['description'], 'description', 1000, false);
            if ($desc instanceof WP_Error) {
                return $desc;
            }
            $patch['description'] = $desc;
        }
        if (array_key_exists('sort_order', $body) && is_numeric($body['sort_order'])) {
            $patch['sort_order'] = (int) $body['sort_order'];
        }

        $updated = BranchRepository::update($id, $patch);
        if ($updated instanceof WP_Error) {
            return $updated;
        }

        AuditLog::record('branch', $id, 'update', $existing, $updated, 'app');
        BranchService::flushCache();
        DataVersion::bump();

        return new WP_REST_Response(BranchRepository::formatForApi($updated), 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = BranchRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy chi họ.', 'laca'), ['status' => 404]);
        }

        BranchRepository::delete($id);
        AuditLog::record('branch', $id, 'delete', $existing, null, 'app');
        BranchService::flushCache();
        DataVersion::bump();

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    /**
     * Gán danh sách trưởng chi (user_ids) cho 1 chi họ.
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function setManagers(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = BranchRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy chi họ.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $rawIds = $body['user_ids'] ?? null;
        if (!is_array($rawIds)) {
            return Validator::invalid('user_ids', __('Danh sách tài khoản trưởng chi không hợp lệ.', 'laca'));
        }

        $validIds = [];
        foreach ($rawIds as $rawUid) {
            $uid = is_numeric($rawUid) ? (int) $rawUid : 0;
            if ($uid <= 0) {
                continue;
            }
            $u = get_user_by('id', $uid);
            if (!$u || !AccountStatus::isActive($uid) || !user_can($uid, Capabilities::CAP_VIEW)) {
                return Validator::invalid(
                    'user_ids',
                    __('Chỉ có thể gán tài khoản thành viên đã được duyệt làm trưởng chi.', 'laca')
                );
            }
            $validIds[] = $uid;
        }

        $before = BranchRepository::findAllManagersMap()[$id] ?? [];
        BranchRepository::setManagers($id, $validIds);
        AuditLog::record('branch_managers', $id, 'update', ['user_ids' => $before], ['user_ids' => $validIds], 'app');
        BranchService::flushCache();
        DataVersion::bump();

        return new WP_REST_Response([
            'branch_id' => $id,
            'user_ids'  => array_values(array_unique($validIds)),
        ], 200);
    }
}
