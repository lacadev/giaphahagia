<?php
/**
 * Suy diễn thành viên thuộc từng chi họ và phân quyền theo chi (GP-11 C).
 *
 * Luật:
 * - Người thuộc chi B = người khởi chi F, mọi hậu duệ của F (biological_child | adopted_child),
 *   và vợ/chồng (marriage) của F cùng vợ/chồng của mọi hậu duệ đó.
 * - Khi chi lồng nhau: `branchOf(personId)` trả chi có người khởi chi gần nhất (độ sâu nhỏ nhất;
 *   cùng độ sâu thì chi con thắng chi cha, rồi theo sort_order).
 * - `membersOf(branchId)` trả toàn bộ thành viên nằm trong chi đó (gồm cả chi con lồng bên trong)
 *   để trưởng chi cha cũng có quyền quản lý chi con.
 * - Cache theo DataVersion (cả static memory lẫn transient) -> 0 query lặp trong request.
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\BranchRepository;
use App\GiaPha\Models\RelationshipRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class BranchService
{
    /** @var array{version: string, data: array<string, mixed>}|null */
    private static ?array $memoryCache = null;

    public static function flushCache(): void
    {
        self::$memoryCache = null;
    }

    /**
     * Thuật toán thuần (dễ unit-test không cần DB) suy diễn toàn bộ cấu trúc chi.
     *
     * @param array<int, array<string, mixed>> $branches
     * @param array<int, array<string, mixed>> $relationships
     * @return array{
     *   branches: array<int, array<string, mixed>>,
     *   person_to_branch: array<string, string>,
     *   branch_to_members: array<string, string[]>,
     *   founder_to_branch: array<string, string>,
     *   branch_descendants: array<string, string[]>
     * }
     */
    public static function computeMembership(array $branches, array $relationships): array
    {
        $childrenOf = [];
        $spousesOf  = [];

        foreach ($relationships as $rel) {
            $type = (string) ($rel['type'] ?? '');
            $a    = (string) ($rel['person_a'] ?? '');
            $b    = (string) ($rel['person_b'] ?? '');
            if ($a === '' || $b === '') {
                continue;
            }
            if ($type === 'biological_child' || $type === 'adopted_child') {
                $childrenOf[$a][] = $b;
            } elseif ($type === 'marriage') {
                $spousesOf[$a][] = $b;
                $spousesOf[$b][] = $a;
            }
        }

        // Xây cây chi cha -> chi con (để xác định độ sâu chi khi tie-break & quyền kế thừa)
        $branchById   = [];
        $childBranches = [];
        foreach ($branches as $idx => $b) {
            $bid = (string) ($b['id'] ?? '');
            if ($bid === '') {
                continue;
            }
            $b['_idx'] = $idx;
            $branchById[$bid] = $b;
            $pid = !empty($b['parent_branch_id']) ? (string) $b['parent_branch_id'] : '';
            if ($pid !== '') {
                $childBranches[$pid][] = $bid;
            }
        }

        // Độ sâu phân cấp chi (chi con có branchDepth lớn hơn chi cha)
        $branchTreeDepth = [];
        foreach ($branchById as $bid => $b) {
            $depth   = 0;
            $cur     = !empty($b['parent_branch_id']) ? (string) $b['parent_branch_id'] : '';
            $visited = [$bid => true];
            while ($cur !== '' && isset($branchById[$cur]) && !isset($visited[$cur])) {
                $visited[$cur] = true;
                $depth++;
                $cur = !empty($branchById[$cur]['parent_branch_id']) ? (string) $branchById[$cur]['parent_branch_id'] : '';
            }
            $branchTreeDepth[$bid] = $depth;
        }

        // Danh sách chi con cháu (bao gồm chính nó) của mỗi chi
        $branchDescendants = [];
        foreach (array_keys($branchById) as $bid) {
            $desc    = [$bid];
            $queue   = [$bid];
            $visited = [$bid => true];
            while (!empty($queue)) {
                $cur = array_shift($queue);
                foreach ($childBranches[$cur] ?? [] as $subId) {
                    if (!isset($visited[$subId])) {
                        $visited[$subId] = true;
                        $desc[]          = $subId;
                        $queue[]         = $subId;
                    }
                }
            }
            $branchDescendants[$bid] = $desc;
        }

        $founderToBranch = [];
        $branchToMembers = [];
        // Lưu ứng viên tốt nhất cho từng person: ['branch_id', 'dist', 'tree_depth', 'sort', 'idx']
        $bestForPerson = [];

        foreach ($branchById as $bid => $b) {
            $founderId = (string) ($b['founder_person_id'] ?? '');
            if ($founderId === '') {
                $branchToMembers[$bid] = [];
                continue;
            }
            $founderToBranch[$founderId] = $bid;

            // BFS từ người khởi chi xuống các đời hậu duệ
            $distByPerson = [$founderId => 0];
            $queue        = [$founderId];
            while (!empty($queue)) {
                $cur  = array_shift($queue);
                $dist = $distByPerson[$cur];
                foreach ($childrenOf[$cur] ?? [] as $childId) {
                    if (!isset($distByPerson[$childId])) {
                        $distByPerson[$childId] = $dist + 1;
                        $queue[]                = $childId;
                    }
                }
            }

            // Gộp vợ/chồng của khởi chi và mọi hậu duệ (cùng độ sâu, +0.1 ưu tiên huyết thống nếu trùng)
            $memberScores = [];
            foreach ($distByPerson as $pid => $d) {
                $memberScores[$pid] = (float) $d;
            }
            foreach ($distByPerson as $pid => $d) {
                foreach ($spousesOf[$pid] ?? [] as $spId) {
                    $spDist = $d + 0.1;
                    if (!isset($memberScores[$spId]) || $spDist < $memberScores[$spId]) {
                        $memberScores[$spId] = $spDist;
                    }
                }
            }

            $branchToMembers[$bid] = array_keys($memberScores);

            $tDepth = $branchTreeDepth[$bid] ?? 0;
            $sort   = (int) ($b['sort_order'] ?? 0);
            $idx    = (int) ($b['_idx'] ?? 0);

            foreach ($memberScores as $pid => $dist) {
                $candidate = [
                    'branch_id'  => $bid,
                    'dist'       => $dist,
                    'tree_depth' => $tDepth,
                    'sort'       => $sort,
                    'idx'        => $idx,
                ];
                if (!isset($bestForPerson[$pid])) {
                    $bestForPerson[$pid] = $candidate;
                    continue;
                }
                $prev = $bestForPerson[$pid];
                $better = false;
                if ($candidate['dist'] < $prev['dist']) {
                    $better = true;
                } elseif ($candidate['dist'] === $prev['dist']) {
                    if ($candidate['tree_depth'] > $prev['tree_depth']) {
                        $better = true;
                    } elseif ($candidate['tree_depth'] === $prev['tree_depth']) {
                        if ($candidate['sort'] < $prev['sort'] || ($candidate['sort'] === $prev['sort'] && $candidate['idx'] < $prev['idx'])) {
                            $better = true;
                        }
                    }
                }
                if ($better) {
                    $bestForPerson[$pid] = $candidate;
                }
            }
        }

        $personToBranch = [];
        foreach ($bestForPerson as $pid => $info) {
            $personToBranch[$pid] = $info['branch_id'];
        }

        $formattedBranches = [];
        foreach ($branches as $b) {
            $formattedBranches[] = BranchRepository::formatForApi($b);
        }

        return [
            'branches'           => $formattedBranches,
            'person_to_branch'   => $personToBranch,
            'branch_to_members'  => $branchToMembers,
            'founder_to_branch'  => $founderToBranch,
            'branch_descendants' => $branchDescendants,
        ];
    }

    /**
     * Nạp dữ liệu chi có cache theo DataVersion.
     *
     * @return array<string, mixed>
     */
    public static function getComputed(): array
    {
        $version = DataVersion::get();
        if (self::$memoryCache !== null && self::$memoryCache['version'] === $version) {
            return self::$memoryCache['data'];
        }

        $transientKey = 'gp_branches_v_' . substr(md5($version), 0, 16);
        $cached       = get_transient($transientKey);
        if (is_array($cached) && isset($cached['person_to_branch'], $cached['branch_to_members'])) {
            self::$memoryCache = ['version' => $version, 'data' => $cached];
            return $cached;
        }

        $branches      = BranchRepository::findAll();
        $relationships = RelationshipRepository::findAll();
        $computed      = self::computeMembership($branches, $relationships);

        set_transient($transientKey, $computed, 15 * MINUTE_IN_SECONDS);
        self::$memoryCache = ['version' => $version, 'data' => $computed];

        return $computed;
    }

    /**
     * Chi gần nhất chứa người này (null nếu ngoài mọi chi).
     */
    public static function branchOf(string $personId): ?string
    {
        $data = self::getComputed();
        return isset($data['person_to_branch'][$personId]) ? (string) $data['person_to_branch'][$personId] : null;
    }

    /**
     * Toàn bộ thành viên thuộc 1 chi (bao gồm chi con lồng bên trong).
     *
     * @return string[]
     */
    public static function membersOf(string $branchId): array
    {
        $data = self::getComputed();
        $list = $data['branch_to_members'][$branchId] ?? [];
        return is_array($list) ? $list : [];
    }

    /**
     * Kiểm tra một người có đang là người khởi chi của bất kỳ chi nào không.
     */
    public static function isFounder(string $personId): bool
    {
        $data = self::getComputed();
        return isset($data['founder_to_branch'][$personId]);
    }

    /**
     * Kiểm tra một người có là người khởi chi của một trong các chi nằm trong danh sách quản lý trực tiếp không.
     *
     * @param string[] $branchIds
     */
    public static function isFounderOfAny(string $personId, array $branchIds): bool
    {
        $data = self::getComputed();
        $fid  = $data['founder_to_branch'][$personId] ?? null;
        return $fid !== null && in_array($fid, $branchIds, true);
    }

    /**
     * Danh sách branch_id mà user có quyền sửa (gồm chi được gán + các chi con của chi đó).
     * Nếu user có cap giapha_edit thì trả toàn bộ branch_id.
     *
     * @return string[]
     */
    public static function editableBranchIds(int $userId): array
    {
        if ($userId <= 0) {
            return [];
        }
        $data = self::getComputed();
        if (Capabilities::can(Capabilities::CAP_EDIT, $userId)) {
            return array_values(array_map(
                static fn(array $b): string => (string) $b['id'],
                $data['branches'] ?? []
            ));
        }
        if (!Capabilities::can(Capabilities::CAP_VIEW, $userId)) {
            return [];
        }

        $direct = BranchRepository::findManagedBranchIds($userId);
        if ($direct === []) {
            return [];
        }

        $expanded = [];
        $descMap  = $data['branch_descendants'] ?? [];
        foreach ($direct as $bid) {
            foreach ($descMap[$bid] ?? [$bid] as $subId) {
                $expanded[$subId] = true;
            }
        }
        return array_keys($expanded);
    }

    /**
     * Kiểm tra user (là trưởng chi) có chứa $personId trong bất kỳ chi nào họ quản lý không.
     */
    public static function isPersonInManagedBranches(int $userId, string $personId): bool
    {
        $editableBranches = self::editableBranchIds($userId);
        if ($editableBranches === []) {
            return false;
        }
        $data = self::getComputed();
        // Kiểm tra theo chi gần nhất trước (O(1))
        $nearest = $data['person_to_branch'][$personId] ?? null;
        if ($nearest !== null && in_array($nearest, $editableBranches, true)) {
            return true;
        }
        // Fallback: người có thể nằm trong branch_to_members của 1 chi cha được gán
        foreach ($editableBranches as $bid) {
            if (in_array($personId, $data['branch_to_members'][$bid] ?? [], true)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Dữ liệu chi gọn để trả kèm trong SnapshotController.
     *
     * @return array{branches: array<int, array<string, mixed>>, person_branches: array<string, string>}
     */
    public static function getSnapshotData(): array
    {
        $data = self::getComputed();
        return [
            'branches'        => $data['branches'] ?? [],
            'person_branches' => $data['person_to_branch'] ?? [],
        ];
    }
}
