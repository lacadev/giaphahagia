import { normalizeSearchText } from '@/utils/search'

/**
 * Tên giữ chỗ (chưa rõ danh tính / GEDCOM unknown) không dùng để quét trùng người (GP-14 D2).
 */
const PLACEHOLDER_NAMES = new Set([
  'vo danh',
  'khuyet danh',
  'chua ro',
  'khong ro',
  'chua biet',
  'khong ten',
  'unknown',
  'unnamed',
  'no name',
  'n/a',
  '?',
  '...'
])

export function isPlaceholderName(normalizedName: string): boolean {
  const clean = normalizedName.trim()
  if (!clean) return true
  if (PLACEHOLDER_NAMES.has(clean)) return true
  if (/^(?:[?._\-/]+|vo danh\b|khuyet danh\b|unknown\b)/i.test(clean)) {
    return true
  }
  return false
}

export interface PossibleDuplicate {
  id: string
  full_name: string
  birth_year: number | null
}

/**
 * Finds members in the in-memory snapshot with the same normalized name and birth year.
 */
export function findPossibleDuplicates(
  persons: PossibleDuplicate[],
  fullName: string,
  birthYear: number | null
): PossibleDuplicate[] {
  const name = normalizeSearchText(fullName)
  if (name === '' || isPlaceholderName(name)) return []

  return persons.filter(
    (p) =>
      normalizeSearchText(p.full_name) === name &&
      (birthYear == null ? p.birth_year == null : p.birth_year === birthYear)
  )
}

export interface DuplicateScanPerson {
  id: string
  full_name: string
  birth_year: number | null
  death_year: number | null
  death_lunar_year?: number | null
}

export interface DuplicateScanRelationship {
  type: string
  person_a: string
  person_b: string
}

export interface DuplicateGroupMember extends DuplicateScanPerson {
  relationshipCount: number
}

export interface DuplicateGroup {
  members: DuplicateGroupMember[]
}

const PARENT_CHILD_TYPES = new Set(['biological_child', 'adopted_child'])

export function groupPossibleDuplicates(
  persons: DuplicateScanPerson[],
  relationships: DuplicateScanRelationship[]
): DuplicateGroup[] {
  const relationshipCount = new Map<string, number>()
  const parentsOf = new Map<string, Set<string>>()
  for (const r of relationships) {
    relationshipCount.set(
      r.person_a,
      (relationshipCount.get(r.person_a) ?? 0) + 1
    )
    relationshipCount.set(
      r.person_b,
      (relationshipCount.get(r.person_b) ?? 0) + 1
    )
    if (PARENT_CHILD_TYPES.has(r.type)) {
      const parents = parentsOf.get(r.person_b) ?? new Set<string>()
      parents.add(r.person_a)
      parentsOf.set(r.person_b, parents)
    }
  }

  const byName = new Map<string, DuplicateScanPerson[]>()
  for (const person of persons) {
    const name = normalizeSearchText(person.full_name)
    if (name === '' || isPlaceholderName(name)) continue
    const list = byName.get(name)
    if (list) list.push(person)
    else byName.set(name, [person])
  }

  const sharesParent = (a: string, b: string): boolean => {
    const pa = parentsOf.get(a)
    const pb = parentsOf.get(b)
    if (!pa || !pb) return false
    for (const p of pa) if (pb.has(p)) return true
    return false
  }

  const groups: DuplicateGroup[] = []
  for (const sameName of byName.values()) {
    if (sameName.length < 2) continue

    const root = sameName.map((_, i) => i)
    const find = (i: number): number => {
      while (root[i] !== i) {
        root[i] = root[root[i]]
        i = root[i]
      }
      return i
    }
    for (let i = 0; i < sameName.length; i++) {
      for (let j = i + 1; j < sameName.length; j++) {
        const a = sameName[i]
        const b = sameName[j]
        const sameYear = a.birth_year != null && a.birth_year === b.birth_year
        if (sameYear || sharesParent(a.id, b.id)) root[find(j)] = find(i)
      }
    }

    const clusters = new Map<number, DuplicateScanPerson[]>()
    sameName.forEach((person, i) => {
      const key = find(i)
      const list = clusters.get(key)
      if (list) list.push(person)
      else clusters.set(key, [person])
    })
    for (const cluster of clusters.values()) {
      if (cluster.length < 2) continue
      groups.push({
        members: cluster
          .sort(
            (a, b) =>
              (a.birth_year ?? Infinity) - (b.birth_year ?? Infinity) ||
              a.id.localeCompare(b.id)
          )
          .map((person) => ({
            ...person,
            relationshipCount: relationshipCount.get(person.id) ?? 0
          }))
      })
    }
  }

  return groups.sort(
    (a, b) =>
      a.members[0].full_name.localeCompare(b.members[0].full_name, 'vi') ||
      a.members[0].id.localeCompare(b.members[0].id)
  )
}
