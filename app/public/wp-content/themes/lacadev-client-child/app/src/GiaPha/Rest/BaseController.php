<?php
/**
 * Lớp nền chung cho các REST controller thuộc namespace giapha/v1.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if (!defined('ABSPATH')) {
    exit;
}

abstract class BaseController
{
    public const REST_NAMESPACE = 'giapha/v1';
    public const UUID_PATTERN   = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

    /**
     * @return bool|WP_Error
     */
    public static function requireLoggedIn()
    {
        if (!is_user_logged_in()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Vui lòng đăng nhập để tiếp tục.', 'laca'),
                ['status' => 401]
            );
        }
        return true;
    }

    /**
     * Quyền xem dữ liệu gia phả (mở cho khách khi PublicAccess bật;
     * khi tắt thì yêu cầu đăng nhập + tài khoản active + giapha_view).
     *
     * @return bool|WP_Error
     */
    public static function requireView()
    {
        if (PublicAccess::canView()) {
            return true;
        }
        return self::requireCap(Capabilities::CAP_VIEW);
    }

    /**
     * Bắt buộc tài khoản đã đăng nhập, đang hoạt động và có quyền giapha_view
     * (dùng cho thao tác ghi của thành viên như tạo/sửa/xoá sự kiện).
     *
     * @return bool|WP_Error
     */
    public static function requireMember()
    {
        return self::requireCap(Capabilities::CAP_VIEW);
    }

    /**
     * @return bool|WP_Error
     */
    public static function requireEdit()
    {
        return self::requireCap(Capabilities::CAP_EDIT);
    }

    /**
     * Cho phép người có cap giapha_edit HOẶC trưởng chi (kiểm tra phạm vi người cụ thể ở tầng callback).
     *
     * @return bool|WP_Error
     */
    public static function requireEditOrBranch()
    {
        if (!is_user_logged_in()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Vui lòng đăng nhập để tiếp tục.', 'laca'),
                ['status' => 401]
            );
        }
        if (!Capabilities::canEditAnyBranch()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền thực hiện thao tác này.', 'laca'),
                ['status' => 403]
            );
        }
        return true;
    }

    /**
     * Cho phép quản trị chung (giapha_manage) HOẶC trưởng chi (duyệt đề xuất trong chi mình).
     *
     * @return bool|WP_Error
     */
    public static function requireManageOrBranch()
    {
        if (!is_user_logged_in()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Vui lòng đăng nhập để tiếp tục.', 'laca'),
                ['status' => 401]
            );
        }
        if (!Capabilities::can(Capabilities::CAP_MANAGE) && !Capabilities::canEditAnyBranch()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền thực hiện thao tác này.', 'laca'),
                ['status' => 403]
            );
        }
        return true;
    }

    /**
     * @return bool|WP_Error
     */
    public static function requireManage()
    {
        return self::requireCap(Capabilities::CAP_MANAGE);
    }

    /**
     * @return bool|WP_Error
     */
    protected static function requireCap(string $cap)
    {
        if (!is_user_logged_in()) {
            return new WP_Error(
                'giapha_forbidden',
                __('Vui lòng đăng nhập để tiếp tục.', 'laca'),
                ['status' => 401]
            );
        }

        if (!Capabilities::can($cap)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn không có quyền thực hiện thao tác này.', 'laca'),
                ['status' => 403]
            );
        }

        return true;
    }

    /**
     * @return array<string, mixed>|WP_Error
     */
    protected static function getJsonBody(WP_REST_Request $request)
    {
        $params = $request->get_json_params();
        if (!is_array($params)) {
            return new WP_Error(
                'giapha_invalid',
                __('Nội dung yêu cầu phải ở định dạng JSON hợp lệ.', 'laca'),
                ['status' => 400]
            );
        }
        return $params;
    }

    /**
     * @param mixed $result
     * @return WP_REST_Response|WP_Error
     */
    protected static function respond($result, int $status = 200)
    {
        if ($result instanceof WP_Error) {
            return $result;
        }
        return new WP_REST_Response($result, $status);
    }

    /**
     * Alias tiện dụng của respond() cho các controller GP-08.
     *
     * @param mixed $result
     * @return WP_REST_Response|WP_Error
     */
    protected static function fromResult($result, int $status = 200)
    {
        return self::respond($result, $status);
    }

    /**
     * Chỉ gắn header X-GP-Offline-Cacheable: 1 cho response REST đọc công khai của khách chưa đăng nhập
     * khi PublicAccess đang bật (tránh Service Worker lưu nhầm dữ liệu riêng tư của admin/thành viên).
     */
    protected static function maybeMarkOfflineCacheable(WP_REST_Response $response): WP_REST_Response
    {
        if (!is_user_logged_in() && PublicAccess::isEnabled()) {
            $response->header('X-GP-Offline-Cacheable', '1');
        }
        return $response;
    }

    /**
     * Định nghĩa arg chuẩn cho tham số đường dẫn UUID.
     *
     * @return array<string, mixed>
     */
    protected static function uuidArg(): array
    {
        return [
            'required'          => true,
            'type'              => 'string',
            'validate_callback' => static fn ($value): bool => Validator::isUuid($value),
            'sanitize_callback' => 'sanitize_text_field',
        ];
    }
}
