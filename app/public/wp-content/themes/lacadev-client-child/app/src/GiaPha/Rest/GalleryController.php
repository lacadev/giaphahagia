<?php
/**
 * REST endpoints cho thư viện ảnh (/giapha/v1/gallery).
 *
 * Dùng chung MediaStorage::uploadImage(..., 'gallery') (có bảo vệ H1 40 MP / 12000 px)
 * và xoá file sau khi transaction commit (N2).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Services\MediaStorage;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class GalleryController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/gallery', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => [
                    'page'     => ['type' => 'integer', 'default' => 1, 'sanitize_callback' => 'absint'],
                    'per_page' => ['type' => 'integer', 'default' => GalleryRepository::DEFAULT_PAGE_SIZE, 'sanitize_callback' => 'absint'],
                    'member'   => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                ],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireManage'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'update'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'string',
                        'validate_callback' => static fn($v): bool => Validator::isUuid($v),
                    ],
                ],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'delete'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id' => [
                        'required'          => true,
                        'type'              => 'string',
                        'validate_callback' => static fn($v): bool => Validator::isUuid($v),
                    ],
                ],
            ],
        ]);
    }

    public static function index(WP_REST_Request $request): WP_REST_Response
    {
        $page     = max(1, (int) $request->get_param('page'));
        $perPage  = max(1, (int) $request->get_param('per_page'));
        $member   = trim((string) $request->get_param('member'));
        $memberId = ($member !== '' && Validator::isUuid($member)) ? $member : null;

        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
        $result        = GalleryRepository::paginate($page, $perPage, $memberId, $signingUserId);

        return new WP_REST_Response($result, 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function create(WP_REST_Request $request)
    {
        $files = $request->get_file_params();
        $file  = $files['file'] ?? null;
        if (!is_array($file)) {
            return Validator::invalid('file', __('Vui lòng chọn tệp ảnh để tải lên.', 'laca'));
        }

        $title = Validator::sanitizeSingleLine($request->get_param('title'), 'title', Validator::MAX_NAME, true);
        if ($title instanceof WP_Error) {
            return $title;
        }

        $description = Validator::sanitizeMultiLine($request->get_param('description'), 'description', Validator::MAX_NOTE, false);
        if ($description instanceof WP_Error) {
            return $description;
        }

        $eventDate = self::validateOptionalDate($request->get_param('event_date'));
        if ($eventDate instanceof WP_Error) {
            return $eventDate;
        }

        $personIds = self::parsePersonIds($request->get_param('person_ids'));
        if ($personIds instanceof WP_Error) {
            return $personIds;
        }

        $relPath = MediaStorage::uploadImage($file, 'gallery', 2048, MediaStorage::MAX_BYTES);
        if ($relPath instanceof WP_Error) {
            return $relPath;
        }

        $uid = get_current_user_id();
        $res = Transaction::run(static function () use ($title, $description, $eventDate, $relPath, $personIds, $uid) {
            $inserted = GalleryRepository::insert([
                'title'        => $title,
                'description'  => $description,
                'storage_path' => $relPath,
                'event_date'   => $eventDate,
            ], $uid);

            if ($inserted instanceof WP_Error) {
                return $inserted;
            }

            $tags = GalleryRepository::replaceTags((string) $inserted['id'], $personIds);
            if ($tags instanceof WP_Error) {
                return $tags;
            }

            return ['row' => $inserted, 'tags' => $tags];
        });

        if ($res instanceof WP_Error) {
            MediaStorage::deleteFile($relPath);
            return $res;
        }

        return new WP_REST_Response(
            GalleryRepository::formatForApi($res['row'], $res['tags'], $uid),
            201
        );
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã ảnh không hợp lệ.', 'laca'));
        }

        $existing = GalleryRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy ảnh trong thư viện.', 'laca'), ['status' => 404]);
        }

        $body   = self::getJsonBody($request);
        $update = [];

        if (array_key_exists('title', $body)) {
            $title = Validator::sanitizeSingleLine($body['title'], 'title', Validator::MAX_NAME, true);
            if ($title instanceof WP_Error) {
                return $title;
            }
            $update['title'] = $title;
        }

        if (array_key_exists('description', $body)) {
            $desc = Validator::sanitizeMultiLine($body['description'], 'description', Validator::MAX_NOTE, false);
            if ($desc instanceof WP_Error) {
                return $desc;
            }
            $update['description'] = $desc;
        }

        if (array_key_exists('event_date', $body)) {
            $eventDate = self::validateOptionalDate($body['event_date']);
            if ($eventDate instanceof WP_Error) {
                return $eventDate;
            }
            $update['event_date'] = $eventDate;
        }

        $hasPersonIds = array_key_exists('person_ids', $body);
        $personIds    = [];
        if ($hasPersonIds) {
            $parsed = self::parsePersonIds($body['person_ids']);
            if ($parsed instanceof WP_Error) {
                return $parsed;
            }
            $personIds = $parsed;
        }

        $res = Transaction::run(static function () use ($id, $update, $hasPersonIds, $personIds) {
            $row = GalleryRepository::update($id, $update);
            if ($row instanceof WP_Error) {
                return $row;
            }

            if ($hasPersonIds) {
                $tags = GalleryRepository::replaceTags($id, $personIds);
                if ($tags instanceof WP_Error) {
                    return $tags;
                }
            } else {
                $tagMap = GalleryRepository::findTagsByItemIds([$id]);
                $tags   = $tagMap[$id] ?? [];
            }

            return ['row' => $row, 'tags' => $tags];
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        return new WP_REST_Response(
            GalleryRepository::formatForApi($res['row'], $res['tags'], get_current_user_id()),
            200
        );
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id = (string) $request->get_param('id');
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã ảnh không hợp lệ.', 'laca'));
        }

        $existing = GalleryRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy ảnh trong thư viện.', 'laca'), ['status' => 404]);
        }

        $storagePath = isset($existing['storage_path']) && is_string($existing['storage_path'])
            ? $existing['storage_path']
            : null;

        $res = Transaction::run(static function () use ($id) {
            return GalleryRepository::delete($id);
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        // N2: Chỉ xoá file vật lý sau khi transaction đã commit thành công.
        if ($storagePath !== null && $storagePath !== '') {
            MediaStorage::deleteFile($storagePath);
        }

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    /**
     * @param mixed $raw
     * @return string|null|WP_Error
     */
    private static function validateOptionalDate($raw)
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        if (!is_string($raw) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', trim($raw), $m)) {
            return Validator::invalid('event_date', __('Ngày chụp ảnh không hợp lệ (định dạng YYYY-MM-DD).', 'laca'));
        }
        $y  = (int) $m[1];
        $mo = (int) $m[2];
        $d  = (int) $m[3];
        if ($y < 1000 || $y > 9999 || !checkdate($mo, $d, $y)) {
            return Validator::invalid('event_date', __('Ngày chụp ảnh không tồn tại.', 'laca'));
        }
        return sprintf('%04d-%02d-%02d', $y, $mo, $d);
    }

    /**
     * @param mixed $raw
     * @return string[]|WP_Error
     */
    private static function parsePersonIds($raw)
    {
        if ($raw === null || $raw === '') {
            return [];
        }
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);
            if (!is_array($decoded)) {
                $decoded = json_decode(wp_unslash($raw), true);
            }
            if (!is_array($decoded)) {
                return Validator::invalid('person_ids', __('Danh sách thẻ thành viên không hợp lệ.', 'laca'));
            }
            $raw = $decoded;
        }
        if (!is_array($raw)) {
            return Validator::invalid('person_ids', __('Danh sách thẻ thành viên không hợp lệ.', 'laca'));
        }
        if (count($raw) > 200) {
            return Validator::invalid('person_ids', __('Số lượng thành viên gắn thẻ vượt quá giới hạn.', 'laca'));
        }
        $ids = [];
        foreach ($raw as $val) {
            if (!is_string($val) || !Validator::isUuid($val)) {
                return Validator::invalid('person_ids', __('Mã thành viên gắn thẻ không hợp lệ.', 'laca'));
            }
            $ids[] = $val;
        }
        return array_values(array_unique($ids));
    }
}
