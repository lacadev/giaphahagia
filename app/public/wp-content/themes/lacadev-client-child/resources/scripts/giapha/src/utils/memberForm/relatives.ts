import type { Person, Relationship } from '@/types'
import type { LinkedRelative } from '@/utils/relationshipValidation'

const PARENT_CHILD_TYPES = new Set(['biological_child', 'adopted_child'])

export interface SavedRelatives {
  parents: LinkedRelative[]
  children: LinkedRelative[]
}

/**
 * Resolves saved parents and children of `personId` directly from snapshot data.
 */
export function loadSavedRelatives(
  persons: Person[],
  relationships: Relationship[],
  personId: string
): SavedRelatives {
  const childIds = new Map<string, boolean>()
  const parentIds = new Map<string, boolean>()

  for (const r of relationships) {
    if (!PARENT_CHILD_TYPES.has(r.type)) continue
    const adopted = r.type === 'adopted_child'
    if (r.person_a === personId) {
      childIds.set(r.person_b, (childIds.get(r.person_b) ?? true) && adopted)
    } else if (r.person_b === personId) {
      parentIds.set(r.person_a, (parentIds.get(r.person_a) ?? true) && adopted)
    }
  }

  const byId = new Map<string, Person>()
  for (const p of persons) byId.set(p.id, p)

  const parents: LinkedRelative[] = []
  parentIds.forEach((adopted, id) => {
    const p = byId.get(id)
    if (p) parents.push({ ...p, adopted })
  })

  const children: LinkedRelative[] = []
  childIds.forEach((adopted, id) => {
    const p = byId.get(id)
    if (p) children.push({ ...p, adopted })
  })

  return { parents, children }
}
