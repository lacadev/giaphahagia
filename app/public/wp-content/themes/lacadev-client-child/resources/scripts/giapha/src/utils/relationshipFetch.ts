import type {
  EnrichedRelationship,
  RelationshipStats
} from '@/components/relationship/relationshipTypes'
import type { TranslationKey, TranslationValues } from '@/lib/i18n/messages'
import type { Person, Relationship } from '@/types'

type Translate = (key: TranslationKey, values?: TranslationValues) => string

/**
 * Computes enriched relationships and descendant stats directly from snapshot data.
 */
export function buildRelationshipData(
  persons: Person[],
  relationships: Relationship[],
  personId: string,
  t: Translate
): {
  relationships: EnrichedRelationship[]
  stats: RelationshipStats
} {
  const byId = new Map<string, Person>()
  for (const p of persons) byId.set(p.id, p)

  const formattedRels: EnrichedRelationship[] = []

  for (const r of relationships) {
    if (r.person_a === personId) {
      const target = byId.get(r.person_b)
      if (!target) continue
      const direction =
        r.type === 'marriage'
          ? 'spouse'
          : r.type === 'biological_child' || r.type === 'adopted_child'
          ? 'child'
          : 'spouse'
      formattedRels.push({
        id: r.id,
        type: r.type,
        direction,
        targetPerson: target,
        note: r.note ?? null,
        status: r.status ?? null,
        endedYear: r.ended_year ?? null,
        createdAt: r.created_at
      })
    } else if (r.person_b === personId) {
      const target = byId.get(r.person_a)
      if (!target) continue
      const direction =
        r.type === 'marriage'
          ? 'spouse'
          : r.type === 'biological_child' || r.type === 'adopted_child'
          ? 'parent'
          : 'spouse'
      formattedRels.push({
        id: r.id,
        type: r.type,
        direction,
        targetPerson: target,
        note: r.note ?? null,
        status: r.status ?? null,
        endedYear: r.ended_year ?? null,
        createdAt: r.created_at
      })
    }
  }

  const children = formattedRels.filter((r) => r.direction === 'child')
  const childIdSet = new Set(children.map((r) => r.targetPerson.id))
  const maleChildIds = new Set(
    children
      .filter((r) => r.targetPerson.gender === 'male')
      .map((r) => r.targetPerson.id)
  )
  const femaleChildIds = new Set(
    children
      .filter((r) => r.targetPerson.gender === 'female')
      .map((r) => r.targetPerson.id)
  )

  let paternalGrandchildren = 0
  let maternalGrandchildren = 0
  const seenMarriageIds = new Set<string>()

  for (const r of relationships) {
    if (r.type === 'biological_child' || r.type === 'adopted_child') {
      if (maleChildIds.has(r.person_a)) paternalGrandchildren++
      if (femaleChildIds.has(r.person_a)) maternalGrandchildren++
      continue
    }

    if (r.type !== 'marriage') continue
    if (seenMarriageIds.has(r.id)) continue
    const aIsChild = childIdSet.has(r.person_a)
    const bIsChild = childIdSet.has(r.person_b)
    if (!aIsChild && !bIsChild) continue
    seenMarriageIds.add(r.id)

    const childPerson = byId.get(aIsChild ? r.person_a : r.person_b)
    const spousePerson = byId.get(aIsChild ? r.person_b : r.person_a)
    if (!childPerson || !spousePerson) continue

    let noteLabel = t('spouseOf', { name: childPerson.full_name })
    if (spousePerson.gender === 'female') {
      noteLabel = t('daughterInLawOf', { name: childPerson.full_name })
    } else if (spousePerson.gender === 'male') {
      noteLabel = t('sonInLawOf', { name: childPerson.full_name })
    }
    if (r.note) noteLabel += ` - ${r.note}`

    formattedRels.push({
      id: `${r.id}_inlaw`,
      type: 'marriage',
      direction: 'child_in_law',
      targetPerson: spousePerson,
      note: noteLabel
    })
  }

  const biologicalChildrenList = formattedRels.filter(
    (r) => r.direction === 'child' && r.type === 'biological_child'
  )

  const stats: RelationshipStats = {
    biologicalChildren: biologicalChildrenList.length,
    maleBiologicalChildren: biologicalChildrenList.filter(
      (c) => c.targetPerson.gender === 'male'
    ).length,
    femaleBiologicalChildren: biologicalChildrenList.filter(
      (c) => c.targetPerson.gender === 'female'
    ).length,
    paternalGrandchildren,
    maternalGrandchildren,
    sonInLaw: formattedRels.filter(
      (r) => r.direction === 'child_in_law' && r.targetPerson.gender === 'male'
    ).length,
    daughterInLaw: formattedRels.filter(
      (r) =>
        r.direction === 'child_in_law' && r.targetPerson.gender === 'female'
    ).length
  }

  return { relationships: formattedRels, stats }
}
