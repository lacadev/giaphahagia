<?php
/**
 * REST endpoints cho thư viện ảnh theo album (/giapha/v1/gallery) — GP-08 P4 + R2, R4, R17, R20, R21:
 * - GET  /giapha/v1/gallery?category=&year=&month=&member=&page= (trả ALBUM approved + ảnh approved bên trong, R2-safe)
 * - GET  /giapha/v1/gallery/albums/{id} (lấy đầy đủ ảnh của 1 album)
 * - POST /giapha/v1/gallery/albums (admin — tạo album)
 * - PATCH/DELETE /giapha/v1/gallery/albums/{id} (admin — sửa/sắp xếp/thêm-bớt/đổi bìa/xoá album)
 * - POST /giapha/v1/gallery/albums/{id}/split (admin — tách ảnh sang album mới)
 * - POST /giapha/v1/gallery/albums/{id}/merge (admin — gộp album nguồn vào album đích)
 * - POST /giapha/v1/gallery (admin/editor — tải 1 ảnh trực tiếp, tạo album hoặc gắn vào album_id)
 * - POST /giapha/v1/gallery/submit (công khai — ≤ 10 ảnh/lần = 1 album pending + submission trong 1 Transaction)
 * - GET  /giapha/v1/gallery/pending (admin — danh sách ALBUM chờ duyệt kèm ảnh + days_left + private_dir_exposed)
 * - POST /giapha/v1/gallery/moderate (admin — duyệt/từ chối album hoặc danh sách ảnh)
 * - PATCH/DELETE /giapha/v1/gallery/{id} (admin — sửa/xoá từng ảnh)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Auth\PublicAccess;
use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Frontend\PublicShortcodes;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\SettingsRepository;
use App\GiaPha\Security\GuestGuard;
use App\GiaPha\Services\AuditLog;
use App\GiaPha\Services\AutoBackupService;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\GalleryModerationService;
use App\GiaPha\Services\MediaStorage;
use App\GiaPha\Services\SubmissionService;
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
    public const MAX_SUBMIT_FILES = 10;

    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/gallery', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'index'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => [
                    'page'          => ['type' => 'integer', 'default' => 1, 'sanitize_callback' => 'absint'],
                    'per_page'      => ['type' => 'integer', 'default' => GalleryAlbumRepository::DEFAULT_PAGE_SIZE, 'sanitize_callback' => 'absint'],
                    'member'        => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                    'category'      => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                    'year'          => ['type' => 'integer', 'default' => 0, 'sanitize_callback' => 'absint'],
                    'month'         => ['type' => 'integer', 'default' => 0, 'sanitize_callback' => 'absint'],
                    'status'        => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_key'],
                    'search'        => ['type' => 'string', 'default' => '', 'sanitize_callback' => 'sanitize_text_field'],
                    'include_empty' => ['type' => 'boolean', 'default' => false],
                ],
            ],
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'create'],
                'permission_callback' => [self::class, 'requireEdit'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/albums', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'createAlbum'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/albums/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'showAlbum'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'updateAlbum'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteAlbum'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/albums/(?P<id>' . self::UUID_PATTERN . ')/split', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'splitAlbum'],
            'permission_callback' => [self::class, 'requireManage'],
            'args'                => ['id' => self::uuidArg()],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/albums/(?P<id>' . self::UUID_PATTERN . ')/merge', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'mergeAlbum'],
            'permission_callback' => [self::class, 'requireManage'],
            'args'                => ['id' => self::uuidArg()],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/submit', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'submitPublic'],
            'permission_callback' => [self::class, 'allowPublicUpload'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/pending', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'listPending'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/moderate', [
            'methods'             => WP_REST_Server::CREATABLE,
            'callback'            => [self::class, 'moderate'],
            'permission_callback' => [self::class, 'requireManage'],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/gallery/(?P<id>' . self::UUID_PATTERN . ')', [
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
    }

    /**
     * Cho phép khách (khi công khai bật) hoặc thành viên đang hoạt động có quyền giapha_view tải ảnh (GP-08b S4).
     *
     * @return bool|WP_Error
     */
    public static function allowPublicUpload()
    {
        if (PublicAccess::isEnabled() || Capabilities::can(Capabilities::CAP_VIEW)) {
            return true;
        }
        return self::requireCap(Capabilities::CAP_VIEW);
    }

    /**
     * GET /giapha/v1/gallery -> trả danh sách ALBUM đã duyệt (R2 + R21).
     */
    public static function index(WP_REST_Request $request): WP_REST_Response
    {
        $page     = max(1, (int) $request->get_param('page'));
        $perPage  = max(1, (int) $request->get_param('per_page'));
        $member   = trim((string) $request->get_param('member'));
        $memberId = ($member !== '' && Validator::isUuid($member)) ? $member : null;

        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
        $includeAdmin  = Capabilities::can(Capabilities::CAP_MANAGE);

        $requestedStatus = sanitize_key((string) $request->get_param('status'));
        $allowedStatuses = [
            GalleryAlbumRepository::STATUS_APPROVED,
            GalleryAlbumRepository::STATUS_PENDING,
            GalleryAlbumRepository::STATUS_REJECTED,
            'all',
        ];
        $effectiveStatus = ($includeAdmin && in_array($requestedStatus, $allowedStatuses, true))
            ? $requestedStatus
            : GalleryAlbumRepository::STATUS_APPROVED;

        $filters = [
            'status'        => $effectiveStatus,
            'category'      => trim((string) $request->get_param('category')),
            'search'        => trim((string) $request->get_param('search')),
            'year'          => (int) $request->get_param('year'),
            'month'         => (int) $request->get_param('month'),
            'include_empty' => $includeAdmin && rest_sanitize_boolean($request->get_param('include_empty')),
        ];

        $result               = GalleryAlbumRepository::paginateAlbums($page, $perPage, $memberId, $signingUserId, $filters, $includeAdmin);
        $result['categories'] = SettingsRepository::get()['gallery_categories'];
        if ($includeAdmin) {
            $result['pending_count'] = GalleryAlbumRepository::countAllPendingGroups();
        }

        $res = new WP_REST_Response($result, 200);
        return self::maybeMarkOfflineCacheable($res);
    }

    /**
     * GET /giapha/v1/gallery/albums/{id} -> chi tiết 1 album kèm toàn bộ ảnh.
     */
    public static function showAlbum(WP_REST_Request $request)
    {
        $id            = (string) $request->get_param('id');
        $signingUserId = Capabilities::can(Capabilities::CAP_VIEW) ? get_current_user_id() : 0;
        $isAdmin       = Capabilities::can(Capabilities::CAP_MANAGE);
        $album         = GalleryAlbumRepository::findAlbumForApi($id, $signingUserId, !$isAdmin, $isAdmin);
        if ($album === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
        }

        $res = new WP_REST_Response($album, 200);
        return self::maybeMarkOfflineCacheable($res);
    }

    /**
     * POST /giapha/v1/gallery/albums (admin).
     */
    public static function createAlbum(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }
        $title = Validator::sanitizeSingleLine($body['title'] ?? null, 'title', Validator::MAX_NAME, true);
        if ($title instanceof WP_Error) {
            return $title;
        }
        $description = Validator::sanitizeMultiLine($body['description'] ?? null, 'description', Validator::MAX_NOTE, false);
        if ($description instanceof WP_Error) {
            return $description;
        }
        $category = Validator::sanitizeSingleLine($body['category'] ?? null, 'category', 50, false);
        if ($category instanceof WP_Error) {
            return $category;
        }
        $eventDate = self::validateOptionalDate($body['event_date'] ?? null);
        if ($eventDate instanceof WP_Error) {
            return $eventDate;
        }
        $personIds = self::parsePersonIds($body['person_ids'] ?? null, GalleryAlbumRepository::MAX_ALBUM_PERSONS);
        if ($personIds instanceof WP_Error) {
            return $personIds;
        }

        $uid = get_current_user_id();
        $res = Transaction::run(static function () use ($title, $description, $category, $eventDate, $personIds, $uid) {
            $album = GalleryAlbumRepository::insert([
                'title'       => $title,
                'description' => $description,
                'category'    => $category,
                'event_date'  => $eventDate,
                'status'      => GalleryAlbumRepository::STATUS_APPROVED,
            ], $uid);
            if ($album instanceof WP_Error) {
                return $album;
            }
            if ($personIds !== []) {
                $linked = GalleryAlbumRepository::replaceAlbumPersons((string) $album['id'], $personIds);
                if ($linked instanceof WP_Error) {
                    return $linked;
                }
                AuditLog::record('gallery_album', (string) $album['id'], 'update', ['person_ids' => []], ['person_ids' => $linked], 'app', $uid);
            }
            return $album;
        });
        if ($res instanceof WP_Error) {
            return $res;
        }

        self::invalidateGalleryCaches();

        $albumPersons = GalleryAlbumRepository::findPersonsSummaryByAlbumIds([(string) $res['id']]);
        return new WP_REST_Response(
            GalleryAlbumRepository::formatAlbumForApi($res, [], [], $uid, true, $albumPersons[(string) $res['id']] ?? []),
            201
        );
    }

    /**
     * PATCH /giapha/v1/gallery/albums/{id} (admin: sửa tiêu đề/danh mục/ngày, đổi bìa, sắp xếp, thêm/bớt ảnh).
     */
    public static function updateAlbum(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = GalleryAlbumRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $patch = [];
        if (array_key_exists('title', $body)) {
            $t = Validator::sanitizeSingleLine($body['title'], 'title', Validator::MAX_NAME, true);
            if ($t instanceof WP_Error) {
                return $t;
            }
            $patch['title'] = $t;
        }
        if (array_key_exists('description', $body)) {
            $d = Validator::sanitizeMultiLine($body['description'], 'description', Validator::MAX_NOTE, false);
            if ($d instanceof WP_Error) {
                return $d;
            }
            $patch['description'] = $d;
        }
        if (array_key_exists('category', $body)) {
            $c = Validator::sanitizeSingleLine($body['category'], 'category', 50, false);
            if ($c instanceof WP_Error) {
                return $c;
            }
            $patch['category'] = $c;
        }
        if (array_key_exists('event_date', $body)) {
            $ev = self::validateOptionalDate($body['event_date']);
            if ($ev instanceof WP_Error) {
                return $ev;
            }
            $patch['event_date'] = $ev;
        }
        if (array_key_exists('cover_id', $body)) {
            $cov = $body['cover_id'];
            if ($cov === null || $cov === '') {
                $patch['cover_id'] = null;
            } elseif (is_string($cov) && Validator::isUuid($cov)) {
                $patch['cover_id'] = $cov;
            } else {
                return Validator::invalid('cover_id', __('Mã ảnh bìa không hợp lệ.', 'laca'));
            }
        }

        $hasPersonIds = array_key_exists('person_ids', $body);
        $personIds    = [];
        if ($hasPersonIds) {
            $parsed = self::parsePersonIds($body['person_ids'], GalleryAlbumRepository::MAX_ALBUM_PERSONS);
            if ($parsed instanceof WP_Error) {
                return $parsed;
            }
            $personIds = $parsed;
        }

        $filesToDelete = [];
        $tx            = Transaction::run(static function () use ($id, $patch, $body, $hasPersonIds, $personIds, &$filesToDelete) {
            if ($patch !== []) {
                $upd = GalleryAlbumRepository::update($id, $patch);
                if ($upd instanceof WP_Error) {
                    return $upd;
                }
            }

            if ($hasPersonIds) {
                $prevSummary = GalleryAlbumRepository::findPersonsSummaryByAlbumIds([$id]);
                $prevIds     = array_map(static fn(array $p): string => (string) $p['id'], $prevSummary[$id] ?? []);
                $savedIds    = GalleryAlbumRepository::replaceAlbumPersons($id, $personIds);
                if ($savedIds instanceof WP_Error) {
                    return $savedIds;
                }
                if ($prevIds !== $savedIds) {
                    AuditLog::record('gallery_album', $id, 'update', ['person_ids' => $prevIds], ['person_ids' => $savedIds], 'app');
                }
            }

            if (isset($body['remove_image_ids']) && is_array($body['remove_image_ids'])) {
                foreach ($body['remove_image_ids'] as $imgId) {
                    if (!is_string($imgId) || !Validator::isUuid($imgId)) {
                        continue;
                    }
                    $row = GalleryRepository::findById($imgId);
                    if ($row !== null && (string) ($row['album_id'] ?? '') === $id) {
                        if (!empty($row['storage_path'])) {
                            $filesToDelete[] = (string) $row['storage_path'];
                        }
                        if (!empty($row['thumb_path']) && $row['thumb_path'] !== $row['storage_path']) {
                            $filesToDelete[] = (string) $row['thumb_path'];
                        }
                        GalleryRepository::delete($imgId);
                    }
                }
            }

            if (isset($body['add_image_ids']) && is_array($body['add_image_ids'])) {
                foreach ($body['add_image_ids'] as $imgId) {
                    if (is_string($imgId) && Validator::isUuid($imgId)) {
                        GalleryRepository::update($imgId, ['album_id' => $id]);
                    }
                }
            }

            if (isset($body['ordered_image_ids']) && is_array($body['ordered_image_ids'])) {
                GalleryAlbumRepository::reorderImages($id, $body['ordered_image_ids']);
            }

            return true;
        });

        if ($tx instanceof WP_Error) {
            return $tx;
        }

        foreach ($filesToDelete as $p) {
            MediaStorage::deleteFile($p);
        }

        self::invalidateGalleryCaches();

        $uid   = get_current_user_id();
        $fresh = GalleryAlbumRepository::findAlbumForApi($id, $uid, false, true);
        return new WP_REST_Response($fresh, 200);
    }

    /**
     * DELETE /giapha/v1/gallery/albums/{id} (admin: xoá album và toàn bộ ảnh bên trong).
     */
    public static function deleteAlbum(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = GalleryAlbumRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
        }

        $imgsMap       = GalleryAlbumRepository::findImagesByAlbumIds([$id], null);
        $imgs          = $imgsMap[$id] ?? [];
        $filesToDelete = [];
        foreach ($imgs as $row) {
            if (!empty($row['storage_path'])) {
                $filesToDelete[] = (string) $row['storage_path'];
            }
            if (!empty($row['thumb_path']) && $row['thumb_path'] !== $row['storage_path']) {
                $filesToDelete[] = (string) $row['thumb_path'];
            }
        }

        $tx = Transaction::run(static function () use ($id, $imgs) {
            foreach ($imgs as $row) {
                GalleryRepository::delete((string) $row['id']);
            }
            GalleryAlbumRepository::delete($id);
            return true;
        });

        if ($tx instanceof WP_Error) {
            return $tx;
        }

        foreach ($filesToDelete as $p) {
            MediaStorage::deleteFile($p);
        }

        self::invalidateGalleryCaches();
        ViewsController::invalidateSummaryCache();

        return new WP_REST_Response(['deleted' => true, 'id' => $id, 'images_deleted' => count($imgs)], 200);
    }

    /**
     * POST /giapha/v1/gallery/albums/{id}/split (admin: tách một số ảnh sang album mới).
     */
    public static function splitAlbum(WP_REST_Request $request)
    {
        $sourceId = (string) $request->get_param('id');
        $source   = GalleryAlbumRepository::findById($sourceId);
        if ($source === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album nguồn.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $imageIds = array_values(array_unique(array_filter(
            is_array($body['image_ids'] ?? null) ? $body['image_ids'] : [],
            static fn($v): bool => is_string($v) && Validator::isUuid($v)
        )));
        if ($imageIds === []) {
            return Validator::invalid('image_ids', __('Vui lòng chọn ít nhất 1 ảnh để tách.', 'laca'));
        }

        $newTitle = Validator::sanitizeSingleLine($body['title'] ?? null, 'title', Validator::MAX_NAME, true);
        if ($newTitle instanceof WP_Error) {
            return $newTitle;
        }

        $uid = get_current_user_id();
        $res = Transaction::run(static function () use ($source, $sourceId, $imageIds, $newTitle, $uid) {
            $newAlbum = GalleryAlbumRepository::insert([
                'title'       => $newTitle,
                'description' => $source['description'] ?? null,
                'category'    => $source['category'] ?? null,
                'event_date'  => $source['event_date'] ?? null,
                'status'      => (string) ($source['status'] ?? GalleryAlbumRepository::STATUS_APPROVED),
                'cover_id'    => $imageIds[0],
            ], $uid);
            if ($newAlbum instanceof WP_Error) {
                return $newAlbum;
            }
            $newAlbumId = (string) $newAlbum['id'];
            foreach ($imageIds as $idx => $imgId) {
                GalleryRepository::update($imgId, ['album_id' => $newAlbumId, 'sort_order' => $idx]);
            }
            AuditLog::record('gallery_album', $sourceId, 'update', ['split_count' => count($imageIds)], ['new_album_id' => $newAlbumId], 'app', $uid);
            return $newAlbumId;
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        self::invalidateGalleryCaches();

        return new WP_REST_Response(GalleryAlbumRepository::findAlbumForApi((string) $res, $uid, false, true), 201);
    }

    /**
     * POST /giapha/v1/gallery/albums/{id}/merge (admin: gộp source_album_id vào album {id}).
     */
    public static function mergeAlbum(WP_REST_Request $request)
    {
        $targetId = (string) $request->get_param('id');
        $target   = GalleryAlbumRepository::findById($targetId);
        if ($target === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album đích.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }
        $sourceId = (string) ($body['source_album_id'] ?? '');
        if (!Validator::isUuid($sourceId) || $sourceId === $targetId) {
            return Validator::invalid('source_album_id', __('Mã album nguồn không hợp lệ.', 'laca'));
        }
        $source = GalleryAlbumRepository::findById($sourceId);
        if ($source === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy album nguồn.', 'laca'), ['status' => 404]);
        }

        $uid = get_current_user_id();
        $res = Transaction::run(static function () use ($targetId, $sourceId, $uid) {
            global $wpdb;
            $galTable = Schema::galleryTable();
            $maxOrder = (int) $wpdb->get_var(
                $wpdb->prepare("SELECT COALESCE(MAX(sort_order), -1) FROM {$galTable} WHERE album_id = %s", $targetId)
            );
            $srcImgs  = GalleryAlbumRepository::findImagesByAlbumIds([$sourceId], null)[$sourceId] ?? [];
            foreach ($srcImgs as $idx => $img) {
                GalleryRepository::update((string) $img['id'], [
                    'album_id'   => $targetId,
                    'sort_order' => $maxOrder + 1 + $idx,
                ]);
            }
            GalleryAlbumRepository::delete($sourceId);
            AuditLog::record('gallery_album', $targetId, 'update', ['merged_from' => $sourceId], ['moved_images' => count($srcImgs)], 'app', $uid);
            return true;
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        self::invalidateGalleryCaches();

        return new WP_REST_Response(GalleryAlbumRepository::findAlbumForApi($targetId, $uid, false, true), 200);
    }

    /**
     * Danh sách ALBUM chờ duyệt cho trang Chờ duyệt (admin `giapha_manage`).
     */
    public static function listPending(WP_REST_Request $request): WP_REST_Response
    {
        $page    = max(1, (int) $request->get_param('page'));
        $perPage = max(1, min(50, (int) ($request->get_param('per_page') ?: 24)));
        $uid     = get_current_user_id();
        $ttlDays = (int) (SettingsRepository::get()['gallery_pending_ttl_days'] ?? 14);

        $result = GalleryAlbumRepository::paginateAlbums($page, $perPage, null, $uid, ['status' => GalleryAlbumRepository::STATUS_PENDING], true);
        $now    = time();

        foreach ($result['items'] as &$album) {
            $createdTs = !empty($album['created_at']) ? strtotime((string) $album['created_at']) : $now;
            $elapsed   = max(0, (int) floor(($now - ($createdTs ?: $now)) / DAY_IN_SECONDS));
            $album['days_left'] = max(0, $ttlDays - $elapsed);
        }
        unset($album);

        $result['additions']           = GalleryAlbumRepository::findPendingAdditions($uid, $ttlDays);
        $result['ttl_days']            = $ttlDays;
        $result['categories']          = SettingsRepository::get()['gallery_categories'];
        $result['private_dir_exposed'] = AutoBackupService::checkPrivateDirExposed();
        return new WP_REST_Response($result, 200);
    }

    /**
     * Tải ảnh lên công khai (tối đa 10 ảnh/lần = 1 ALBUM, GuestGuard, nén WebP + thumbnail).
     * R17: tạo album + ảnh + bản ghi submission trong cùng 1 Transaction với gallery_ids đầy đủ.
     * R20: submitter_contact là tuỳ chọn.
     */
    public static function submitPublic(WP_REST_Request $request)
    {
        $isEditor = Capabilities::can(Capabilities::CAP_EDIT);
        $files    = self::extractUploadedFiles($request->get_file_params());

        if ($files === []) {
            return Validator::invalid('files', __('Vui lòng chọn ít nhất một tệp ảnh để tải lên.', 'laca'));
        }
        if (count($files) > self::MAX_SUBMIT_FILES) {
            return Validator::invalid(
                'files',
                sprintf(
                    /* translators: %d: số ảnh tối đa mỗi lượt */
                    __('Chỉ được tải tối đa %d ảnh mỗi lượt.', 'laca'),
                    self::MAX_SUBMIT_FILES
                )
            );
        }

        $guardMeta = ['ip_hash' => GuestGuard::getIpHash(), 'captcha_score' => null];
        if (!$isEditor) {
            $guard = GuestGuard::verify('gallery_submit', $request, [
                'rate_bucket' => 'photos',
                'rate_weight' => count($files),
            ]);
            if ($guard instanceof WP_Error) {
                return $guard;
            }
            $guardMeta = $guard;
        }

        $submitterName    = null;
        $submitterContact = null;
        $submitterNote    = null;
        if (!$isEditor) {
            $subCheck = SubmissionService::validateSubmitterMeta([
                'submitter_name'    => $request->get_param('submitter_name'),
                'submitter_contact' => $request->get_param('submitter_contact'),
                'submitter_note'    => $request->get_param('submitter_note'),
            ]);
            if ($subCheck instanceof WP_Error) {
                return $subCheck;
            }
            $submitterName    = $subCheck['submitter_name'];
            $submitterContact = $subCheck['submitter_contact'];
            $submitterNote    = $subCheck['submitter_note'];
        }

        $targetAlbumId = trim((string) ($request->get_param('album_id') ?? ''));
        $targetAlbum   = null;
        if ($targetAlbumId !== '') {
            if (!Validator::isUuid($targetAlbumId)) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
            }
            $targetAlbum = GalleryAlbumRepository::findById($targetAlbumId);
            if ($targetAlbum === null || (string) ($targetAlbum['status'] ?? '') !== GalleryAlbumRepository::STATUS_APPROVED) {
                return new WP_Error('giapha_not_found', __('Không tìm thấy album ảnh.', 'laca'), ['status' => 404]);
            }
        }
        $isAddition = $targetAlbum !== null;

        $baseTitle = null;
        $category  = null;
        $personIds = [];
        if (!$isAddition) {
            $baseTitle = Validator::sanitizeSingleLine($request->get_param('title'), 'title', Validator::MAX_NAME, false);
            if ($baseTitle instanceof WP_Error) {
                return $baseTitle;
            }
            $category = Validator::sanitizeSingleLine($request->get_param('category'), 'category', 50, false);
            if ($category instanceof WP_Error) {
                return $category;
            }
            $personIds = self::parsePersonIds($request->get_param('person_ids'), GalleryAlbumRepository::MAX_ALBUM_PERSONS);
            if ($personIds instanceof WP_Error) {
                return $personIds;
            }
        } else {
            $category = isset($targetAlbum['category']) && is_string($targetAlbum['category']) ? $targetAlbum['category'] : null;
        }

        $description = Validator::sanitizeMultiLine($request->get_param('description'), 'description', Validator::MAX_NOTE, false);
        if ($description instanceof WP_Error) {
            return $description;
        }
        $manualDate = self::validateOptionalDate($request->get_param('taken_at') ?: $request->get_param('event_date'));
        if ($manualDate instanceof WP_Error) {
            return $manualDate;
        }

        $bucket     = $isEditor ? 'gallery' : 'pending';
        $status     = $isEditor ? GalleryRepository::STATUS_APPROVED : GalleryRepository::STATUS_PENDING;
        $uid        = get_current_user_id();
        $uploaded   = [];
        $savedPaths = [];

        foreach ($files as $idx => $f) {
            $opt = MediaStorage::uploadOptimized($f, $bucket, [
                'max_edge'   => 2048,
                'thumb_edge' => 480,
                'make_thumb' => true,
            ]);
            if ($opt instanceof WP_Error) {
                foreach ($savedPaths as $p) {
                    MediaStorage::deleteFile($p);
                }
                return $opt;
            }
            $savedPaths[] = $opt['path'];
            if (!empty($opt['thumb_path']) && $opt['thumb_path'] !== $opt['path']) {
                $savedPaths[] = $opt['thumb_path'];
            }

            $origBase  = pathinfo((string) ($f['name'] ?? ''), PATHINFO_FILENAME);
            $itemTitle = ($baseTitle !== null && $baseTitle !== '')
                ? (count($files) > 1 ? sprintf('%s (%d)', $baseTitle, $idx + 1) : $baseTitle)
                : ($origBase !== '' ? mb_substr($origBase, 0, 120, 'UTF-8') : __('Ảnh tư liệu dòng họ', 'laca'));

            $uploaded[] = [
                'title' => $itemTitle,
                'opt'   => $opt,
            ];
        }

        $albumTitle = ($baseTitle !== null && $baseTitle !== '')
            ? $baseTitle
            : ($uploaded[0]['title'] ?? __('Album ảnh dòng họ', 'laca'));
        $albumDate = $manualDate ?? ($uploaded[0]['opt']['taken_at'] ?? null);

        $createdAlbum = null;
        $createdItems = [];
        $submissionId = null;

        // R17 + GP-22: Đưa tạo album (hoặc bổ sung vào album đã duyệt) + ảnh + submission vào cùng 1 Transaction
        $tx = Transaction::run(static function () use (
            $isEditor,
            $isAddition,
            $targetAlbum,
            $targetAlbumId,
            $uploaded,
            $albumTitle,
            $albumDate,
            $description,
            $category,
            $manualDate,
            $status,
            $submitterName,
            $submitterContact,
            $submitterNote,
            $guardMeta,
            $personIds,
            $uid,
            &$createdAlbum,
            &$createdItems,
            &$submissionId
        ) {
            $albumId  = $isAddition ? $targetAlbumId : wp_generate_uuid4();
            $preIds   = array_map(static fn(): string => wp_generate_uuid4(), $uploaded);
            $sortBase = 0;

            if (!$isEditor) {
                $subRow = SubmissionService::createPhotoSubmission($preIds, [
                    'submitter_name'    => (string) $submitterName,
                    'submitter_contact' => $submitterContact,
                    'submitter_note'    => $submitterNote,
                    'album_id'          => $albumId,
                ], $guardMeta);
                if ($subRow instanceof WP_Error) {
                    return $subRow;
                }
                $submissionId = (string) ($subRow['id'] ?? '');
            }

            if ($isAddition) {
                global $wpdb;
                $galTable     = Schema::galleryTable();
                $sortBase     = ((int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(MAX(sort_order), -1) FROM {$galTable} WHERE album_id = %s", $albumId))) + 1;
                $createdAlbum = $targetAlbum;
            } else {
                $albumRow = GalleryAlbumRepository::insert([
                    'id'                => $albumId,
                    'title'             => $albumTitle,
                    'description'       => $description,
                    'category'          => $category,
                    'event_date'        => $albumDate,
                    'status'            => $status,
                    'cover_id'          => $preIds[0] ?? null,
                    'submitter_name'    => $submitterName,
                    'submitter_contact' => $submitterContact,
                    'submitter_ip_hash' => !$isEditor ? ($guardMeta['ip_hash'] ?? null) : null,
                    'submission_id'     => $submissionId,
                ], $uid);
                if ($albumRow instanceof WP_Error) {
                    return $albumRow;
                }
                if ($personIds !== []) {
                    $linked = GalleryAlbumRepository::replaceAlbumPersons($albumId, $personIds);
                    if ($linked instanceof WP_Error) {
                        return $linked;
                    }
                }
                $createdAlbum = $albumRow;
            }

            foreach ($uploaded as $idx => $entry) {
                $opt     = $entry['opt'];
                $takenAt = $opt['taken_at'] ?? $manualDate;
                $row     = GalleryRepository::insert([
                    'id'                => $preIds[$idx],
                    'album_id'          => $albumId,
                    'sort_order'        => $sortBase + $idx,
                    'title'             => $entry['title'],
                    'description'       => $description,
                    'storage_path'      => $opt['path'],
                    'thumb_path'        => $opt['thumb_path'],
                    'event_date'        => $takenAt,
                    'taken_at'          => $takenAt,
                    'status'            => $status,
                    'category'          => $category,
                    'width'             => $opt['width'],
                    'height'            => $opt['height'],
                    'bytes'             => $opt['bytes'],
                    'submitter_name'    => $submitterName,
                    'submitter_contact' => $submitterContact,
                    'submission_id'     => $submissionId,
                ], $uid);

                if ($row instanceof WP_Error) {
                    return $row;
                }
                if (!$isAddition && $personIds !== []) {
                    $tags = GalleryRepository::replaceTags((string) $row['id'], $personIds);
                    if ($tags instanceof WP_Error) {
                        return $tags;
                    }
                }
                $createdItems[] = [
                    'row'            => $row,
                    'original_bytes' => $opt['original_bytes'],
                    'bytes'          => $opt['bytes'],
                ];
            }
            return true;
        });

        if ($tx instanceof WP_Error) {
            foreach ($savedPaths as $p) {
                MediaStorage::deleteFile($p);
            }
            return $tx;
        }

        self::invalidateGalleryCaches();

        $signingUid = $isEditor ? $uid : 0;
        $isAdmin    = Capabilities::can(Capabilities::CAP_MANAGE);
        if ($isAddition) {
            $albumOut = GalleryAlbumRepository::findAlbumForApi($targetAlbumId, $signingUid, true, $isAdmin);
        } else {
            $albumPersons = is_array($createdAlbum)
                ? GalleryAlbumRepository::findPersonsSummaryByAlbumIds([(string) $createdAlbum['id']])[(string) $createdAlbum['id']] ?? []
                : [];
            $albumOut = is_array($createdAlbum)
                ? GalleryAlbumRepository::formatAlbumForApi(
                    $createdAlbum,
                    array_map(static fn(array $c): array => $c['row'], $createdItems),
                    [],
                    $signingUid,
                    $isAdmin,
                    $albumPersons
                )
                : null;
        }

        return new WP_REST_Response([
            'status'        => $status,
            'count'         => count($createdItems),
            'album_id'      => is_array($createdAlbum) ? (string) $createdAlbum['id'] : null,
            'is_addition'   => $isAddition,
            'album'         => $albumOut,
            'submission_id' => $submissionId,
            'items'         => array_map(
                static fn(array $c): array => array_merge(
                    GalleryRepository::formatForApi($c['row'], $personIds, $signingUid, $isAdmin),
                    ['original_bytes' => $c['original_bytes']]
                ),
                $createdItems
            ),
        ], 201);
    }

    /**
     * Duyệt hoặc từ chối album hoặc danh sách ảnh chờ duyệt (admin `giapha_manage`).
     */
    public static function moderate(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            $body = [];
        }
        $action = sanitize_key((string) ($body['action'] ?? ''));

        if ($action === 'approve_album') {
            $albumId = (string) ($body['album_id'] ?? '');
            $dropIds = is_array($body['drop_image_ids'] ?? null) ? $body['drop_image_ids'] : [];
            $edits   = is_array($body['edits'] ?? null) ? $body['edits'] : [];
            return self::fromResult(GalleryModerationService::approveAlbum($albumId, $dropIds, $edits));
        }

        if ($action === 'reject_album') {
            $albumId = (string) ($body['album_id'] ?? '');
            return self::fromResult(GalleryModerationService::rejectAlbum($albumId));
        }

        $ids = is_array($body['ids'] ?? null) ? $body['ids'] : [];
        if ($ids === [] && !empty($body['id']) && is_string($body['id'])) {
            $ids = [$body['id']];
        }

        if ($action === 'approve') {
            $edits = is_array($body['edits'] ?? null) ? $body['edits'] : [];
            return self::fromResult(GalleryModerationService::approveMany($ids, $edits));
        }

        if ($action === 'reject') {
            return self::fromResult(GalleryModerationService::rejectMany($ids));
        }

        return Validator::invalid('action', __('Hành động duyệt ảnh không hợp lệ.', 'laca'));
    }

    /**
     * Tạo ảnh trực tiếp từ admin/editor (hỗ trợ gắn vào album_id có sẵn hoặc tạo album 1 ảnh).
     *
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

        $category = Validator::sanitizeSingleLine($request->get_param('category'), 'category', 50, false);
        if ($category instanceof WP_Error) {
            return $category;
        }

        $eventDate = self::validateOptionalDate($request->get_param('taken_at') ?: $request->get_param('event_date'));
        if ($eventDate instanceof WP_Error) {
            return $eventDate;
        }

        $personIds = self::parsePersonIds($request->get_param('person_ids'), GalleryAlbumRepository::MAX_ALBUM_PERSONS);
        if ($personIds instanceof WP_Error) {
            return $personIds;
        }

        $targetAlbumId = trim((string) ($request->get_param('album_id') ?? ''));
        if ($targetAlbumId !== '' && (!Validator::isUuid($targetAlbumId) || GalleryAlbumRepository::findById($targetAlbumId) === null)) {
            return Validator::invalid('album_id', __('Album ảnh đích không tồn tại.', 'laca'));
        }

        $opt = MediaStorage::uploadOptimized($file, 'gallery', [
            'max_edge'   => 2048,
            'thumb_edge' => 480,
            'make_thumb' => true,
        ]);
        if ($opt instanceof WP_Error) {
            return $opt;
        }

        $takenAt = $opt['taken_at'] ?? $eventDate;
        $uid     = get_current_user_id();
        $res     = Transaction::run(static function () use ($title, $description, $category, $takenAt, $opt, $personIds, $targetAlbumId, $uid) {
            $photoId = wp_generate_uuid4();
            $albumId = $targetAlbumId;
            $order   = 0;

            if ($albumId === '') {
                $albumRow = GalleryAlbumRepository::insert([
                    'title'       => $title,
                    'description' => $description,
                    'category'    => $category,
                    'event_date'  => $takenAt,
                    'status'      => GalleryAlbumRepository::STATUS_APPROVED,
                    'cover_id'    => $photoId,
                ], $uid);
                if ($albumRow instanceof WP_Error) {
                    return $albumRow;
                }
                $albumId = (string) $albumRow['id'];
                if ($personIds !== []) {
                    $linked = GalleryAlbumRepository::replaceAlbumPersons($albumId, array_slice($personIds, 0, GalleryAlbumRepository::MAX_ALBUM_PERSONS));
                    if ($linked instanceof WP_Error) {
                        return $linked;
                    }
                }
            } else {
                global $wpdb;
                $galTable = Schema::galleryTable();
                $order    = ((int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(MAX(sort_order), -1) FROM {$galTable} WHERE album_id = %s", $albumId))) + 1;
            }

            $inserted = GalleryRepository::insert([
                'id'           => $photoId,
                'album_id'     => $albumId,
                'sort_order'   => $order,
                'title'        => $title,
                'description'  => $description,
                'storage_path' => $opt['path'],
                'thumb_path'   => $opt['thumb_path'],
                'event_date'   => $takenAt,
                'taken_at'     => $takenAt,
                'status'       => GalleryRepository::STATUS_APPROVED,
                'category'     => $category,
                'width'        => $opt['width'],
                'height'       => $opt['height'],
                'bytes'        => $opt['bytes'],
            ], $uid);

            if ($inserted instanceof WP_Error) {
                return $inserted;
            }

            $tags = GalleryRepository::replaceTags((string) $inserted['id'], $personIds);
            if ($tags instanceof WP_Error) {
                return $tags;
            }

            if ($targetAlbumId !== '') {
                $existingAlbum = GalleryAlbumRepository::findById($targetAlbumId);
                if ($existingAlbum !== null && empty($existingAlbum['cover_id'])) {
                    GalleryAlbumRepository::update($targetAlbumId, ['cover_id' => $photoId]);
                }
            }

            return ['row' => $inserted, 'tags' => $tags];
        });

        if ($res instanceof WP_Error) {
            MediaStorage::deleteFile($opt['path']);
            if (!empty($opt['thumb_path']) && $opt['thumb_path'] !== $opt['path']) {
                MediaStorage::deleteFile($opt['thumb_path']);
            }
            return $res;
        }

        self::invalidateGalleryCaches();

        return new WP_REST_Response(
            GalleryRepository::formatForApi($res['row'], $res['tags'], $uid, Capabilities::can(Capabilities::CAP_MANAGE)),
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

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }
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

        if (array_key_exists('category', $body)) {
            $cat = Validator::sanitizeSingleLine($body['category'], 'category', 50, false);
            if ($cat instanceof WP_Error) {
                return $cat;
            }
            $update['category'] = $cat;
        }

        if (array_key_exists('taken_at', $body) || array_key_exists('event_date', $body)) {
            $rawDate   = array_key_exists('taken_at', $body) ? $body['taken_at'] : $body['event_date'];
            $eventDate = self::validateOptionalDate($rawDate);
            if ($eventDate instanceof WP_Error) {
                return $eventDate;
            }
            $update['taken_at']   = $eventDate;
            $update['event_date'] = $eventDate;
        }

        $oldAlbumId    = isset($existing['album_id']) && is_string($existing['album_id']) ? $existing['album_id'] : '';
        $movedToAlbum  = '';
        if (array_key_exists('album_id', $body)) {
            $targetAlbumId = is_string($body['album_id']) ? trim($body['album_id']) : '';
            if (!Validator::isUuid($targetAlbumId) || GalleryAlbumRepository::findById($targetAlbumId) === null) {
                return Validator::invalid('album_id', __('Album ảnh đích không tồn tại.', 'laca'));
            }
            if ($targetAlbumId !== $oldAlbumId) {
                global $wpdb;
                $galTable             = Schema::galleryTable();
                $maxOrder             = (int) $wpdb->get_var($wpdb->prepare("SELECT COALESCE(MAX(sort_order), -1) FROM {$galTable} WHERE album_id = %s", $targetAlbumId));
                $update['album_id']   = $targetAlbumId;
                $update['sort_order'] = $maxOrder + 1;
                $movedToAlbum         = $targetAlbumId;
            }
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

        $res = Transaction::run(static function () use ($id, $update, $hasPersonIds, $personIds, $oldAlbumId, $movedToAlbum) {
            $row = GalleryRepository::update($id, $update);
            if ($row instanceof WP_Error) {
                return $row;
            }

            if ($movedToAlbum !== '') {
                global $wpdb;
                $galTable = Schema::galleryTable();
                if ($oldAlbumId !== '') {
                    $oldAlbum = GalleryAlbumRepository::findById($oldAlbumId);
                    if ($oldAlbum !== null && (string) ($oldAlbum['cover_id'] ?? '') === $id) {
                        $nextCover = $wpdb->get_var($wpdb->prepare("SELECT id FROM {$galTable} WHERE album_id = %s ORDER BY sort_order ASC, created_at ASC LIMIT 1", $oldAlbumId));
                        GalleryAlbumRepository::update($oldAlbumId, [
                            'cover_id' => is_string($nextCover) && $nextCover !== '' ? $nextCover : null,
                        ]);
                    }
                }
                $newAlbum = GalleryAlbumRepository::findById($movedToAlbum);
                if ($newAlbum !== null && empty($newAlbum['cover_id'])) {
                    GalleryAlbumRepository::update($movedToAlbum, ['cover_id' => $id]);
                }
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

        self::invalidateGalleryCaches();

        return new WP_REST_Response(
            GalleryRepository::formatForApi($res['row'], $res['tags'], get_current_user_id(), true),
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

        $storagePath = isset($existing['storage_path']) && is_string($existing['storage_path']) ? $existing['storage_path'] : null;
        $thumbPath   = isset($existing['thumb_path']) && is_string($existing['thumb_path']) ? $existing['thumb_path'] : null;
        $albumId     = isset($existing['album_id']) && is_string($existing['album_id']) ? $existing['album_id'] : '';

        $res = Transaction::run(static function () use ($id, $albumId) {
            $ok = GalleryRepository::delete($id);
            if ($ok && $albumId !== '') {
                global $wpdb;
                $galTable  = Schema::galleryTable();
                $remaining = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$galTable} WHERE album_id = %s", $albumId));
                if ($remaining === 0) {
                    GalleryAlbumRepository::delete($albumId);
                } else {
                    $albumRow = GalleryAlbumRepository::findById($albumId);
                    if ($albumRow !== null && (string) ($albumRow['cover_id'] ?? '') === $id) {
                        $nextCover = $wpdb->get_var($wpdb->prepare("SELECT id FROM {$galTable} WHERE album_id = %s ORDER BY sort_order ASC, created_at ASC LIMIT 1", $albumId));
                        GalleryAlbumRepository::update($albumId, [
                            'cover_id' => is_string($nextCover) && $nextCover !== '' ? $nextCover : null,
                        ]);
                    }
                }
            }
            return $ok;
        });

        if ($res instanceof WP_Error) {
            return $res;
        }

        if ($storagePath !== null && $storagePath !== '') {
            MediaStorage::deleteFile($storagePath);
        }
        if ($thumbPath !== null && $thumbPath !== '' && $thumbPath !== $storagePath) {
            MediaStorage::deleteFile($thumbPath);
        }

        self::invalidateGalleryCaches();

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    private static function invalidateGalleryCaches(): void
    {
        DataVersion::bump();
        PublicShortcodes::flushCache();
        \App\GiaPha\Services\AdminNotificationService::invalidateCache();
    }

    /**
     * Chuẩn hoá danh sách file tải lên từ cả `file` đơn lẫn `files[]` đa tệp.
     *
     * @param array<string, mixed> $fileParams
     * @return array<int, array<string, mixed>>
     */
    private static function extractUploadedFiles(array $fileParams): array
    {
        $out = [];
        if (isset($fileParams['files']) && is_array($fileParams['files'])) {
            $raw = $fileParams['files'];
            if (is_array($raw['name'] ?? null)) {
                $count = count($raw['name']);
                for ($i = 0; $i < $count; $i++) {
                    $out[] = [
                        'name'     => $raw['name'][$i] ?? '',
                        'type'     => $raw['type'][$i] ?? '',
                        'tmp_name' => $raw['tmp_name'][$i] ?? '',
                        'error'    => $raw['error'][$i] ?? UPLOAD_ERR_NO_FILE,
                        'size'     => $raw['size'][$i] ?? 0,
                    ];
                }
            } elseif (!empty($raw['tmp_name'])) {
                $out[] = $raw;
            }
        }
        if ($out === [] && isset($fileParams['file']) && is_array($fileParams['file']) && !empty($fileParams['file']['tmp_name'])) {
            $out[] = $fileParams['file'];
        }
        return $out;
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
    private static function parsePersonIds($raw, int $maxCount = 200)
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
        if (count($raw) > $maxCount) {
            return Validator::invalid(
                'person_ids',
                sprintf(
                    /* translators: %d: số thành viên tối đa */
                    __('Số lượng thành viên gắn thẻ vượt quá giới hạn (%d).', 'laca'),
                    $maxCount
                )
            );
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
