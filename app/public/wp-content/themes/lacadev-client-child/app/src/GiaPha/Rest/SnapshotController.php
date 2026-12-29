<?php
/**
 * REST endpoint GET /giapha/v1/snapshot (ETag/304 + transient cache, 2-3 query).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Rest;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\GalleryAlbumRepository;
use App\GiaPha\Models\GravePhotoRepository;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\PersonSourceRepository;
use App\GiaPha\Models\PrivateDetailsRepository;
use App\GiaPha\Models\RelationshipRepository;
use App\GiaPha\Services\BranchService;
use App\GiaPha\Services\DataVersion;
use App\GiaPha\Services\MediaStorage;
use stdClass;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if (!defined('ABSPATH')) {
    exit;
}

final class SnapshotController extends BaseController
{
    public static function register(): void
    {
        register_rest_route(self::REST_NAMESPACE, '/snapshot', [
            'methods'             => WP_REST_Server::READABLE,
            'callback'            => [self::class, 'handle'],
            'permission_callback' => [self::class, 'requireView'],
        ]);
    }

    public static function handle(WP_REST_Request $request): WP_REST_Response
    {
        $canManage      = Capabilities::can(Capabilities::CAP_MANAGE);
        $canViewMembers = Capabilities::can(Capabilities::CAP_VIEW);
        $isGuest        = !$canViewMembers;
        $maskLiving     = \App\GiaPha\Services\PrivacyFilter::shouldMaskLiving();
        $scope          = $canManage ? 'private' : 'basic';
        $version        = DataVersion::get();
        $userId         = $canViewMembers ? get_current_user_id() : 0;
        $sigDay         = gmdate('Y-m-d', strtotime('+1 day'));
        $etagScope      = ($maskLiving ? "{$scope}-masked" : $scope) . ($isGuest ? '-guest' : '');
        $etag           = DataVersion::buildEtag($version, $etagScope, $userId, $sigDay);

        $ifNoneMatch = $request->get_header('if_none_match');
        if (is_string($ifNoneMatch) && self::etagMatches($ifNoneMatch, $etag)) {
            $notModified = new WP_REST_Response(null, 304);
            $notModified->header('ETag', $etag);
            $notModified->header('Cache-Control', 'private, no-cache');
            return $notModified;
        }

        $cached = DataVersion::getSnapshotCache($version, $scope);
        if ($cached === null) {
            // Đúng 2 query (basic) hoặc 3 query (private). Không cache URL đã ký.
            $rawPersons       = PersonRepository::findAll();
            $rawRelationships = RelationshipRepository::findAll();
            $privateMap       = $canManage ? PrivateDetailsRepository::findAllMap() : null;

            $cached = [
                'persons'       => $rawPersons,
                'relationships' => $rawRelationships,
                'private_map'   => $privateMap,
            ];
            DataVersion::setSnapshotCache($version, $scope, $cached);
        }

        $rawPersons       = is_array($cached['persons'] ?? null) ? $cached['persons'] : [];
        $rawRelationships = is_array($cached['relationships'] ?? null) ? $cached['relationships'] : [];
        $privateMap       = $canManage && is_array($cached['private_map'] ?? null) ? $cached['private_map'] : null;

        $graveCountMap = GravePhotoRepository::countMapAll();
        $persons       = [];
        foreach ($rawPersons as $row) {
            $pid     = (string) $row['id'];
            $private = null;
            if ($canManage) {
                $private = $privateMap[$pid] ?? [
                    'phone_number'      => null,
                    'occupation'        => null,
                    'current_residence' => null,
                ];
            }
            $avatarPath      = isset($row['avatar_path']) && is_string($row['avatar_path']) ? $row['avatar_path'] : null;
            $avatarUrl       = MediaStorage::signUrl($avatarPath, $userId);
            $gravePath       = isset($row['grave_photo_path']) && is_string($row['grave_photo_path']) ? $row['grave_photo_path'] : null;
            $gravePhotoUrl   = MediaStorage::signUrl($gravePath, $userId);
            $gravePhotoCount = $graveCountMap[$pid] ?? ($gravePath !== null && $gravePath !== '' ? 1 : 0);
            $formatted       = PersonRepository::formatForApi($row, $private, $avatarUrl, $gravePhotoUrl, $gravePhotoCount);
            $persons[]       = $maskLiving ? \App\GiaPha\Services\PrivacyFilter::maskPerson($formatted) : $formatted;
        }

        $relationships = [];
        foreach ($rawRelationships as $rel) {
            $relationships[] = RelationshipRepository::formatForApi($rel, $isGuest);
        }

        $branchSnapshot = BranchService::getSnapshotData();
        $sourceSummary  = PersonSourceRepository::findSummaryMap($canViewMembers);
        $personAlbums   = GalleryAlbumRepository::findSnapshotSummaryMap($userId);

        $response = new WP_REST_Response([
            'persons'         => $persons,
            'relationships'   => $relationships,
            'branches'        => $branchSnapshot['branches'],
            'person_branches' => $branchSnapshot['person_branches'] === []
                ? new stdClass()
                : $branchSnapshot['person_branches'],
            'person_sources'  => $sourceSummary === []
                ? new stdClass()
                : $sourceSummary,
            'person_albums'   => $personAlbums === []
                ? new stdClass()
                : $personAlbums,
            'version'         => $version,
        ], 200);
        $response->header('ETag', $etag);
        $response->header('Cache-Control', 'private, no-cache');

        return self::maybeMarkOfflineCacheable($response);
    }

    private static function etagMatches(string $header, string $expectedEtag): bool
    {
        $trimmed = trim($header);
        if ($trimmed === '*') {
            return true;
        }

        $candidates = array_map('trim', explode(',', $trimmed));
        foreach ($candidates as $candidate) {
            if (strpos($candidate, 'W/') === 0) {
                $candidate = substr($candidate, 2);
            }
            if ($candidate === $expectedEtag) {
                return true;
            }
        }

        return false;
    }
}
