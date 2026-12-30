<?php
/**
 * Hàng đợi đóng góp công khai (không cần đăng ký) + đề xuất sửa + duyệt bởi quản trị (GP-08 P3).
 *
 * Bảo mật:
 * - Endpoint khách KHÔNG BAO GIỜ ghi thẳng vào wp_gp_persons / wp_gp_relationships.
 * - Mọi dữ liệu chờ duyệt nằm riêng trong wp_gp_submissions và không xuất hiện trong snapshot/tìm kiếm/thống kê/lịch giỗ.
 * - Validate dữ liệu (kể cả quan hệ, số cha mẹ ruột <= 2, vòng lặp) TRƯỚC khi xếp hàng.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\AccountStatus;
use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Database\Schema;
use App\GiaPha\Database\Transaction;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GalleryRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Models\SettingsRepository;
use WP_Error;
use WP_User;

if (!defined('ABSPATH')) {
    exit;
}

final class SubmissionService
{
    public const TYPE_NEW_PERSON  = 'new_person';
    public const TYPE_EDIT_PERSON = 'edit_person';
    public const TYPE_PHOTOS      = 'photos';

    public const STATUS_PENDING  = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';

    private const ADMIN_EMAIL_THROTTLE_KEY   = 'gp_submission_admin_notify_lock';
    public const ADMIN_NOTIFY_LAST_SENT_OPT  = 'gp_admin_notify_last_sent';
    public const ADMIN_NOTIFY_DIGEST_PENDING = 'gp_admin_notify_digest_pending';
    public const CRON_HOOK_ADMIN_DIGEST      = 'gp_admin_notify_digest';

    /** Các trường công khai cho phép đề xuất sửa (cấm tuyệt đối trường riêng tư) */
    private const EDITABLE_PUBLIC_FIELDS = [
        'full_name',
        'gender',
        'birth_year',
        'birth_month',
        'birth_day',
        'birth_time',
        'death_year',
        'death_month',
        'death_day',
        'death_time',
        'death_lunar_year',
        'death_lunar_month',
        'death_lunar_day',
        'is_deceased',
        'is_in_law',
        'birth_order',
        'other_names',
        'note',
        'burial_place',
        'grave_area',
        'grave_row',
        'grave_number',
        'grave_lat',
        'grave_lng',
    ];

    /**
     * Khách (hoặc thành viên chưa có quyền sửa) gửi đề xuất thêm thành viên mới vào hàng đợi.
     *
     * @param array<string, mixed>      $input
     * @param array<string, mixed>|null $avatarFile
     * @param array{ip_hash: string, captcha_score: ?float} $guardMeta
     * @return array<string, mixed>|WP_Error
     */
    public static function submitNewPerson(array $input, ?array $avatarFile, array $guardMeta)
    {
        $submitter = self::validateSubmitterMeta($input);
        if ($submitter instanceof WP_Error) {
            return $submitter;
        }

        // Validate hồ sơ thành viên (không bao giờ nhận trường private từ khách)
        $personData = isset($input['person']) && is_array($input['person']) ? $input['person'] : $input;
        $validated  = Validator::validatePersonPayload($personData, false, false);
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        // Validate danh sách quan hệ gắn với người đã tồn tại
        $rawRelations = isset($input['relations']) && is_array($input['relations']) ? $input['relations'] : [];
        $relations    = self::validateNewPersonRelations($rawRelations);
        if ($relations instanceof WP_Error) {
            return $relations;
        }

        $avatarRelPath = null;
        $avatarThumb   = null;
        if (is_array($avatarFile) && !empty($avatarFile['tmp_name'])) {
            $opt = MediaStorage::uploadOptimized($avatarFile, 'pending', [
                'max_edge'   => 1024,
                'thumb_edge' => 240,
                'make_thumb' => true,
            ]);
            if ($opt instanceof WP_Error) {
                return $opt;
            }
            $avatarRelPath = $opt['path'];
            $avatarThumb   = $opt['thumb_path'];
        }

        $sourceNote = Validator::sanitizeMultiLine($input['source_note'] ?? null, 'source_note', 500, false);
        if ($sourceNote instanceof WP_Error) {
            return $sourceNote;
        }

        $payload = [
            'person'            => $validated['person'],
            'relations'         => $relations,
            'avatar_path'       => $avatarRelPath,
            'avatar_thumb_path' => $avatarThumb,
        ];
        if ($sourceNote !== null && $sourceNote !== '') {
            $payload['source_note'] = $sourceNote;
        }

        $inserted = self::insertRow([
            'type'              => self::TYPE_NEW_PERSON,
            'target_id'         => null,
            'payload'           => $payload,
            'submitter_user_id' => get_current_user_id() > 0 ? get_current_user_id() : null,
            'submitter_name'    => $submitter['submitter_name'],
            'submitter_contact' => $submitter['submitter_contact'],
            'submitter_note'    => $submitter['submitter_note'],
            'ip_hash'           => $guardMeta['ip_hash'],
            'captcha_score'     => $guardMeta['captcha_score'],
        ]);

        if ($inserted instanceof WP_Error) {
            MediaStorage::deleteFile($avatarRelPath);
            if ($avatarThumb !== $avatarRelPath) {
                MediaStorage::deleteFile($avatarThumb);
            }
            return $inserted;
        }

        self::notifyAdminsThrottled(self::TYPE_NEW_PERSON, $submitter['submitter_name']);

        return [
            'id'         => (string) $inserted['id'],
            'status'     => self::STATUS_PENDING,
            'code'       => strtoupper(substr((string) $inserted['id'], 0, 8)),
            'created_at' => Validator::formatUtcIso((string) $inserted['created_at']),
        ];
    }

    /**
     * Khách/thành viên gửi đề xuất sửa thông tin công khai cho một thành viên hiện có.
     *
     * @param array<string, mixed> $input
     * @param array{ip_hash: string, captcha_score: ?float} $guardMeta
     * @return array<string, mixed>|WP_Error
     */
    public static function submitEditPerson(string $targetId, array $input, array $guardMeta)
    {
        if (!Validator::isUuid($targetId)) {
            return Validator::invalid('target_id', __('Mã thành viên cần đề xuất sửa không hợp lệ.', 'laca'));
        }

        $existing = PersonRepository::findById($targetId);
        if ($existing === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy thành viên cần đề xuất sửa.', 'laca'), ['status' => 404]);
        }

        $submitter = self::validateSubmitterMeta($input);
        if ($submitter instanceof WP_Error) {
            return $submitter;
        }

        $rawFields = isset($input['fields']) && is_array($input['fields']) ? $input['fields'] : [];
        // Chặn tuyệt đối trường riêng tư
        foreach (['phone_number', 'occupation', 'current_residence', 'residence_street', 'residence_old_ward_code', 'residence_new_ward_code'] as $forbidden) {
            unset($rawFields[$forbidden]);
        }

        $filteredInput = [];
        foreach (self::EDITABLE_PUBLIC_FIELDS as $field) {
            if (array_key_exists($field, $rawFields)) {
                $filteredInput[$field] = $rawFields[$field];
            }
        }

        $proposedParentId = isset($input['proposed_parent_id']) && is_string($input['proposed_parent_id'])
            ? trim($input['proposed_parent_id'])
            : '';
        if ($proposedParentId !== '') {
            if (!Validator::isUuid($proposedParentId) || !PersonRepository::exists($proposedParentId) || $proposedParentId === $targetId) {
                return Validator::invalid('proposed_parent_id', __('Cha/mẹ được đề xuất không hợp lệ.', 'laca'));
            }
        }

        $sourceNote = Validator::sanitizeMultiLine($input['source_note'] ?? null, 'source_note', 500, false);
        if ($sourceNote instanceof WP_Error) {
            return $sourceNote;
        }

        if ($filteredInput === [] && $proposedParentId === '') {
            return Validator::invalid('fields', __('Vui lòng thay đổi ít nhất một trường thông tin.', 'laca'));
        }

        $validated = $filteredInput !== []
            ? Validator::validatePersonPayload($filteredInput, true, false)
            : ['person' => []];
        if ($validated instanceof WP_Error) {
            return $validated;
        }

        // GP-08b S2: Khi ẩn thông tin người còn sống với khách, không so đề xuất với giá trị thật
        // của các trường đang bị ẩn (birth_month, birth_day, birth_time, note) để tránh thành oracle dò thông tin.
        $hideLiving   = PrivacyFilter::shouldMaskLiving() && empty($existing['is_deceased']);
        $maskedFields = ['birth_month', 'birth_day', 'birth_time', 'note'];

        $existingForDates = $existing;
        if ($hideLiving) {
            $existingForDates['birth_month'] = null;
            $existingForDates['birth_day']   = null;
            $existingForDates['birth_time']  = null;
        }
        $mergedDatesError = Validator::validateSolarDates(array_merge($existingForDates, $validated['person']));
        if ($mergedDatesError instanceof WP_Error) {
            return $mergedDatesError;
        }

        $changes = [];
        foreach ($validated['person'] as $field => $newVal) {
            $oldVal = $existing[$field] ?? null;
            $oldNorm = self::normalizePersonFieldValue($field, $oldVal);
            $newNorm = self::normalizePersonFieldValue($field, $newVal);

            if ($hideLiving && in_array($field, $maskedFields, true)) {
                // Luôn nhận nếu khách có nhập giá trị (from = null), không so sánh với dữ liệu thật đang bị ẩn.
                if ($newNorm !== null) {
                    $changes[$field] = [
                        'from'   => null,
                        'to'     => $newVal,
                        'masked' => true,
                    ];
                }
                continue;
            }

            if ($oldNorm !== $newNorm) {
                $changes[$field] = [
                    'from' => $oldNorm,
                    'to'   => $newVal,
                ];
            }
        }

        if ($changes === [] && $proposedParentId === '') {
            return Validator::invalid('fields', __('Thông tin đề xuất giống hệt dữ liệu hiện có.', 'laca'));
        }

        $editPayload = ['changes' => $changes];
        if ($proposedParentId !== '') {
            $editPayload['proposed_parent_id'] = $proposedParentId;
        }
        if ($sourceNote !== null && $sourceNote !== '') {
            $editPayload['source_note'] = $sourceNote;
        }

        $inserted = self::insertRow([
            'type'              => self::TYPE_EDIT_PERSON,
            'target_id'         => $targetId,
            'payload'           => $editPayload,
            'submitter_user_id' => get_current_user_id() > 0 ? get_current_user_id() : null,
            'submitter_name'    => $submitter['submitter_name'],
            'submitter_contact' => $submitter['submitter_contact'],
            'submitter_note'    => $submitter['submitter_note'],
            'ip_hash'           => $guardMeta['ip_hash'],
            'captcha_score'     => $guardMeta['captcha_score'],
        ]);

        if ($inserted instanceof WP_Error) {
            return $inserted;
        }

        self::notifyAdminsThrottled(self::TYPE_EDIT_PERSON, $submitter['submitter_name']);

        return [
            'id'         => (string) $inserted['id'],
            'status'     => self::STATUS_PENDING,
            'code'       => strtoupper(substr((string) $inserted['id'], 0, 8)),
            'created_at' => Validator::formatUtcIso((string) $inserted['created_at']),
        ];
    }

    /**
     * Tạo bản ghi gom nhóm ảnh tải lên chờ duyệt (`type=photos`).
     *
     * @param string[] $galleryItemIds
     * @param array{submitter_name: string, submitter_contact: string, submitter_note: ?string} $submitter
     * @param array{ip_hash: string, captcha_score: ?float} $guardMeta
     * @return array<string, mixed>|WP_Error
     */
    public static function createPhotoSubmission(array $galleryItemIds, array $submitter, array $guardMeta)
    {
        $payload = ['gallery_ids' => array_values($galleryItemIds)];
        if (!empty($submitter['album_id']) && is_string($submitter['album_id'])) {
            $payload['album_id'] = $submitter['album_id'];
        }
        $inserted = self::insertRow([
            'type'              => self::TYPE_PHOTOS,
            'target_id'         => !empty($submitter['album_id']) && is_string($submitter['album_id']) ? $submitter['album_id'] : null,
            'payload'           => $payload,
            'submitter_user_id' => get_current_user_id() > 0 ? get_current_user_id() : null,
            'submitter_name'    => $submitter['submitter_name'],
            'submitter_contact' => $submitter['submitter_contact'] ?? null,
            'submitter_note'    => $submitter['submitter_note'] ?? null,
            'ip_hash'           => $guardMeta['ip_hash'],
            'captcha_score'     => $guardMeta['captcha_score'],
        ]);

        if (!($inserted instanceof WP_Error)) {
            self::notifyAdminsThrottled(self::TYPE_PHOTOS, $submitter['submitter_name']);
        }

        return $inserted;
    }

    /**
     * Phân trang danh sách chờ duyệt (quản trị chung hoặc lọc theo chi của trưởng chi).
     *
     * @param array<string, mixed> $filters status, type
     * @return array{items: array<int, array<string, mixed>>, page: int, pageCount: int, total: int, counts: array<string, int>}
     */
    public static function paginate(array $filters = [], int $page = 1, int $perPage = 20, ?int $branchManagerUserId = null): array
    {
        global $wpdb;
        $table = Schema::submissionsTable();

        $perPage = max(1, min(50, $perPage));
        $page    = max(1, $page);

        $where  = [];
        $params = [];

        if (!empty($filters['status']) && is_string($filters['status']) && $filters['status'] !== 'all') {
            $where[]  = 'status = %s';
            $params[] = sanitize_key($filters['status']);
        }
        if (!empty($filters['type']) && is_string($filters['type']) && $filters['type'] !== 'all') {
            $where[]  = 'type = %s';
            $params[] = sanitize_key($filters['type']);
        }

        $whereSql = $where !== [] ? 'WHERE ' . implode(' AND ', $where) : '';

        if ($branchManagerUserId !== null && $branchManagerUserId > 0) {
            // Trưởng chi: lọc đúng các đề xuất thuộc chi họ quản lý
            $allSql = "SELECT * FROM {$table} {$whereSql} ORDER BY created_at DESC, id DESC LIMIT 500";
            $allRows = $params !== []
                ? $wpdb->get_results($wpdb->prepare($allSql, ...$params), ARRAY_A)
                : $wpdb->get_results($allSql, ARRAY_A);
            $filtered = [];
            if (is_array($allRows)) {
                foreach ($allRows as $r) {
                    if (Capabilities::canReviewSubmission($branchManagerUserId, $r)) {
                        $filtered[] = $r;
                    }
                }
            }
            $total     = count($filtered);
            $pageCount = max(1, (int) ceil($total / $perPage));
            $page      = min($page, $pageCount);
            $offset    = ($page - 1) * $perPage;
            $rows      = array_slice($filtered, $offset, $perPage);
        } else {
            $countSql  = "SELECT COUNT(*) FROM {$table} {$whereSql}";
            $total     = (int) ($params !== [] ? $wpdb->get_var($wpdb->prepare($countSql, ...$params)) : $wpdb->get_var($countSql));
            $pageCount = max(1, (int) ceil($total / $perPage));
            $page      = min($page, $pageCount);
            $offset    = ($page - 1) * $perPage;

            $listSql    = "SELECT * FROM {$table} {$whereSql} ORDER BY created_at DESC, id DESC LIMIT %d OFFSET %d";
            $listParams = array_merge($params, [$perPage, $offset]);
            $rows       = $wpdb->get_results($wpdb->prepare($listSql, ...$listParams), ARRAY_A);
        }

        $counts = self::pendingCounts($branchManagerUserId);

        if (!is_array($rows) || $rows === []) {
            return [
                'items'     => [],
                'page'      => $page,
                'pageCount' => $pageCount,
                'total'     => $total,
                'counts'    => $counts,
            ];
        }

        // Batch resolve target_name, related person names & live person rows cho edit_person (không N+1)
        $personIds    = [];
        $editTargetIds = [];
        foreach ($rows as $r) {
            if (!empty($r['target_id']) && Validator::isUuid($r['target_id'])) {
                $tid         = (string) $r['target_id'];
                $personIds[] = $tid;
                if ((string) ($r['type'] ?? '') === self::TYPE_EDIT_PERSON) {
                    $editTargetIds[] = $tid;
                }
            }
            $payload = json_decode((string) $r['payload'], true);
            if (is_array($payload) && !empty($payload['relations']) && is_array($payload['relations'])) {
                foreach ($payload['relations'] as $rel) {
                    if (!empty($rel['related_person_id']) && Validator::isUuid($rel['related_person_id'])) {
                        $personIds[] = (string) $rel['related_person_id'];
                    }
                    if (!empty($rel['other_parent_id']) && Validator::isUuid($rel['other_parent_id'])) {
                        $personIds[] = (string) $rel['other_parent_id'];
                    }
                }
            }
        }
        $personMap     = self::loadPersonNamesMap($personIds);
        $editTargetMap = self::loadPersonsMap($editTargetIds);

        $uid   = get_current_user_id();
        $items = [];
        foreach ($rows as $r) {
            $payload = json_decode((string) $r['payload'], true);
            if (!is_array($payload)) {
                $payload = [];
            }
            if (!empty($payload['avatar_path']) && is_string($payload['avatar_path'])) {
                $payload['avatar_preview_url'] = MediaStorage::signUrl($payload['avatar_path'], $uid);
            }
            if (!empty($payload['relations']) && is_array($payload['relations'])) {
                foreach ($payload['relations'] as &$rel) {
                    $rid = (string) ($rel['related_person_id'] ?? '');
                    if ($rid !== '' && isset($personMap[$rid])) {
                        $rel['related_person_name'] = $personMap[$rid];
                    }
                    $oid = (string) ($rel['other_parent_id'] ?? '');
                    if ($oid !== '' && isset($personMap[$oid])) {
                        $rel['other_parent_name'] = $personMap[$oid];
                    }
                }
                unset($rel);
            }

            $targetId = isset($r['target_id']) && is_string($r['target_id']) && $r['target_id'] !== '' ? $r['target_id'] : null;

            // GP-08b S2: Hiển thị giá trị hiện tại thật từ DB cho quản trị viên (không dựa vào payload đã ẩn).
            if (
                (string) ($r['type'] ?? '') === self::TYPE_EDIT_PERSON &&
                $targetId !== null &&
                isset($editTargetMap[$targetId]) &&
                !empty($payload['changes']) &&
                is_array($payload['changes'])
            ) {
                $liveRow = $editTargetMap[$targetId];
                foreach ($payload['changes'] as $chgField => &$chgDiff) {
                    if (is_array($chgDiff) && in_array($chgField, self::EDITABLE_PUBLIC_FIELDS, true)) {
                        $chgDiff['from'] = self::normalizePersonFieldValue($chgField, $liveRow[$chgField] ?? null);
                    }
                }
                unset($chgDiff);
            }

            $items[] = [
                'id'                => (string) $r['id'],
                'type'              => (string) $r['type'],
                'target_id'         => $targetId,
                'target_name'       => ($targetId !== null && isset($personMap[$targetId])) ? $personMap[$targetId] : null,
                'payload'           => $payload,
                'status'            => (string) $r['status'],
                'submitter_user_id' => isset($r['submitter_user_id']) && $r['submitter_user_id'] !== null ? (int) $r['submitter_user_id'] : null,
                'submitter_name'    => (string) $r['submitter_name'],
                'submitter_contact' => isset($r['submitter_contact']) ? (string) $r['submitter_contact'] : null,
                'submitter_note'    => isset($r['submitter_note']) ? (string) $r['submitter_note'] : null,
                'captcha_score'     => isset($r['captcha_score']) && $r['captcha_score'] !== null ? (float) $r['captcha_score'] : null,
                'review_note'       => isset($r['review_note']) ? (string) $r['review_note'] : null,
                'reviewed_by'       => isset($r['reviewed_by']) && $r['reviewed_by'] !== null ? (int) $r['reviewed_by'] : null,
                'reviewed_at'       => Validator::formatUtcIso(isset($r['reviewed_at']) ? (string) $r['reviewed_at'] : null),
                'created_at'        => Validator::formatUtcIso((string) $r['created_at']) ?? '',
            ];
        }

        return [
            'items'     => $items,
            'page'      => $page,
            'pageCount' => $pageCount,
            'total'     => $total,
            'counts'    => $counts,
        ];
    }

    /**
     * Đếm số mục đang chờ duyệt cho huy hiệu menu admin / trưởng chi.
     *
     * @return array{new_person: int, edit_person: int, photos: int, total: int}
     */
    public static function pendingCounts(?int $branchManagerUserId = null): array
    {
        global $wpdb;
        $table = Schema::submissionsTable();

        if ($branchManagerUserId !== null && $branchManagerUserId > 0) {
            $rows = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT id, type, target_id, payload FROM {$table} WHERE status = %s AND type IN ('new_person', 'edit_person') LIMIT 500",
                    self::STATUS_PENDING
                ),
                ARRAY_A
            );
            $counts = [
                'new_person'  => 0,
                'edit_person' => 0,
                'photos'      => 0,
                'total'       => 0,
            ];
            if (is_array($rows)) {
                foreach ($rows as $r) {
                    if (Capabilities::canReviewSubmission($branchManagerUserId, $r)) {
                        $t = (string) ($r['type'] ?? '');
                        if ($t === self::TYPE_NEW_PERSON || $t === self::TYPE_EDIT_PERSON) {
                            $counts[$t]++;
                        }
                    }
                }
            }
            $counts['total'] = $counts['new_person'] + $counts['edit_person'];
            return $counts;
        }

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT type, COUNT(*) AS cnt FROM {$table} WHERE status = %s GROUP BY type",
                self::STATUS_PENDING
            ),
            ARRAY_A
        );

        $counts = [
            'new_person'  => 0,
            'edit_person' => 0,
            'photos'      => GalleryAlbumRepository::countAllPendingGroups(),
            'total'       => 0,
        ];

        if (is_array($rows)) {
            foreach ($rows as $r) {
                $t = (string) $r['type'];
                if ($t === self::TYPE_NEW_PERSON || $t === self::TYPE_EDIT_PERSON) {
                    $counts[$t] = (int) $r['cnt'];
                }
            }
        }

        $counts['total'] = $counts['new_person'] + $counts['edit_person'] + $counts['photos'];
        return $counts;
    }

    /**
     * Duyệt 1 mục `new_person` hoặc `edit_person` (hỗ trợ admin chỉnh payload trước khi duyệt).
     *
     * @param array<string, mixed>|null $overridePayload
     * @return array<string, mixed>|WP_Error
     */
    public static function approve(
        string $id,
        ?array $overridePayload = null,
        bool $forceOverwrite = false,
        string $reviewNote = ''
    ) {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã đóng góp không hợp lệ.', 'laca'));
        }

        $row = self::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mục đóng góp.', 'laca'), ['status' => 404]);
        }
        if ((string) $row['status'] !== self::STATUS_PENDING) {
            return new WP_Error('giapha_conflict', __('Mục đóng góp này đã được xử lý trước đó.', 'laca'), ['status' => 409]);
        }

        $type    = (string) $row['type'];
        $payload = json_decode((string) $row['payload'], true);
        if (!is_array($payload)) {
            $payload = [];
        }

        $reviewerId = get_current_user_id();
        $now        = gmdate('Y-m-d H:i:s');
        $cleanNote  = Validator::sanitizeMultiLine($reviewNote, 'review_note', 500, false);
        if ($cleanNote instanceof WP_Error) {
            $cleanNote = null;
        }

        if ($type === self::TYPE_NEW_PERSON) {
            $personInput = is_array($overridePayload['person'] ?? null)
                ? $overridePayload['person']
                : (is_array($payload['person'] ?? null) ? $payload['person'] : []);
            $validated   = Validator::validatePersonPayload($personInput, false, false);
            if ($validated instanceof WP_Error) {
                return $validated;
            }

            $relsInput = is_array($overridePayload['relations'] ?? null)
                ? $overridePayload['relations']
                : (is_array($payload['relations'] ?? null) ? $payload['relations'] : []);
            $relations = self::validateNewPersonRelations($relsInput, true);
            if ($relations instanceof WP_Error) {
                return $relations;
            }

            // S2: Giải quyết sẵn mọi quan hệ (kể cả tự nối cha/mẹ còn lại) và kiểm quyền chi TRƯỚC khi mở transaction
            $hasGlobalEdit = ($reviewerId <= 0)
                || Capabilities::can(Capabilities::CAP_EDIT, $reviewerId)
                || Capabilities::can(Capabilities::CAP_MANAGE, $reviewerId);
            // T2: Trưởng chi không được duyệt đề xuất thêm người khi override.relations rỗng (tránh tạo người trôi nổi ngoài chi)
            if (!$hasGlobalEdit && $relations === []) {
                return new WP_Error(
                    'giapha_forbidden',
                    __('Đề xuất phải nối với ít nhất một thành viên trong chi bạn quản lý.', 'laca'),
                    ['status' => 403]
                );
            }
            $resolvedRels = [];
            foreach ($relations as $rel) {
                $relatedId = (string) $rel['related_person_id'];
                $kind      = (string) $rel['relation'];
                $subType   = (string) ($rel['subtype'] ?? 'biological_child');
                $childKind = isset($rel['child_kind']) && is_string($rel['child_kind']) ? $rel['child_kind'] : null;
                $otherPid  = isset($rel['other_parent_id']) && is_string($rel['other_parent_id']) && $rel['other_parent_id'] !== ''
                    ? $rel['other_parent_id']
                    : null;
                $otherUnk  = !empty($rel['other_parent_unknown']);
                $relNote   = null;

                if ($kind === 'spouse') {
                    $rType = 'marriage';
                } elseif ($kind === 'parent') {
                    $rType = $subType;
                } else {
                    // Người mới LÀ con của related_person_id — áp luật H3 (đề xuất cũ không có trường mới không bị chặn duyệt)
                    $effectiveChildKind = $childKind ?? ($subType === 'adopted_child' ? 'nuoi' : 'ruot');
                    $isLegacySubmission = ($childKind === null && $otherPid === null && !$otherUnk);
                    $anchorRow          = PersonRepository::findById($relatedId);
                    if ($anchorRow !== null) {
                        $coCheck = MemberService::resolveChildCoParent(
                            $anchorRow,
                            $effectiveChildKind,
                            $otherPid,
                            $otherUnk || $isLegacySubmission,
                            'relations.other_parent_id'
                        );
                        if ($coCheck instanceof WP_Error) {
                            return $coCheck;
                        }
                        $rType    = $coCheck['rel_type'];
                        $relNote  = $coCheck['rel_note'];
                        $otherPid = $coCheck['other_parent_id'];
                        // Với đề xuất cũ (không có trường mới): nếu neo có đúng 1 vợ/chồng đang chung sống thì vẫn tự nối
                        if ($isLegacySubmission && $otherPid === null && $effectiveChildKind === 'ruot') {
                            $spouses = MemberService::getSpousesForCoParentRule($relatedId, $anchorRow);
                            if (count($spouses) === 1 && $spouses[0]['effective_status'] === 'active') {
                                $otherPid = $spouses[0]['id'];
                            }
                        }
                    } else {
                        $rType = $subType;
                    }
                }

                if (!$hasGlobalEdit) {
                    if (!Capabilities::canEditPerson($reviewerId, $relatedId)) {
                        return new WP_Error(
                            'giapha_forbidden',
                            __('Thành viên liên kết nằm ngoài chi bạn quản lý.', 'laca'),
                            ['status' => 403]
                        );
                    }
                    if ($kind === 'parent' && BranchService::isFounder($relatedId)) {
                        return new WP_Error(
                            'giapha_forbidden',
                            __('Không thể gắn cha/mẹ cho người khởi chi vì nằm ngoài phạm vi chi của bạn.', 'laca'),
                            ['status' => 403]
                        );
                    }
                    if ($kind === 'child' && $otherPid !== null && !Capabilities::canEditPerson($reviewerId, $otherPid)) {
                        return new WP_Error(
                            'giapha_forbidden',
                            __('Cha/mẹ còn lại nằm ngoài chi bạn quản lý.', 'laca'),
                            ['status' => 403]
                        );
                    }
                }

                $resolvedRels[] = [
                    'kind'       => $kind,
                    'related_id' => $relatedId,
                    'type'       => $rType,
                    'note'       => $relNote,
                    'other_pid'  => $otherPid,
                ];
            }

            $pendingAvatar = isset($payload['avatar_path']) && is_string($payload['avatar_path']) ? $payload['avatar_path'] : null;
            $pendingThumb  = isset($payload['avatar_thumb_path']) && is_string($payload['avatar_thumb_path']) ? $payload['avatar_thumb_path'] : null;

            // R17: Chỉ tạo bản ghi trong transaction trước; sau khi commit thành công mới di chuyển ảnh từ pending/ sang avatars/
            $result = Transaction::run(static function () use ($id, $validated, $resolvedRels, $reviewerId, $now, $cleanNote) {
                $personData = $validated['person'];

                $created = PersonRepository::insert($personData);
                if ($created instanceof WP_Error) {
                    return $created;
                }
                $newId = (string) $created['id'];

                $createdRels = [];
                foreach ($resolvedRels as $rel) {
                    $relatedId = $rel['related_id'];
                    $kind      = $rel['kind'];
                    $rType     = $rel['type'];
                    $relNote   = $rel['note'];
                    $otherPid  = $rel['other_pid'];

                    if ($kind === 'spouse') {
                        $personA = $relatedId;
                        $personB = $newId;
                    } elseif ($kind === 'parent') {
                        $personA = $newId;
                        $personB = $relatedId;
                    } else {
                        $personA = $relatedId;
                        $personB = $newId;
                    }

                    if (!RelationshipRepository::existsDuplicate($rType, $personA, $personB)) {
                        $insRel = RelationshipRepository::insert([
                            'type'     => $rType,
                            'person_a' => $personA,
                            'person_b' => $personB,
                            'note'     => $relNote,
                        ]);
                        if ($insRel instanceof WP_Error) {
                            return $insRel;
                        }
                        $createdRels[] = $insRel;
                    }

                    if ($kind === 'child' && $otherPid !== null && $otherPid !== $newId) {
                        if (!RelationshipRepository::existsDuplicate($rType, $otherPid, $newId)) {
                            $insOther = RelationshipRepository::insert([
                                'type'     => $rType,
                                'person_a' => $otherPid,
                                'person_b' => $newId,
                                'note'     => $relNote,
                            ]);
                            if ($insOther instanceof WP_Error) {
                                return $insOther;
                            }
                            $createdRels[] = $insOther;
                        }
                    }
                }

                GenerationService::syncAll();
                self::markReviewed($id, self::STATUS_APPROVED, $reviewerId, $now, $cleanNote);

                $fresh = PersonRepository::findById($newId) ?? $created;
                AuditLog::record(
                    'person',
                    $newId,
                    'approve',
                    null,
                    array_merge($fresh, ['submission_id' => $id, 'relationships_created' => count($createdRels)]),
                    'submission',
                    $reviewerId
                );
                DataVersion::bump();

                return [
                    'approved'              => true,
                    'submission_id'         => $id,
                    'person_id'             => $newId,
                    'person'                => PersonRepository::formatForApi($fresh, null, null),
                    'relationships_created' => count($createdRels),
                ];
            });

            if (!($result instanceof WP_Error) && is_array($result)) {
                $newId = (string) ($result['person_id'] ?? '');
                unset($result['person_id']);

                // R17: Chỉ di chuyển ảnh chân dung từ pending/ sang avatars/ SAU KHI transaction đã commit
                if ($pendingAvatar !== null && $pendingAvatar !== '' && $newId !== '') {
                    $moved = MediaStorage::moveFile($pendingAvatar, 'avatars');
                    if (!($moved instanceof WP_Error)) {
                        PersonRepository::update($newId, ['avatar_path' => $moved]);
                        $fresh = PersonRepository::findById($newId);
                        if ($fresh !== null) {
                            $result['person'] = PersonRepository::formatForApi(
                                $fresh,
                                null,
                                MediaStorage::signUrl($moved, $reviewerId)
                            );
                        }
                        DataVersion::bump();
                    }
                }
                if ($pendingThumb !== null && $pendingThumb !== $pendingAvatar) {
                    MediaStorage::deleteFile($pendingThumb);
                }
            }

            return $result;
        }

        if ($type === self::TYPE_EDIT_PERSON) {
            $targetId = (string) ($row['target_id'] ?? '');
            $existing = PersonRepository::findById($targetId);
            if ($existing === null) {
                return new WP_Error('giapha_not_found', __('Thành viên được đề xuất sửa không còn tồn tại.', 'laca'), ['status' => 404]);
            }

            $changes = is_array($payload['changes'] ?? null) ? $payload['changes'] : [];
            $patch   = [];
            if (is_array($overridePayload['fields'] ?? null)) {
                foreach (self::EDITABLE_PUBLIC_FIELDS as $field) {
                    if (array_key_exists($field, $overridePayload['fields'])) {
                        $patch[$field] = $overridePayload['fields'][$field];
                    }
                }
            } else {
                $conflicts = [];
                foreach ($changes as $field => $diff) {
                    if (!in_array($field, self::EDITABLE_PUBLIC_FIELDS, true) || !is_array($diff)) {
                        continue;
                    }
                    $curNorm = self::normalizePersonFieldValue($field, $existing[$field] ?? null);
                    $fromVal = self::normalizePersonFieldValue($field, $diff['from'] ?? null);

                    // Trường bị ẩn lúc khách gửi (from = null) không kiểm xung đột theo from giả.
                    if (!$forceOverwrite && empty($diff['masked']) && $curNorm !== $fromVal) {
                        $conflicts[$field] = ['expected' => $fromVal, 'current' => $curNorm, 'proposed' => $diff['to'] ?? null];
                    }
                    $patch[$field] = $diff['to'] ?? null;
                }

                if ($conflicts !== []) {
                    return new WP_Error(
                        'giapha_conflict',
                        __('Hồ sơ đã thay đổi sau khi đề xuất được gửi. Xác nhận ghi đè để áp dụng.', 'laca'),
                        ['status' => 409, 'conflicts' => $conflicts]
                    );
                }
            }

            $proposedParentId = isset($payload['proposed_parent_id']) && is_string($payload['proposed_parent_id'])
                ? trim($payload['proposed_parent_id'])
                : '';

            $hasGlobalEdit = ($reviewerId <= 0)
                || Capabilities::can(Capabilities::CAP_EDIT, $reviewerId)
                || Capabilities::can(Capabilities::CAP_MANAGE, $reviewerId);
            if (!$hasGlobalEdit && $proposedParentId !== '') {
                if (!Capabilities::canEditPerson($reviewerId, $proposedParentId) || BranchService::isFounder($targetId)) {
                    return new WP_Error(
                        'giapha_forbidden',
                        __('Cha/mẹ đề xuất nằm ngoài chi bạn quản lý.', 'laca'),
                        ['status' => 403]
                    );
                }
            }

            $validated = $patch !== []
                ? Validator::validatePersonPayload($patch, true, false)
                : ['person' => []];
            if ($validated instanceof WP_Error) {
                return $validated;
            }
            $dateErr = Validator::validateSolarDates(array_merge($existing, $validated['person']));
            if ($dateErr instanceof WP_Error) {
                return $dateErr;
            }

            return Transaction::run(static function () use ($id, $targetId, $existing, $validated, $proposedParentId, $reviewerId, $now, $cleanNote) {
                $updated = $validated['person'] !== []
                    ? PersonRepository::update($targetId, $validated['person'])
                    : $existing;
                if ($updated instanceof WP_Error) {
                    return $updated;
                }

                if ($proposedParentId !== '' && Validator::isUuid($proposedParentId) && PersonRepository::exists($proposedParentId)) {
                    if (!RelationshipRepository::existsDuplicate('biological_child', $proposedParentId, $targetId)) {
                        RelationshipRepository::insert([
                            'type'     => 'biological_child',
                            'person_a' => $proposedParentId,
                            'person_b' => $targetId,
                            'note'     => null,
                        ]);
                        GenerationService::syncAll();
                    }
                }

                self::markReviewed($id, self::STATUS_APPROVED, $reviewerId, $now, $cleanNote);
                AuditLog::record('person', $targetId, 'approve', $existing, array_merge($updated, ['submission_id' => $id]), 'submission', $reviewerId);
                DataVersion::bump();

                return [
                    'approved'      => true,
                    'submission_id' => $id,
                    'person'        => PersonRepository::formatForApi(
                        $updated,
                        null,
                        MediaStorage::signUrl(isset($updated['avatar_path']) ? (string) $updated['avatar_path'] : null, $reviewerId)
                    ),
                ];
            });
        }

        return new WP_Error('giapha_invalid', __('Loại đóng góp này cần duyệt ở tab Ảnh.', 'laca'), ['status' => 400]);
    }

    /**
     * Từ chối 1 mục đóng góp (xoá ảnh đính kèm nếu có, giữ dòng submission trạng thái rejected).
     *
     * @return array<string, mixed>|WP_Error
     */
    public static function reject(string $id, string $reviewNote = '')
    {
        if (!Validator::isUuid($id)) {
            return Validator::invalid('id', __('Mã đóng góp không hợp lệ.', 'laca'));
        }

        $row = self::findById($id);
        if ($row === null) {
            return new WP_Error('giapha_not_found', __('Không tìm thấy mục đóng góp.', 'laca'), ['status' => 404]);
        }
        if ((string) $row['status'] !== self::STATUS_PENDING) {
            return new WP_Error('giapha_conflict', __('Mục đóng góp này đã được xử lý trước đó.', 'laca'), ['status' => 409]);
        }

        $payload    = json_decode((string) $row['payload'], true);
        $reviewerId = get_current_user_id();
        $now        = gmdate('Y-m-d H:i:s');
        $cleanNote  = Validator::sanitizeMultiLine($reviewNote, 'review_note', 500, false);
        if ($cleanNote instanceof WP_Error) {
            $cleanNote = null;
        }

        self::markReviewed($id, self::STATUS_REJECTED, $reviewerId, $now, $cleanNote);

        if (is_array($payload)) {
            if (!empty($payload['avatar_path']) && is_string($payload['avatar_path'])) {
                MediaStorage::deleteFile($payload['avatar_path']);
            }
            if (!empty($payload['avatar_thumb_path']) && is_string($payload['avatar_thumb_path'])) {
                MediaStorage::deleteFile($payload['avatar_thumb_path']);
            }
        }

        AuditLog::record('submission', $id, 'reject', ['type' => $row['type']], ['review_note' => $cleanNote], 'app', $reviewerId);

        return [
            'rejected'      => true,
            'submission_id' => $id,
        ];
    }

    /**
     * Cron: tự động đánh dấu hết hạn (rejected) cho new_person/edit_person pending quá N ngày (lô <= 200).
     */
    public static function expirePending(?int $ttlDays = null, int $batchSize = 200): int
    {
        global $wpdb;
        $days   = $ttlDays ?? (int) (SettingsRepository::get()['submission_pending_ttl_days'] ?? 30);
        $cutoff = gmdate('Y-m-d H:i:s', time() - max(1, $days) * DAY_IN_SECONDS);
        $table  = Schema::submissionsTable();
        $limit  = max(1, min(200, $batchSize));

        $rows = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT * FROM {$table} WHERE status = %s AND type IN (%s, %s) AND created_at < %s ORDER BY created_at ASC LIMIT %d",
                self::STATUS_PENDING,
                self::TYPE_NEW_PERSON,
                self::TYPE_EDIT_PERSON,
                $cutoff,
                $limit
            ),
            ARRAY_A
        );

        if (!is_array($rows) || $rows === []) {
            return 0;
        }

        $now   = gmdate('Y-m-d H:i:s');
        $count = 0;
        foreach ($rows as $row) {
            $id = (string) $row['id'];
            self::markReviewed($id, self::STATUS_REJECTED, 0, $now, __('Tự động hết hạn chờ duyệt.', 'laca'));
            $payload = json_decode((string) $row['payload'], true);
            if (is_array($payload)) {
                if (!empty($payload['avatar_path']) && is_string($payload['avatar_path'])) {
                    MediaStorage::deleteFile($payload['avatar_path']);
                }
                if (!empty($payload['avatar_thumb_path']) && is_string($payload['avatar_thumb_path'])) {
                    MediaStorage::deleteFile($payload['avatar_thumb_path']);
                }
            }
            AuditLog::record('submission', $id, 'reject', ['type' => $row['type']], ['reason' => 'expired'], 'cron', 0);
            $count++;
        }

        return $count;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function findById(string $id): ?array
    {
        global $wpdb;
        $table = Schema::submissionsTable();
        $row   = $wpdb->get_row($wpdb->prepare("SELECT * FROM {$table} WHERE id = %s LIMIT 1", $id), ARRAY_A);
        return is_array($row) ? $row : null;
    }

    /**
     * @param array<string, mixed> $input
     * @return array{submitter_name: string, submitter_contact: ?string, submitter_note: ?string}|WP_Error
     */
    public static function validateSubmitterMeta(array $input)
    {
        $name = Validator::sanitizeSingleLine($input['submitter_name'] ?? null, 'submitter_name', 100, true);
        if ($name instanceof WP_Error) {
            return Validator::invalid('submitter_name', __('Vui lòng nhập họ tên người gửi.', 'laca'));
        }

        // R20: SĐT / email người gửi là tuỳ chọn (rỗng -> NULL)
        $contact = Validator::sanitizeSingleLine($input['submitter_contact'] ?? null, 'submitter_contact', 150, false);
        if ($contact instanceof WP_Error) {
            return $contact;
        }
        $cleanContact = is_string($contact) && trim($contact) !== '' ? trim($contact) : null;

        $note = Validator::sanitizeMultiLine($input['submitter_note'] ?? null, 'submitter_note', 1000, false);
        if ($note instanceof WP_Error) {
            return $note;
        }

        return [
            'submitter_name'    => (string) $name,
            'submitter_contact' => $cleanContact,
            'submitter_note'    => $note,
        ];
    }

    /**
     * Validate mảng quan hệ đề xuất cho thành viên mới (kiểm tồn tại, trùng lặp, mâu thuẫn R14, tối đa 2 cha mẹ ruột, luật H3).
     *
     * @param array<int, mixed> $rawRelations
     * @param bool              $isApproval   True khi duyệt đề xuất (cho phép đề xuất cũ không có trường mới).
     * @return array<int, array<string, mixed>>|WP_Error
     */
    private static function validateNewPersonRelations(array $rawRelations, bool $isApproval = false)
    {
        if (count($rawRelations) > 10) {
            return Validator::invalid('relations', __('Tối đa 10 mối quan hệ trong một lần đề xuất.', 'laca'));
        }

        $clean            = [];
        $seen             = [];
        $relationByTarget = [];
        $relatedIds       = [];
        $bioParentOfMe    = 0;

        foreach ($rawRelations as $idx => $item) {
            if (!is_array($item)) {
                return Validator::invalid("relations.{$idx}", __('Dữ liệu quan hệ không hợp lệ.', 'laca'));
            }
            $relation = (string) ($item['relation'] ?? '');
            if (!in_array($relation, ['parent', 'child', 'spouse'], true)) {
                return Validator::invalid("relations.{$idx}.relation", __('Loại quan hệ chỉ nhận: cha/mẹ, con, hoặc vợ/chồng.', 'laca'));
            }
            $relatedId = (string) ($item['related_person_id'] ?? '');
            if (!Validator::isUuid($relatedId)) {
                return Validator::invalid("relations.{$idx}.related_person_id", __('Vui lòng chọn thành viên liên kết hợp lệ.', 'laca'));
            }
            $subtype = (string) ($item['subtype'] ?? 'biological_child');
            if ($relation === 'spouse') {
                $subtype = 'marriage';
            } elseif (!in_array($subtype, ['biological_child', 'adopted_child'], true)) {
                $subtype = 'biological_child';
            }

            $childKind          = null;
            $otherParentId      = null;
            $otherParentUnknown = false;

            if ($relation === 'child') {
                if (isset($item['child_kind']) && is_string($item['child_kind']) && trim($item['child_kind']) !== '') {
                    $vCk = Validator::validateEnum(trim($item['child_kind']), Validator::CHILD_KINDS, "relations.{$idx}.child_kind");
                    if ($vCk instanceof WP_Error) {
                        return $vCk;
                    }
                    $childKind = $vCk;
                    if ($childKind === 'nuoi') {
                        $subtype = 'adopted_child';
                    } else {
                        $subtype = 'biological_child';
                    }
                }
                if (isset($item['other_parent_id']) && is_string($item['other_parent_id']) && trim($item['other_parent_id']) !== '') {
                    $otherParentId = trim($item['other_parent_id']);
                    if (!Validator::isUuid($otherParentId)) {
                        return Validator::invalid("relations.{$idx}.other_parent_id", __('Mã cha/mẹ còn lại không hợp lệ.', 'laca'));
                    }
                    if ($otherParentId === $relatedId) {
                        return Validator::invalid("relations.{$idx}.other_parent_id", __('Cha và mẹ không thể là cùng một người.', 'laca'));
                    }
                    $relatedIds[] = $otherParentId;
                }
                $otherParentUnknown = Validator::validateBool($item['other_parent_unknown'] ?? false);
            }

            // R14: Từ chối cùng 1 thành viên được gắn 2 loại quan hệ khác nhau (vd: vừa cha vừa con, vừa vợ/chồng vừa con)
            if (isset($relationByTarget[$relatedId]) && $relationByTarget[$relatedId] !== $relation) {
                return Validator::invalid(
                    'relations',
                    __('Quan hệ mâu thuẫn: không thể gắn hai quan hệ khác nhau với cùng một thành viên.', 'laca')
                );
            }
            $relationByTarget[$relatedId] = $relation;

            $key = "{$relation}|{$relatedId}";
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key]   = true;
            $relatedIds[] = $relatedId;

            if ($relation === 'child' && $subtype === 'biological_child') {
                $bioParentOfMe += ($otherParentId !== null ? 2 : 1);
                if ($bioParentOfMe > 2) {
                    return Validator::invalid('relations', __('Một người không thể có quá 2 cha mẹ ruột.', 'laca'));
                }
            }

            $entry = [
                'relation'          => $relation,
                'related_person_id' => $relatedId,
                'subtype'           => $subtype,
            ];
            if ($relation === 'child') {
                if ($childKind !== null) {
                    $entry['child_kind'] = $childKind;
                }
                if ($otherParentId !== null) {
                    $entry['other_parent_id'] = $otherParentId;
                }
                if ($otherParentUnknown) {
                    $entry['other_parent_unknown'] = true;
                }
            }
            $clean[] = $entry;
        }

        if ($relatedIds !== [] && !PersonRepository::existsAll($relatedIds)) {
            return Validator::invalid('relations', __('Có thành viên liên kết không tồn tại trong gia phả.', 'laca'));
        }

        // Kiểm luật H3 cho các đề xuất kiểu "con của X"
        foreach ($clean as $idx => $c) {
            if ($c['relation'] !== 'child') {
                continue;
            }
            $anchorRow = PersonRepository::findById((string) $c['related_person_id']);
            if ($anchorRow === null) {
                continue;
            }
            $hasNewFields = array_key_exists('child_kind', $c) || array_key_exists('other_parent_id', $c) || !empty($c['other_parent_unknown']);
            if ($isApproval && !$hasNewFields) {
                continue;
            }
            $effKind = isset($c['child_kind']) && is_string($c['child_kind'])
                ? $c['child_kind']
                : ($c['subtype'] === 'adopted_child' ? 'nuoi' : 'ruot');
            $coCheck = MemberService::resolveChildCoParent(
                $anchorRow,
                $effKind,
                isset($c['other_parent_id']) && is_string($c['other_parent_id']) ? $c['other_parent_id'] : null,
                !empty($c['other_parent_unknown']),
                "relations.{$idx}.other_parent_id"
            );
            if ($coCheck instanceof WP_Error) {
                return $coCheck;
            }
        }

        // Kiểm tra: nếu đề xuất người mới LÀ cha/mẹ ruột của B thì B hiện không được đã có đủ 2 cha mẹ ruột
        global $wpdb;
        $relsTable = Schema::relationshipsTable();
        $addedParentsByChild = [];
        foreach ($clean as $c) {
            if ($c['relation'] === 'parent' && $c['subtype'] === 'biological_child') {
                $childId = $c['related_person_id'];
                $addedParentsByChild[$childId] = ($addedParentsByChild[$childId] ?? 0) + 1;
            }
        }
        foreach ($addedParentsByChild as $childId => $addCount) {
            $existingBioParents = (int) $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM {$relsTable} WHERE type = 'biological_child' AND person_b = %s",
                    $childId
                )
            );
            if (($existingBioParents + $addCount) > 2) {
                return Validator::invalid('relations', __('Thành viên được chọn đã có đủ 2 cha mẹ ruột.', 'laca'));
            }
        }

        return $clean;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>|WP_Error
     */
    private static function insertRow(array $data)
    {
        global $wpdb;
        $table = Schema::submissionsTable();
        $id    = wp_generate_uuid4();
        $now   = gmdate('Y-m-d H:i:s');

        $payloadJson = wp_json_encode($data['payload'] ?? [], JSON_UNESCAPED_UNICODE);
        $cols        = [
            'id'                => ['%s', $id],
            'type'              => ['%s', (string) $data['type']],
            'target_id'         => ['%s', $data['target_id'] ?? null],
            'payload'           => ['%s', (string) $payloadJson],
            'status'            => ['%s', self::STATUS_PENDING],
            'submitter_user_id' => ['%d', $data['submitter_user_id'] ?? null],
            'submitter_name'    => ['%s', (string) $data['submitter_name']],
            'submitter_contact' => ['%s', $data['submitter_contact'] ?? null],
            'submitter_note'    => ['%s', $data['submitter_note'] ?? null],
            'ip_hash'           => ['%s', (string) $data['ip_hash']],
            'captcha_score'     => ['%s', isset($data['captcha_score']) && $data['captcha_score'] !== null ? number_format((float) $data['captcha_score'], 2, '.', '') : null],
            'created_at'        => ['%s', $now],
        ];

        $colNames = [];
        $ph       = [];
        $values   = [];
        foreach ($cols as $col => [$fmt, $val]) {
            $colNames[] = $col;
            if ($val === null) {
                $ph[] = 'NULL';
            } else {
                $ph[]     = $fmt;
                $values[] = $val;
            }
        }

        $sql = sprintf('INSERT INTO %s (%s) VALUES (%s)', $table, implode(', ', $colNames), implode(', ', $ph));
        $ok  = $wpdb->query($wpdb->prepare($sql, ...$values));
        if ($ok === false) {
            return new WP_Error('giapha_server', __('Không thể lưu đóng góp vào hàng đợi.', 'laca'), ['status' => 500]);
        }

        AdminNotificationService::invalidateCache();

        return self::findById($id) ?? ['id' => $id, 'created_at' => $now];
    }

    private static function markReviewed(string $id, string $status, int $reviewerId, string $now, ?string $reviewNote): void
    {
        global $wpdb;
        $table = Schema::submissionsTable();
        $sets  = ['status = %s', 'reviewed_at = %s'];
        $vals  = [$status, $now];

        if ($reviewerId > 0) {
            $sets[] = 'reviewed_by = %d';
            $vals[] = $reviewerId;
        } else {
            $sets[] = 'reviewed_by = NULL';
        }

        if ($reviewNote !== null && $reviewNote !== '') {
            $sets[] = 'review_note = %s';
            $vals[] = $reviewNote;
        }

        $vals[] = $id;
        $wpdb->query($wpdb->prepare("UPDATE {$table} SET " . implode(', ', $sets) . ' WHERE id = %s', ...$vals));
        AdminNotificationService::invalidateCache();
    }

    /**
     * Chuẩn hoá giá trị trường thành viên để so sánh/hiển thị nhất quán.
     *
     * @param mixed $val
     * @return int|string|null
     */
    private static function normalizePersonFieldValue(string $field, $val)
    {
        if (in_array($field, ['is_deceased', 'is_in_law'], true)) {
            return (int) $val;
        }
        if (in_array($field, ['birth_time', 'death_time'], true)) {
            return Validator::formatTimeShort($val !== null ? (string) $val : null);
        }
        if (in_array($field, ['birth_year', 'birth_month', 'birth_day', 'death_year', 'death_month', 'death_day', 'death_lunar_year', 'death_lunar_month', 'death_lunar_day', 'birth_order'], true)) {
            return $val !== null && $val !== '' ? (int) $val : null;
        }
        return $val !== null && $val !== '' ? (string) $val : null;
    }

    /**
     * Batch nạp bản ghi thành viên theo danh sách UUID cho trang Chờ duyệt (không N+1).
     *
     * @param string[] $ids
     * @return array<string, array<string, mixed>>
     */
    private static function loadPersonsMap(array $ids): array
    {
        $unique = array_values(array_unique(array_filter($ids, static fn($v): bool => is_string($v) && Validator::isUuid($v))));
        if ($unique === []) {
            return [];
        }
        global $wpdb;
        $table = Schema::personsTable();
        $ph    = implode(',', array_fill(0, count($unique), '%s'));
        $rows  = $wpdb->get_results($wpdb->prepare("SELECT * FROM {$table} WHERE id IN ({$ph})", ...$unique), ARRAY_A);
        $map   = [];
        if (is_array($rows)) {
            foreach ($rows as $r) {
                $map[(string) $r['id']] = $r;
            }
        }
        return $map;
    }

    /**
     * @param string[] $ids
     * @return array<string, string>
     */
    private static function loadPersonNamesMap(array $ids): array
    {
        $unique = array_values(array_unique(array_filter($ids, static fn($v): bool => is_string($v) && Validator::isUuid($v))));
        if ($unique === []) {
            return [];
        }
        global $wpdb;
        $table = Schema::personsTable();
        $ph    = implode(',', array_fill(0, count($unique), '%s'));
        $rows  = $wpdb->get_results($wpdb->prepare("SELECT id, full_name FROM {$table} WHERE id IN ({$ph})", ...$unique), ARRAY_A);
        $map   = [];
        if (is_array($rows)) {
            foreach ($rows as $r) {
                $map[(string) $r['id']] = (string) $r['full_name'];
            }
        }
        return $map;
    }

    /**
     * Gửi email báo quản trị viên khi có đóng góp mới (tối đa 1 email ngay / 15 phút).
     * Các mục phát sinh trong khung 15 phút được hẹn 1 lịch digest `gp_admin_notify_digest`
     * sau khi hết khung khoá 30 giây để gộp gửi đầy đủ, không bỏ sót (GP-23).
     */
    private static function notifyAdminsThrottled(string $type, string $submitterName): void
    {
        $lockUntil = get_transient(self::ADMIN_EMAIL_THROTTLE_KEY);
        if ($lockUntil !== false && $lockUntil !== '') {
            $expiresAt = is_numeric($lockUntil) ? (int) $lockUntil : (time() + 15 * MINUTE_IN_SECONDS);
            $runAt     = max(time() + 30, $expiresAt + 30);
            update_option(self::ADMIN_NOTIFY_DIGEST_PENDING, '1', false);
            if (!wp_next_scheduled(self::CRON_HOOK_ADMIN_DIGEST)) {
                wp_schedule_single_event($runAt, self::CRON_HOOK_ADMIN_DIGEST);
            }
            return;
        }

        $expiresAt = time() + 15 * MINUTE_IN_SECONDS;
        set_transient(self::ADMIN_EMAIL_THROTTLE_KEY, $expiresAt, 15 * MINUTE_IN_SECONDS);

        $sent = self::sendAdminNotificationEmails(false, $type, $submitterName);
        if ($sent > 0) {
            update_option(self::ADMIN_NOTIFY_LAST_SENT_OPT, gmdate('Y-m-d\TH:i:s\Z'), false);
            delete_option(self::ADMIN_NOTIFY_DIGEST_PENDING);
        }
    }

    /**
     * Cron `gp_admin_notify_digest`: gửi 1 email tổng hợp nếu có mục mới kể từ lần gửi trước.
     */
    public static function sendAdminDigestEmail(): int
    {
        $lastSent      = (string) get_option(self::ADMIN_NOTIFY_LAST_SENT_OPT, '');
        $digestPending = (string) get_option(self::ADMIN_NOTIFY_DIGEST_PENDING, '') === '1';
        AdminNotificationService::invalidateCache();
        $probe = AdminNotificationService::collect(10, 0);

        $hasNew = false;
        if ($probe['total'] > 0 && $probe['items'] !== []) {
            if ($lastSent === '' || $digestPending) {
                $hasNew = true;
            } else {
                foreach ($probe['items'] as $item) {
                    if (strcmp((string) ($item['created_at'] ?? ''), $lastSent) > 0) {
                        $hasNew = true;
                        break;
                    }
                }
            }
        }

        delete_option(self::ADMIN_NOTIFY_DIGEST_PENDING);
        if (!$hasNew) {
            return 0;
        }

        $sent = self::sendAdminNotificationEmails(true, null, '');
        if ($sent > 0) {
            update_option(self::ADMIN_NOTIFY_LAST_SENT_OPT, gmdate('Y-m-d\TH:i:s\Z'), false);
        }
        return $sent;
    }

    /**
     * Gửi email từng quản trị viên một với đúng locale cá nhân (switch_to_locale).
     * Liệt kê tối đa 10 mục mới nhất từ AdminNotificationService và tổng số mục cần xử lý.
     */
    private static function sendAdminNotificationEmails(bool $isDigest, ?string $triggerType, string $submitterName): int
    {
        $recipients = self::resolveAdminEmailRecipients();
        if ($recipients === []) {
            return 0;
        }

        $site     = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);
        $validTab = in_array($triggerType, [self::TYPE_NEW_PERSON, self::TYPE_EDIT_PERSON, self::TYPE_PHOTOS], true)
            ? (string) $triggerType
            : '';
        $reviewUrl = (!$isDigest && $validTab !== '')
            ? home_url('/gia-pha/dashboard/cho-duyet?tab=' . $validTab)
            : home_url('/gia-pha/dashboard/cho-duyet');

        $sentCount = 0;
        foreach ($recipients as $rcpt) {
            $locale   = (string) ($rcpt['locale'] ?? '');
            $switched = false;
            if ($locale !== '') {
                $switched = switch_to_locale($locale);
            }

            $data  = AdminNotificationService::collect(10, 0);
            $total = (int) $data['total'];

            $typeLabels = [
                self::TYPE_NEW_PERSON  => __('Đóng góp thành viên mới', 'laca'),
                self::TYPE_EDIT_PERSON => __('Đề xuất chỉnh sửa thông tin', 'laca'),
                self::TYPE_PHOTOS      => __('Ảnh tải lên thư viện', 'laca'),
            ];
            $label = ($triggerType !== null && isset($typeLabels[$triggerType]))
                ? $typeLabels[$triggerType]
                : __('Đóng góp mới', 'laca');

            if ($isDigest) {
                $subject = sprintf(
                    /* translators: 1: tên trang, 2: tổng số mục đang chờ duyệt */
                    __('[%1$s] Tổng hợp %2$d mục chờ duyệt', 'laca'),
                    $site,
                    $total
                );
                $intro = sprintf(
                    /* translators: %d: tổng số mục đang chờ xử lý */
                    __('Kính gửi Ban quản trị, hiện có %d mục đang chờ xử lý trên hệ thống gia phả.', 'laca'),
                    $total
                );
            } else {
                $subject = sprintf(
                    /* translators: 1: tên trang, 2: loại đóng góp */
                    __('[%1$s] Có %2$s chờ duyệt', 'laca'),
                    $site,
                    $label
                );
                $intro = $submitterName !== ''
                    ? sprintf(
                        /* translators: 1: loại đóng góp, 2: tên người gửi, 3: tổng số mục đang chờ duyệt */
                        __('Kính gửi Ban quản trị, vừa có mục mới: %1$s (người gửi: %2$s). Tổng số mục đang chờ xử lý: %3$d.', 'laca'),
                        $label,
                        $submitterName,
                        $total
                    )
                    : sprintf(
                        /* translators: 1: loại đóng góp, 2: tổng số mục đang chờ duyệt */
                        __('Kính gửi Ban quản trị, vừa có mục mới: %1$s. Tổng số mục đang chờ xử lý: %2$d.', 'laca'),
                        $label,
                        $total
                    );
            }

            $lines = [$intro];
            if (!empty($data['items'])) {
                $lines[] = __('Danh sách mục mới nhất:', 'laca');
                $list    = [];
                foreach ($data['items'] as $item) {
                    $ts      = strtotime((string) ($item['created_at'] ?? ''));
                    $timeStr = $ts !== false ? wp_date('H:i d/m/Y', $ts) : '';
                    $actor   = trim((string) ($item['actor'] ?? ''));
                    $action  = trim((string) ($item['action'] ?? ''));
                    $text    = $actor !== '' ? ($actor . ' ' . $action) : $action;
                    $list[]  = $timeStr !== '' ? sprintf('- %s (%s)', $text, $timeStr) : sprintf('- %s', $text);
                }
                $lines[] = implode("\n", $list);
            }

            $lines[] = sprintf(
                /* translators: %s: liên kết mở trang chờ duyệt */
                __('Xem và duyệt tại: %s', 'laca'),
                $reviewUrl
            );

            $body = implode("\n\n", $lines) . "\n";

            if (@wp_mail((string) $rcpt['email'], $subject, $body)) {
                $sentCount++;
            }

            if ($switched) {
                restore_previous_locale();
            }
        }

        return $sentCount;
    }

    /**
     * Lấy danh sách quản trị viên nhận email không trùng lặp (kèm locale cá nhân).
     *
     * @return array<int, array{email: string, locale: string}>
     */
    private static function resolveAdminEmailRecipients(): array
    {
        global $wpdb;
        $capKey = $wpdb->get_blog_prefix() . 'capabilities';
        // Query trực tiếp bảng usermeta để không bị SuperUserVisibility (pre_get_users) loại mất admin khi khách gửi hoặc chạy WP-Cron.
        $adminIds = $wpdb->get_col(
            $wpdb->prepare(
                "SELECT DISTINCT user_id FROM {$wpdb->usermeta}
                 WHERE meta_key = %s AND (meta_value LIKE %s OR meta_value LIKE %s)",
                $capKey,
                '%"administrator"%',
                '%"' . $wpdb->esc_like(Capabilities::ROLE_ADMIN) . '"%'
            )
        );

        $seen       = [];
        $recipients = [];
        if (is_array($adminIds) && $adminIds !== []) {
            $intIds = array_values(array_unique(array_map('intval', $adminIds)));
            cache_users($intIds);
            foreach ($intIds as $uid) {
                $u = get_userdata($uid);
                if (!$u instanceof WP_User || !AccountStatus::isActive((int) $u->ID)) {
                    continue;
                }
                if (!user_can($u, 'manage_options') && !in_array(Capabilities::ROLE_ADMIN, (array) $u->roles, true)) {
                    continue;
                }
                $email = trim((string) $u->user_email);
                if ($email === '' || !is_email($email)) {
                    continue;
                }
                $key = strtolower($email);
                if (isset($seen[$key])) {
                    continue;
                }
                $seen[$key]   = true;
                $recipients[] = [
                    'email'  => $email,
                    'locale' => (string) get_user_locale($u),
                ];
            }
        }

        $siteAdminEmail = trim((string) get_option('admin_email'));
        if ($siteAdminEmail !== '' && is_email($siteAdminEmail)) {
            $key = strtolower($siteAdminEmail);
            if (!isset($seen[$key])) {
                $seen[$key]   = true;
                $recipients[] = [
                    'email'  => $siteAdminEmail,
                    'locale' => (string) get_locale(),
                ];
            }
        }

        return $recipients;
    }
}
