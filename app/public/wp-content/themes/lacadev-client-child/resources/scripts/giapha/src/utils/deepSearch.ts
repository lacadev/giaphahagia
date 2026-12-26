import type { Person, Relationship } from '@/types'

export interface DeepMemberFilters {
  query?: string
  generations?: number[]
  branchRootId?: string
  status?: 'all' | 'living' | 'deceased'
  gender?: 'all' | 'male' | 'female' | 'other'
  inLaw?: 'all' | 'blood' | 'in_law'
}

/**
 * Bỏ dấu tiếng Việt (kể cả đ/Đ -> d), viết thường, gọn khoảng trắng.
 */
export function normalizeVi(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Lấy tập ID gồm tổ của chi (`rootId`), toàn bộ con cháu nhiều đời và vợ/chồng của họ.
 */
export function getSubtreeMemberIds(
  rootId: string,
  relationships: Relationship[]
): Set<string> {
  const children = new Map<string, string[]>()
  const spouses = new Map<string, string[]>()

  for (const r of relationships) {
    if (r.type === 'biological_child' || r.type === 'adopted_child') {
      const arr = children.get(r.person_a) ?? []
      arr.push(r.person_b)
      children.set(r.person_a, arr)
    } else if (r.type === 'marriage') {
      const a = spouses.get(r.person_a) ?? []
      a.push(r.person_b)
      spouses.set(r.person_a, a)
      const b = spouses.get(r.person_b) ?? []
      b.push(r.person_a)
      spouses.set(r.person_b, b)
    }
  }

  const ids = new Set<string>([rootId])
  const queue: string[] = [rootId]
  for (let i = 0; i < queue.length; i++) {
    const curr = queue[i]
    const parentSet = [curr, ...(spouses.get(curr) ?? [])]
    for (const p of parentSet) {
      for (const child of children.get(p) ?? []) {
        if (!ids.has(child)) {
          ids.add(child)
          queue.push(child)
        }
      }
    }
  }

  for (const id of Array.from(ids)) {
    for (const sp of spouses.get(id) ?? []) {
      ids.add(sp)
    }
  }

  return ids
}

export function filterMembersDeep(
  persons: Person[],
  relationships: Relationship[],
  filters: DeepMemberFilters
): Person[] {
  const normQuery = filters.query ? normalizeVi(filters.query) : ''
  const genSet =
    filters.generations && filters.generations.length > 0
      ? new Set(filters.generations)
      : null
  const branchSet = filters.branchRootId
    ? getSubtreeMemberIds(filters.branchRootId, relationships)
    : null

  return persons.filter((p) => {
    if (branchSet && !branchSet.has(p.id)) {
      return false
    }
    if (genSet && (p.generation === null || !genSet.has(p.generation))) {
      return false
    }
    if (filters.status === 'living' && p.is_deceased) {
      return false
    }
    if (filters.status === 'deceased' && !p.is_deceased) {
      return false
    }
    if (
      filters.gender &&
      filters.gender !== 'all' &&
      p.gender !== filters.gender
    ) {
      return false
    }
    if (filters.inLaw === 'blood' && p.is_in_law) {
      return false
    }
    if (filters.inLaw === 'in_law' && !p.is_in_law) {
      return false
    }
    if (normQuery) {
      const hay = normalizeVi(`${p.full_name} ${p.other_names ?? ''}`)
      if (!hay.includes(normQuery)) {
        return false
      }
    }
    return true
  })
}
