import type { BranchItem, Relationship } from '@/types'

export interface ComputedBranchMap {
  personToBranch: Record<string, string>
  branchToMembers: Record<string, string[]>
  branchDescendants: Record<string, string[]>
  founderToBranch: Record<string, string>
}

/**
 * Thuật toán thuần phản chiếu 1:1 với BranchService::computeMembership() phía PHP:
 * - Hậu duệ người khởi chi + vợ/chồng của họ thuộc chi.
 * - Chi lồng nhau: chi có người khởi chi gần nhất thắng (cùng khoảng cách thì chi sâu hơn thắng).
 * - branchToMembers bao gồm cả thành viên của chi con (trưởng chi cha quản lý luôn chi con).
 */
export function computeBranchMembership(
  branches: BranchItem[],
  relationships: Relationship[]
): ComputedBranchMap {
  const childrenOf = new Map<string, string[]>()
  const spousesOf = new Map<string, string[]>()

  const pushUnique = (map: Map<string, string[]>, key: string, val: string) => {
    const arr = map.get(key)
    if (!arr) map.set(key, [val])
    else if (!arr.includes(val)) arr.push(val)
  }

  for (const rel of relationships) {
    if (rel.type === 'biological_child' || rel.type === 'adopted_child') {
      pushUnique(childrenOf, rel.person_a, rel.person_b)
    } else if (rel.type === 'marriage') {
      pushUnique(spousesOf, rel.person_a, rel.person_b)
      pushUnique(spousesOf, rel.person_b, rel.person_a)
    }
  }

  const branchById = new Map<string, BranchItem & { _idx: number }>()
  const childBranches = new Map<string, string[]>()
  branches.forEach((b, idx) => {
    branchById.set(b.id, { ...b, _idx: idx })
    if (b.parent_branch_id) {
      pushUnique(childBranches, b.parent_branch_id, b.id)
    }
  })

  const branchTreeDepth = new Map<string, number>()
  for (const [bid, b] of branchById.entries()) {
    let depth = 0
    let cur = b.parent_branch_id
    const visited = new Set<string>([bid])
    while (cur && branchById.has(cur) && !visited.has(cur)) {
      visited.add(cur)
      depth += 1
      cur = branchById.get(cur)?.parent_branch_id ?? null
    }
    branchTreeDepth.set(bid, depth)
  }

  const branchDescendants: Record<string, string[]> = {}
  for (const bid of branchById.keys()) {
    const desc = [bid]
    const queue = [bid]
    const visited = new Set<string>([bid])
    while (queue.length > 0) {
      const cur = queue.shift()!
      for (const sub of childBranches.get(cur) ?? []) {
        if (!visited.has(sub)) {
          visited.add(sub)
          desc.push(sub)
          queue.push(sub)
        }
      }
    }
    branchDescendants[bid] = desc
  }

  const founderToBranch: Record<string, string> = {}
  const branchToMembers: Record<string, string[]> = {}
  const bestForPerson = new Map<
    string,
    {
      branchId: string
      dist: number
      treeDepth: number
      sort: number
      idx: number
    }
  >()

  for (const [bid, b] of branchById.entries()) {
    const founderId = b.founder_person_id
    if (!founderId) {
      branchToMembers[bid] = []
      continue
    }
    founderToBranch[founderId] = bid

    const distByPerson = new Map<string, number>([[founderId, 0]])
    const queue = [founderId]
    while (queue.length > 0) {
      const cur = queue.shift()!
      const d = distByPerson.get(cur) ?? 0
      for (const childId of childrenOf.get(cur) ?? []) {
        if (!distByPerson.has(childId)) {
          distByPerson.set(childId, d + 1)
          queue.push(childId)
        }
      }
    }

    const memberScores = new Map<string, number>()
    for (const [pid, d] of distByPerson.entries()) {
      memberScores.set(pid, d)
    }
    for (const [pid, d] of distByPerson.entries()) {
      for (const spId of spousesOf.get(pid) ?? []) {
        const spDist = d + 0.1
        const prev = memberScores.get(spId)
        if (prev === undefined || spDist < prev) {
          memberScores.set(spId, spDist)
        }
      }
    }

    branchToMembers[bid] = Array.from(memberScores.keys())

    const treeDepth = branchTreeDepth.get(bid) ?? 0
    const sort = b.sort_order ?? 0
    const idx = b._idx

    for (const [pid, dist] of memberScores.entries()) {
      const candidate = { branchId: bid, dist, treeDepth, sort, idx }
      const prev = bestForPerson.get(pid)
      if (!prev) {
        bestForPerson.set(pid, candidate)
        continue
      }
      const isBetter =
        candidate.dist < prev.dist ||
        (candidate.dist === prev.dist &&
          (candidate.treeDepth > prev.treeDepth ||
            (candidate.treeDepth === prev.treeDepth &&
              (candidate.sort < prev.sort ||
                (candidate.sort === prev.sort && candidate.idx < prev.idx)))))
      if (isBetter) {
        bestForPerson.set(pid, candidate)
      }
    }
  }

  // Đảm bảo chi cha chứa cả thành viên chi con
  for (const [bid, descIds] of Object.entries(branchDescendants)) {
    const merged = new Set<string>(branchToMembers[bid] ?? [])
    for (const subId of descIds) {
      for (const pid of branchToMembers[subId] ?? []) {
        merged.add(pid)
      }
    }
    branchToMembers[bid] = Array.from(merged)
  }

  const personToBranch: Record<string, string> = {}
  for (const [pid, best] of bestForPerson.entries()) {
    personToBranch[pid] = best.branchId
  }

  return {
    personToBranch,
    branchToMembers,
    branchDescendants,
    founderToBranch
  }
}

/**
 * Kiểm tra quyền sửa người ở phía client (dùng chung logic với Capabilities::canEditPerson).
 */
export function canUserEditPerson(params: {
  isEditor: boolean
  editableBranchIds: string[]
  personBranches: Record<string, string>
  personId: string
}): boolean {
  if (params.isEditor) return true
  if (params.editableBranchIds.length === 0) return false
  const bid = params.personBranches[params.personId]
  return Boolean(bid && params.editableBranchIds.includes(bid))
}

/**
 * Trưởng chi không được xoá người khởi chi của bất kỳ chi nào.
 */
export function canUserDeletePerson(params: {
  isEditor: boolean
  editableBranchIds: string[]
  personBranches: Record<string, string>
  branches: BranchItem[]
  personId: string
}): boolean {
  if (params.isEditor) return true
  if (params.branches.some((b) => b.founder_person_id === params.personId)) {
    return false
  }
  return canUserEditPerson(params)
}

/**
 * Lấy tập ID người thuộc chi đang lọc (gồm cả các chi con bên trong chi đó).
 */
export function getFilteredBranchPersonIds(
  branchId: string,
  branches: BranchItem[],
  personBranches: Record<string, string>
): Set<string> {
  const includedBranchIds = new Set<string>([branchId])
  let added = true
  while (added) {
    added = false
    for (const b of branches) {
      if (
        b.parent_branch_id &&
        includedBranchIds.has(b.parent_branch_id) &&
        !includedBranchIds.has(b.id)
      ) {
        includedBranchIds.add(b.id)
        added = true
      }
    }
  }
  const result = new Set<string>()
  for (const [pid, bid] of Object.entries(personBranches)) {
    if (includedBranchIds.has(bid)) {
      result.add(pid)
    }
  }
  return result
}
