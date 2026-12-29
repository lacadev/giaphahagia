<?php
/**
 * REST endpoints cho đóng góp công khai (không cần đăng ký) + hàng đợi kiểm duyệt (GP-08 P3).
 *
 * - GET  /giapha/v1/guest-token?action=...       (công khai — sinh form_token ký HMAC + siteKey reCAPTCHA)
 * - POST /giapha/v1/submissions                  (công khai — GuestGuard; type=new_person|edit_person)
 * - GET  /giapha/v1/submissions                  (admin giapha_manage — danh sách chờ duyệt)
 * - POST /giapha/v1/submissions/{id}/approve     (admin giapha_manage)
 * - POST /giapha/v1/submissions/{id}/reject      (admin giapha_manage)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Security\GuestGuard;
use App\GiaPha\Services\AutoBackupService;
use App\GiaPha\Services\SubmissionService;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class SubmissionsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/guest-token', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'guestToken'],
            'permission_callback' => [self::class, 'requireView'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/submissions', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'submit'],
                'permission_callback' => [self::class, 'allowGuestOrMember'],
            ],
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireManageOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/submissions/(?P<id>' . self::UUID_PATTERN . ')/approve', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'approve'],
            'permission_callback' => [self::class, 'requireManageOrBranch'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/submissions/(?P<id>' . self::UUID_PATTERN . ')/reject', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'reject'],
            'permission_callback' => [self::class, 'requireManageOrBranch'],
        ]);
    }

    /**
     * Cho phép khách (khi công khai bật) hoặc thành viên đang hoạt động có quyền giapha_view gửi đóng góp (GP-08b S4).
     *
     * @return bool|WP_Error
     */
    public static function allowGuestOrMember()
    {
        if (PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW)) {
            return true;
        }
        return self::requireCap(Capabilities::CAP_VIEW);
    }

    public static function guestToken(WP_REST_Request $request): WP_REST_Response
    {
        $action = sanitize_key((string) ($request->get_param('action') ?: 'submission'));
        $cfg    = GuestGuard::getRecaptchaConfig();

        $res = new WP_REST_Response([
            'action'               => $action,
            'form_token'           => GuestGuard::issueFormToken($action),
            'recaptcha_configured' => $cfg['configured'],
            'recaptcha_site_key'   => $cfg['configured'] ? $cfg['site_key'] : '',
        ], 200);
        $res->header('Cache-Control', 'no-store');
        return $res;
    }

    public static function submit(WP_REST_Request $request)
    {
        // Hỗ trợ cả JSON lẫn multipart/form-data (khi có ảnh chân dung đính kèm)
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error || $body === []) {
            $body = $request->get_body_params();
            if (!is_array($body)) {
                $body = [];
            }
            if (isset($body['payload']) && is_string($body['payload'])) {
                $decoded = json_decode(wp_unslash($body['payload']), true);
                if (is_array($decoded)) {
                    $body = array_merge($body, $decoded);
                }
            }
            foreach (['person', 'relations', 'fields'] as $jsonKey) {
                if (isset($body[$jsonKey]) && is_string($body[$jsonKey])) {
                    $decoded = json_decode(wp_unslash($body[$jsonKey]), true);
                    if (is_array($decoded)) {
                        $body[$jsonKey] = $decoded;
                    }
                }
            }
        }

        $type = sanitize_key((string) ($body['type'] ?? SubmissionService::TYPE_NEW_PERSON));
        if (!in_array($type, [SubmissionService::TYPE_NEW_PERSON, SubmissionService::TYPE_EDIT_PERSON], true)) {
            return Validator::invalid('type', __('Loại đóng góp không hợp lệ.', 'laca'));
        }

        $guardAction = $type === SubmissionService::TYPE_EDIT_PERSON ? 'edit_person' : 'new_person';
        $guard       = GuestGuard::verify($guardAction, $request, ['rate_bucket' => 'submissions']);
        if ($guard instanceof WP_Error) {
            return $guard;
        }

        if ($type === SubmissionService::TYPE_EDIT_PERSON) {
            $targetId = (string) ($body['target_id'] ?? '');
            $res      = SubmissionService::submitEditPerson($targetId, $body, $guard);
            return self::fromResult($res, 201);
        }

        $files      = $request->get_file_params();
        $avatarFile = is_array($files['avatar'] ?? null) ? $files['avatar'] : null;
        $res        = SubmissionService::submitNewPerson($body, $avatarFile, $guard);
        return self::fromResult($res, 201);
    }

    public static function index(WP_REST_Request $request): WP_REST_Response
    {
        $page    = max(1, (int) $request->get_param('page'));
        $perPage = (int) ($request->get_param('per_page') ?: 20);
        $filters = [
            'status' => (string) ($request->get_param('status') ?? 'pending'),
            'type'   => (string) ($request->get_param('type') ?? ''),
        ];

        $canManage  = Capabilities::can(Capabilities::CAP_MANAGE);
        $scopedUser = $canManage ? null : get_current_user_id();

        $data                         = SubmissionService::paginate($filters, $page, $perPage, $scopedUser);
        $data['recaptcha_configured'] = GuestGuard::isRecaptchaConfigured();
        $data['private_dir_exposed']  = $canManage ? AutoBackupService::checkPrivateDirExposed() : false;
        return new WP_REST_Response($data, 200);
    }

    public static function approve(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $row = SubmissionService::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mục đóng góp.', 'laca'), ['status' => 404]);
        }
        if (!Capabilities::canReviewSubmission(get_current_user_id(), $row)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền duyệt đề xuất liên quan tới chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            $body = [];
        }
        if (array_key_exists('override_payload', $body)) {
            return Validator::unprocessable(
                'override_payload',
                __('Trường override_payload không hợp lệ, vui lòng gửi qua khoá override.', 'laca')
            );
        }
        $override       = is_array($body['override'] ?? null) ? $body['override'] : null;
        $forceOverwrite = !empty($body['force_overwrite']);
        $reviewNote     = isset($body['review_note']) && is_string($body['review_note']) ? $body['review_note'] : '';

        $res = SubmissionService::approve($id, $override, $forceOverwrite, $reviewNote);
        return self::fromResult($res);
    }

    public static function reject(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $row = SubmissionService::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mục đóng góp.', 'laca'), ['status' => 404]);
        }
        if (!Capabilities::canReviewSubmission(get_current_user_id(), $row)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền từ chối đề xuất liên quan tới chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            $body = [];
        }
        $reviewNote = isset($body['review_note']) && is_string($body['review_note']) ? $body['review_note'] : '';

        $res = SubmissionService::reject($id, $reviewNote);
        return self::fromResult($res);
    }
}
