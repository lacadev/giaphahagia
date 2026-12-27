<?php
/**
 * REST endpoints cho Tư liệu gốc & Nguồn tư liệu gắn trên thành viên (GP-11 A).
 *
 * - GET    /giapha/v1/documents
 * - POST   /giapha/v1/documents                             (giapha_manage)
 * - GET    /giapha/v1/documents/{id}                        (public | members -> 403 nếu khách)
 * - PATCH  /giapha/v1/documents/{id}                        (giapha_manage)
 * - DELETE /giapha/v1/documents/{id}                        (giapha_manage — xoá file & nguồn)
 * - POST   /giapha/v1/documents/{id}/pages                  (giapha_manage — multipart nhiều ảnh)
 * - PATCH  /giapha/v1/documents/{id}/pages/{pageId}         (giapha_manage)
 * - DELETE /giapha/v1/documents/{id}/pages/{pageId}         (giapha_manage)
 * - POST   /giapha/v1/documents/{id}/pages/reorder          (giapha_manage)
 * - POST   /giapha/v1/documents/{id}/pages/{pageId}/persons (giapha_manage)
 * - GET    /giapha/v1/persons/{id}/sources                  (requireView)
 * - POST   /giapha/v1/person-sources                        (requireEditOrBranch + canEditPerson)
 * - PATCH  /giapha/v1/person-sources/{id}                   (requireEditOrBranch + canEditPerson)
 * - DELETE /giapha/v1/person-sources/{id}                   (requireEditOrBranch + canEditPerson)
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\DocumentRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\PersonSourceRepository;
use App\GiaPha\Services\AuditLog;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\MediaStorage;
use App\GiaPha\Services\Validator;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class DocumentsController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/documents', [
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

        register_rest_route(self::REST_NAMESPACE, '/documents/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'getOne'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => ['id' => self::uuidArg()],
            ],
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

        register_rest_route(self::REST_NAMESPACE, '/documents/(?P<id>' . self::UUID_PATTERN . ')/pages', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'uploadPages'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/documents/(?P<id>' . self::UUID_PATTERN . ')/pages/reorder', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'reorderPages'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/documents/(?P<id>' . self::UUID_PATTERN . ')/pages/(?P<pageId>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'updatePage'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id'     => self::uuidArg(),
                    'pageId' => self::uuidArg(),
                ],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deletePage'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id'     => self::uuidArg(),
                    'pageId' => self::uuidArg(),
                ],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/documents/(?P<id>' . self::UUID_PATTERN . ')/pages/(?P<pageId>' . self::UUID_PATTERN . ')/persons', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'attachPersons'],
                'permission_callback' => [self::class, 'requireManage'],
                'args'                => [
                    'id'     => self::uuidArg(),
                    'pageId' => self::uuidArg(),
                ],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/persons/(?P<id>' . self::UUID_PATTERN . ')/sources', [
            [
                'methods'             => WP_REST_Server::READABLE,
                'callback'            => [self::class, 'getPersonSources'],
                'permission_callback' => [self::class, 'requireView'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/person-sources', [
            [
                'methods'             => WP_REST_Server::CREATABLE,
                'callback'            => [self::class, 'createSource'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/person-sources/(?P<id>' . self::UUID_PATTERN . ')', [
            [
                'methods'             => 'PATCH',
                'callback'            => [self::class, 'updateSource'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
            [
                'methods'             => WP_REST_Server::DELETABLE,
                'callback'            => [self::class, 'deleteSource'],
                'permission_callback' => [self::class, 'requireEditOrBranch'],
                'args'                => ['id' => self::uuidArg()],
            ],
        ]);
    }

    public static function index(): WP_REST_Response
    {
        $canViewMembers = Capabilities::can(Capabilities::CAP_VIEW);
        $signingUserId  = $canViewMembers ? get_current_user_id() : 0;
        $items          = DocumentRepository::findAllWithMeta($canViewMembers, $signingUserId);
        $res            = new WP_REST_Response(['items' => $items], 200);
        return self::maybeMarkOfflineCacheable($res);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function getOne(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $doc = DocumentRepository::findById($id);
        if ($doc === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tư liệu.', 'laca'), ['status' => 404]);
        }

        $canViewMembers = Capabilities::can(Capabilities::CAP_VIEW);
        if ((string) ($doc['visibility'] ?? 'public') === 'members' && !$canViewMembers) {
            return new WP_Error(
                'giapha_forbidden',
                __('Tư liệu này chỉ dành cho thành viên đã đăng nhập.', 'laca'),
                ['status' => 403]
            );
        }

        $signingUserId  = $canViewMembers ? get_current_user_id() : 0;
        $rawPages       = DocumentRepository::findPages($id);
        $attachedByPage = PersonSourceRepository::findAttachedPersonsByDocument($id);

        $pages = [];
        foreach ($rawPages as $p) {
            $pid     = (string) $p['id'];
            $pages[] = DocumentRepository::formatPageForApi($p, $signingUserId, $attachedByPage[$pid] ?? []);
        }

        $coverId   = !empty($doc['cover_page_id']) ? (string) $doc['cover_page_id'] : null;
        $coverUrl  = null;
        foreach ($pages as $fp) {
            if ($coverId !== null && $fp['id'] === $coverId) {
                $coverUrl = $fp['thumb_url'] ?: $fp['image_url'];
                break;
            }
        }
        if ($coverUrl === null && $pages !== []) {
            $coverUrl = $pages[0]['thumb_url'] ?: $pages[0]['image_url'];
        }

        $payload = [
            'id'            => (string) $doc['id'],
            'title'         => (string) $doc['title'],
            'kind'          => (string) ($doc['kind'] ?? 'gia_pha'),
            'author'        => isset($doc['author']) && $doc['author'] !== '' ? (string) $doc['author'] : null,
            'date_text'     => isset($doc['date_text']) && $doc['date_text'] !== '' ? (string) $doc['date_text'] : null,
            'description'   => isset($doc['description']) && $doc['description'] !== '' ? (string) $doc['description'] : null,
            'visibility'    => (string) ($doc['visibility'] ?? 'public'),
            'cover_page_id' => $coverId,
            'cover_url'     => $coverUrl,
            'page_count'    => count($pages),
            'sort_order'    => (int) ($doc['sort_order'] ?? 0),
            'pages'         => $pages,
            'created_at'    => Validator::formatUtcIso(isset($doc['created_at']) ? (string) $doc['created_at'] : null),
            'updated_at'    => Validator::formatUtcIso(isset($doc['updated_at']) ? (string) $doc['updated_at'] : null),
        ];

        $res = new WP_REST_Response($payload, 200);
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

        $title = Validator::sanitizeSingleLine($body['title'] ?? null, 'title', 255, true);
        if ($title instanceof WP_Error) {
            return $title;
        }
        $kind = Validator::validateEnum($body['kind'] ?? 'gia_pha', DocumentRepository::KINDS, 'kind');
        if ($kind instanceof WP_Error) {
            return $kind;
        }
        $visibility = Validator::validateEnum($body['visibility'] ?? 'public', DocumentRepository::VISIBILITIES, 'visibility');
        if ($visibility instanceof WP_Error) {
            return $visibility;
        }
        $author = Validator::sanitizeSingleLine($body['author'] ?? null, 'author', 200, false);
        if ($author instanceof WP_Error) {
            return $author;
        }
        $dateText = Validator::sanitizeSingleLine($body['date_text'] ?? null, 'date_text', 100, false);
        if ($dateText instanceof WP_Error) {
            return $dateText;
        }
        $description = Validator::sanitizeMultiLine($body['description'] ?? null, 'description', 2000, false);
        if ($description instanceof WP_Error) {
            return $description;
        }

        $created = DocumentRepository::insertDocument([
            'title'       => $title,
            'kind'        => $kind,
            'author'      => $author,
            'date_text'   => $dateText,
            'description' => $description,
            'visibility'  => $visibility,
            'sort_order'  => isset($body['sort_order']) && is_numeric($body['sort_order']) ? (int) $body['sort_order'] : 0,
        ]);
        if ($created instanceof WP_Error) {
            return $created;
        }

        AuditLog::record('document', (string) $created['id'], 'create', null, $created, 'app');
        DataVersion::bump();

        return new WP_REST_Response($created, 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function update(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = DocumentRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tư liệu.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $patch = [];
        if (array_key_exists('title', $body)) {
            $title = Validator::sanitizeSingleLine($body['title'], 'title', 255, true);
            if ($title instanceof WP_Error) {
                return $title;
            }
            $patch['title'] = $title;
        }
        if (array_key_exists('kind', $body)) {
            $kind = Validator::validateEnum($body['kind'], DocumentRepository::KINDS, 'kind');
            if ($kind instanceof WP_Error) {
                return $kind;
            }
            $patch['kind'] = $kind;
        }
        if (array_key_exists('visibility', $body)) {
            $vis = Validator::validateEnum($body['visibility'], DocumentRepository::VISIBILITIES, 'visibility');
            if ($vis instanceof WP_Error) {
                return $vis;
            }
            $patch['visibility'] = $vis;
        }
        foreach (['author' => 200, 'date_text' => 100] as $field => $max) {
            if (array_key_exists($field, $body)) {
                $v = Validator::sanitizeSingleLine($body[$field], $field, $max, false);
                if ($v instanceof WP_Error) {
                    return $v;
                }
                $patch[$field] = $v;
            }
        }
        if (array_key_exists('description', $body)) {
            $desc = Validator::sanitizeMultiLine($body['description'], 'description', 2000, false);
            if ($desc instanceof WP_Error) {
                return $desc;
            }
            $patch['description'] = $desc;
        }
        if (array_key_exists('cover_page_id', $body)) {
            $cpid = is_string($body['cover_page_id']) ? trim($body['cover_page_id']) : '';
            if ($cpid === '') {
                $patch['cover_page_id'] = null;
            } else {
                $page = DocumentRepository::findPageById($cpid);
                if ($page === null || (string) $page['document_id'] !== $id) {
                    return Validator::invalid('cover_page_id', __('Trang bìa không thuộc tư liệu này.', 'laca'));
                }
                $patch['cover_page_id'] = $cpid;
            }
        }
        if (array_key_exists('sort_order', $body) && is_numeric($body['sort_order'])) {
            $patch['sort_order'] = (int) $body['sort_order'];
        }

        // Nếu đổi visibility giữa public <-> members thì di chuyển file trang giữa bucket documents <-> documents-private
        $oldVis = (string) ($existing['visibility'] ?? 'public');
        $newVis = (string) ($patch['visibility'] ?? $oldVis);
        if ($newVis !== $oldVis) {
            $targetBucket = $newVis === 'members' ? 'documents-private' : 'documents';
            $pages        = DocumentRepository::findPages($id);
            foreach ($pages as $p) {
                $newPath  = !empty($p['storage_path']) ? MediaStorage::moveFile((string) $p['storage_path'], $targetBucket) : null;
                $newThumb = !empty($p['thumb_path']) && $p['thumb_path'] !== $p['storage_path']
                    ? MediaStorage::moveFile((string) $p['thumb_path'], $targetBucket)
                    : null;
                $pPatch = [];
                if (is_string($newPath)) {
                    $pPatch['storage_path'] = $newPath;
                }
                if (is_string($newThumb)) {
                    $pPatch['thumb_path'] = $newThumb;
                } elseif (is_string($newPath) && $p['thumb_path'] === $p['storage_path']) {
                    $pPatch['thumb_path'] = $newPath;
                }
                if ($pPatch !== []) {
                    DocumentRepository::updatePage((string) $p['id'], $pPatch);
                }
            }
        }

        $updated = DocumentRepository::updateDocument($id, $patch);
        if ($updated instanceof WP_Error) {
            return $updated;
        }

        AuditLog::record('document', $id, 'update', $existing, $updated, 'app');
        DataVersion::bump();

        return new WP_REST_Response($updated, 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function delete(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = DocumentRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tư liệu.', 'laca'), ['status' => 404]);
        }

        $paths = DocumentRepository::deleteDocument($id);
        foreach ($paths as $path) {
            MediaStorage::deleteFile($path);
        }

        AuditLog::record('document', $id, 'delete', $existing, null, 'app');
        DataVersion::bump();

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    /**
     * Tải lên 1 hoặc nhiều trang ảnh (JPG/PNG/WebP, cạnh dài tối đa 2400px + thumbnail). Không nhận PDF.
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function uploadPages(WP_REST_Request $request)
    {
        $id  = (string) $request->get_param('id');
        $doc = DocumentRepository::findById($id);
        if ($doc === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tư liệu.', 'laca'), ['status' => 404]);
        }

        $filesParam = $request->get_file_params();
        $normalized = self::normalizeUploadedFiles($filesParam['files'] ?? $filesParam['file'] ?? null);
        if ($normalized === []) {
            return Validator::invalid('files', __('Vui lòng chọn ít nhất một ảnh trang tư liệu (JPG, PNG hoặc WebP).', 'laca'));
        }
        if (count($normalized) > 30) {
            return Validator::invalid('files', __('Mỗi lần tải tối đa 30 ảnh trang.', 'laca'));
        }

        // Chặn PDF với thông báo rõ ràng
        foreach ($normalized as $file) {
            $name = isset($file['name']) && is_string($file['name']) ? $file['name'] : '';
            $ext  = strtolower((string) pathinfo($name, PATHINFO_EXTENSION));
            if ($ext === 'pdf') {
                return Validator::invalid(
                    'files',
                    __('Không hỗ trợ tải trực tiếp tệp PDF. Hãy tải ảnh từng trang (JPG, PNG hoặc WebP).', 'laca')
                );
            }
        }

        $existingPages = DocumentRepository::findPages($id);
        $nextOrder     = count($existingPages);
        $bucket        = (string) ($doc['visibility'] ?? 'public') === 'members' ? 'documents-private' : 'documents';
        $signingUserId = get_current_user_id();

        $labelsParam = $request->get_param('page_labels');
        $customLabels = [];
        if (is_string($labelsParam) && $labelsParam !== '') {
            $decoded = json_decode(wp_unslash($labelsParam), true);
            if (is_array($decoded)) {
                $customLabels = $decoded;
            }
        } elseif (is_array($labelsParam)) {
            $customLabels = $labelsParam;
        }

        $created = [];
        foreach ($normalized as $idx => $file) {
            $opt = MediaStorage::uploadOptimized($file, $bucket, [
                'max_edge'   => 2400,
                'thumb_edge' => 360,
                'make_thumb' => true,
            ]);
            if ($opt instanceof WP_Error) {
                return $opt;
            }

            $rawLabel = isset($customLabels[$idx]) && is_string($customLabels[$idx]) && trim($customLabels[$idx]) !== ''
                ? trim($customLabels[$idx])
                : (string) ($nextOrder + 1);
            $label = mb_substr($rawLabel, 0, 20, 'UTF-8');

            $pageRow = DocumentRepository::insertPage([
                'document_id'  => $id,
                'page_label'   => $label,
                'sort_order'   => $nextOrder,
                'storage_path' => $opt['path'],
                'thumb_path'   => $opt['thumb_path'],
                'width'        => $opt['width'],
                'height'       => $opt['height'],
            ]);
            if ($pageRow instanceof WP_Error) {
                MediaStorage::deleteFile($opt['path']);
                if ($opt['thumb_path'] && $opt['thumb_path'] !== $opt['path']) {
                    MediaStorage::deleteFile($opt['thumb_path']);
                }
                return $pageRow;
            }

            if (empty($doc['cover_page_id']) && $nextOrder === 0) {
                DocumentRepository::updateDocument($id, ['cover_page_id' => (string) $pageRow['id']]);
                $doc['cover_page_id'] = (string) $pageRow['id'];
            }

            $created[] = DocumentRepository::formatPageForApi($pageRow, $signingUserId, []);
            $nextOrder++;
        }

        AuditLog::record('document', $id, 'upload_pages', null, ['pages_added' => count($created)], 'app');
        DataVersion::bump();

        return new WP_REST_Response(['pages' => $created], 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function updatePage(WP_REST_Request $request)
    {
        $docId  = (string) $request->get_param('id');
        $pageId = (string) $request->get_param('pageId');
        $page   = DocumentRepository::findPageById($pageId);
        if ($page === null || (string) $page['document_id'] !== $docId) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy trang tư liệu.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $patch = [];
        if (array_key_exists('page_label', $body)) {
            $lbl = Validator::sanitizeSingleLine($body['page_label'], 'page_label', 20, true);
            if ($lbl instanceof WP_Error) {
                return $lbl;
            }
            $patch['page_label'] = $lbl;
        }
        if (array_key_exists('transcript', $body)) {
            $tr = Validator::sanitizeMultiLine($body['transcript'], 'transcript', 10000, false);
            if ($tr instanceof WP_Error) {
                return $tr;
            }
            $patch['transcript'] = $tr;
        }
        if (array_key_exists('sort_order', $body) && is_numeric($body['sort_order'])) {
            $patch['sort_order'] = (int) $body['sort_order'];
        }

        $updated = DocumentRepository::updatePage($pageId, $patch);
        if ($updated instanceof WP_Error) {
            return $updated;
        }

        AuditLog::record('document_page', $pageId, 'update', $page, $updated, 'app');
        DataVersion::bump();

        return new WP_REST_Response(
            DocumentRepository::formatPageForApi($updated, get_current_user_id()),
            200
        );
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deletePage(WP_REST_Request $request)
    {
        $docId  = (string) $request->get_param('id');
        $pageId = (string) $request->get_param('pageId');
        $page   = DocumentRepository::findPageById($pageId);
        if ($page === null || (string) $page['document_id'] !== $docId) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy trang tư liệu.', 'laca'), ['status' => 404]);
        }

        $paths = DocumentRepository::deletePage($pageId);
        foreach ($paths as $path) {
            MediaStorage::deleteFile($path);
        }

        AuditLog::record('document_page', $pageId, 'delete', $page, null, 'app');
        DataVersion::bump();

        return new WP_REST_Response(['deleted' => true, 'id' => $pageId], 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function reorderPages(WP_REST_Request $request)
    {
        $docId = (string) $request->get_param('id');
        if (DocumentRepository::findById($docId) === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy tư liệu.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $orderedIds = $body['page_ids'] ?? null;
        if (!is_array($orderedIds)) {
            return Validator::invalid('page_ids', __('Danh sách thứ tự trang không hợp lệ.', 'laca'));
        }

        DocumentRepository::reorderPages($docId, $orderedIds);
        AuditLog::record('document', $docId, 'reorder_pages', null, ['page_ids' => $orderedIds], 'app');
        DataVersion::bump();

        return new WP_REST_Response(['ok' => true], 200);
    }

    /**
     * Gắn nhiều thành viên vào 1 trang cùng lúc (GP-11 A).
     *
     * @return WP_REST_Response|WP_Error
     */
    public static function attachPersons(WP_REST_Request $request)
    {
        $docId  = (string) $request->get_param('id');
        $pageId = (string) $request->get_param('pageId');
        $page   = DocumentRepository::findPageById($pageId);
        if ($page === null || (string) $page['document_id'] !== $docId) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy trang tư liệu.', 'laca'), ['status' => 404]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $personIds = $body['person_ids'] ?? null;
        if (!is_array($personIds) || $personIds === []) {
            return Validator::invalid('person_ids', __('Vui lòng chọn ít nhất một thành viên.', 'laca'));
        }

        $field = Validator::validateEnum($body['field'] ?? 'all', PersonSourceRepository::FIELDS, 'field');
        if ($field instanceof WP_Error) {
            return $field;
        }
        $quote = Validator::sanitizeMultiLine($body['quote'] ?? null, 'quote', 500, false);
        if ($quote instanceof WP_Error) {
            return $quote;
        }

        $validPersonIds = [];
        foreach ($personIds as $pid) {
            if (is_string($pid) && Validator::isUuid($pid) && PersonRepository::exists($pid)) {
                $validPersonIds[] = $pid;
            }
        }
        if ($validPersonIds === []) {
            return Validator::invalid('person_ids', __('Không tìm thấy thành viên hợp lệ để gắn.', 'laca'));
        }

        $created = PersonSourceRepository::attachPersonsToPage($docId, $pageId, $validPersonIds, $field, $quote);
        AuditLog::record('document_page', $pageId, 'attach_persons', null, ['person_ids' => $validPersonIds, 'field' => $field], 'app');
        DataVersion::bump();

        return new WP_REST_Response(['sources' => $created], 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function getPersonSources(WP_REST_Request $request)
    {
        $personId = (string) $request->get_param('id');
        if (!PersonRepository::exists($personId)) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên.', 'laca'), ['status' => 404]);
        }

        $includeMembers = Capabilities::can(Capabilities::CAP_VIEW);
        $items          = PersonSourceRepository::findByPersonId($personId, $includeMembers);
        $res            = new WP_REST_Response(['items' => $items], 200);
        return self::maybeMarkOfflineCacheable($res);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function createSource(WP_REST_Request $request)
    {
        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $personId = isset($body['person_id']) && is_string($body['person_id']) ? trim($body['person_id']) : '';
        if (!Validator::isUuid($personId) || !PersonRepository::exists($personId)) {
            return Validator::invalid('person_id', __('Thành viên không tồn tại.', 'laca'));
        }
        if (!Capabilities::canEditPerson(get_current_user_id(), $personId)) {
            return new WP_Error(
                'giapha_forbidden',
                __('Bạn chỉ có quyền gắn nguồn tư liệu cho thành viên thuộc chi mình quản lý.', 'laca'),
                ['status' => 403]
            );
        }

        $docId = isset($body['document_id']) && is_string($body['document_id']) ? trim($body['document_id']) : '';
        if (!Validator::isUuid($docId) || DocumentRepository::findById($docId) === null) {
            return Validator::invalid('document_id', __('Tư liệu không tồn tại.', 'laca'));
        }

        $pageId = isset($body['page_id']) && is_string($body['page_id']) ? trim($body['page_id']) : '';
        if ($pageId !== '') {
            $page = DocumentRepository::findPageById($pageId);
            if ($page === null || (string) $page['document_id'] !== $docId) {
                return Validator::invalid('page_id', __('Trang tư liệu không thuộc tài liệu đã chọn.', 'laca'));
            }
        } else {
            $pageId = null;
        }

        $field = Validator::validateEnum($body['field'] ?? 'all', PersonSourceRepository::FIELDS, 'field');
        if ($field instanceof WP_Error) {
            return $field;
        }
        $quote = Validator::sanitizeMultiLine($body['quote'] ?? null, 'quote', 500, false);
        if ($quote instanceof WP_Error) {
            return $quote;
        }

        $created = PersonSourceRepository::insert([
            'person_id'   => $personId,
            'document_id' => $docId,
            'page_id'     => $pageId,
            'field'       => $field,
            'quote'       => $quote,
        ]);
        if ($created instanceof WP_Error) {
            return $created;
        }

        AuditLog::record('person_source', (string) $created['id'], 'create', null, $created, 'app');
        DataVersion::bump();

        return new WP_REST_Response($created, 201);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function updateSource(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = PersonSourceRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy nguồn tư liệu.', 'laca'), ['status' => 404]);
        }
        if (!Capabilities::canEditPerson(get_current_user_id(), (string) $existing['person_id'])) {
            return new WP_Error('giapha_forbidden', __('Bạn không có quyền sửa nguồn tư liệu ngoài chi của mình.', 'laca'), ['status' => 403]);
        }

        $body = self::getJsonBody($request);
        if ($body instanceof WP_Error) {
            return $body;
        }

        $patch = [];
        if (array_key_exists('page_id', $body)) {
            $pid = is_string($body['page_id']) ? trim($body['page_id']) : '';
            if ($pid === '') {
                $patch['page_id'] = null;
            } else {
                $page = DocumentRepository::findPageById($pid);
                if ($page === null || (string) $page['document_id'] !== (string) $existing['document_id']) {
                    return Validator::invalid('page_id', __('Trang tư liệu không thuộc tài liệu này.', 'laca'));
                }
                $patch['page_id'] = $pid;
            }
        }
        if (array_key_exists('field', $body)) {
            $field = Validator::validateEnum($body['field'], PersonSourceRepository::FIELDS, 'field');
            if ($field instanceof WP_Error) {
                return $field;
            }
            $patch['field'] = $field;
        }
        if (array_key_exists('quote', $body)) {
            $quote = Validator::sanitizeMultiLine($body['quote'], 'quote', 500, false);
            if ($quote instanceof WP_Error) {
                return $quote;
            }
            $patch['quote'] = $quote;
        }

        $updated = PersonSourceRepository::update($id, $patch);
        if ($updated instanceof WP_Error) {
            return $updated;
        }

        AuditLog::record('person_source', $id, 'update', $existing, $updated, 'app');
        DataVersion::bump();

        return new WP_REST_Response($updated, 200);
    }

    /**
     * @return WP_REST_Response|WP_Error
     */
    public static function deleteSource(WP_REST_Request $request)
    {
        $id       = (string) $request->get_param('id');
        $existing = PersonSourceRepository::findById($id);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy nguồn tư liệu.', 'laca'), ['status' => 404]);
        }
        if (!Capabilities::canEditPerson(get_current_user_id(), (string) $existing['person_id'])) {
            return new WP_Error('giapha_forbidden', __('Bạn không có quyền xoá nguồn tư liệu ngoài chi của mình.', 'laca'), ['status' => 403]);
        }

        PersonSourceRepository::delete($id);
        AuditLog::record('person_source', $id, 'delete', $existing, null, 'app');
        DataVersion::bump();

        return new WP_REST_Response(['deleted' => true, 'id' => $id], 200);
    }

    /**
     * Chuẩn hoá mảng $_FILES cho cả 1 ảnh lẫn nhiều ảnh (`files[]`).
     *
     * @param mixed $raw
     * @return array<int, array<string, mixed>>
     */
    private static function normalizeUploadedFiles($raw): array
    {
        if (!is_array($raw)) {
            return [];
        }
        if (isset($raw['name']) && is_array($raw['name'])) {
            $out   = [];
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
            return $out;
        }
        if (isset($raw['tmp_name']) && is_string($raw['tmp_name'])) {
            return [$raw];
        }
        return [];
    }
}
