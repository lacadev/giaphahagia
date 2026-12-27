import { getGenerationStart } from '@/lib/session/UserProvider'
import type { Person, Relationship } from '@/types'
import {
  applyGenerationUpdates,
  type ApplyGenerationUpdatesResult
} from '@/utils/generationUpdates'
import { computeGenerations } from '@/utils/lineageCompute'

export interface PersonGenerationDiff {
  id: string
  generation: number | null
}

/**
 * Dùng `computeGenerations()` để tính lại "Đời thứ" cho toàn bộ thành viên và
 * chỉ trả về danh sách `{ id, generation }` của những người có giá trị thay đổi.
 * Không đụng `birth_order` và `is_in_law`.
 */
export function computeGenerationUpdates(
  persons: Person[],
  relationships: Relationship[],
  generationStart = getGenerationStart()
): PersonGenerationDiff[] {
  const genMap = computeGenerations(persons, relationships, generationStart)
  const updates: PersonGenerationDiff[] = []

  for (const person of persons) {
    const nextGen = genMap.get(person.id) ?? null
    const currentGen = person.generation ?? null
    if (currentGen !== nextGen) {
      updates.push({ id: person.id, generation: nextGen })
    }
  }

  return updates
}

/**
 * Đồng bộ chỉ cột `generation` lên server khi có ít nhất 1 thành viên đổi đời.
 */
export async function syncGenerations(
  persons: Person[],
  relationships: Relationship[],
  generationStart = getGenerationStart()
): Promise<ApplyGenerationUpdatesResult> {
  const updates = computeGenerationUpdates(
    persons,
    relationships,
    generationStart
  )
  if (updates.length === 0) {
    return { ok: true, count: 0, legacy: false }
  }
  return applyGenerationUpdates(updates)
}

/**
 * Dự đoán "Đời thứ" của một thành viên đang nhập trên form thêm mới từ danh sách
 * quan hệ dự kiến (trả về `generationStart` khi chưa nối quan hệ nào).
 */
export function predictNewMemberGeneration(
  draftPerson: Pick<Person, 'id' | 'gender' | 'is_in_law'>,
  draftRelationships: Pick<Relationship, 'person_a' | 'person_b' | 'type'>[],
  persons: Person[],
  relationships: Relationship[],
  generationStart = getGenerationStart()
): number {
  const tempPerson = {
    id: draftPerson.id,
    full_name: '',
    gender: draftPerson.gender,
    birth_year: null,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    avatar_url: null,
    note: null,
    created_at: '',
    updated_at: '',
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    is_deceased: false,
    is_in_law: draftPerson.is_in_law,
    birth_order: null,
    generation: null,
    other_names: null
  } as Person

  const tempRels: Relationship[] = draftRelationships.map((r, i) => ({
    id: `draft-rel-${i}`,
    type: r.type,
    person_a: r.person_a,
    person_b: r.person_b,
    created_at: '',
    updated_at: ''
  }))

  const genMap = computeGenerations(
    [...persons, tempPerson],
    [...relationships, ...tempRels],
    generationStart
  )
  return genMap.get(draftPerson.id) ?? generationStart
}
