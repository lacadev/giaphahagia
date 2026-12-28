import { ApiError } from '@/lib/api/client'
import { createBatch } from '@/lib/api/endpoints'
import type { MarriageStatus, Person, Relationship } from '@/types'
import { checkTextLength, MAX_NAME, MAX_NOTE } from '@/utils/limits'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { RelationshipValidationError } from '@/utils/relationshipValidation'
import { PersonNotCreatedError } from '@/utils/writeErrors'

import { parseBirthYear, validateChildRow } from './bulkChildren'

export interface SpouseInput {
  person: Person
  name: string
  birthYear: string
  note: string
  status?: MarriageStatus
  endedYear?: number | null
}

export interface CreateSpouseResult {
  person: Person
  relationship?: Relationship
}

export async function createSpouseWithMarriage({
  person,
  name,
  birthYear,
  note,
  status = 'active',
  endedYear = null
}: SpouseInput): Promise<CreateSpouseResult> {
  const fullName = name.trim()
  const relationshipNote = note.trim()
  checkTextLength('fullName', fullName, MAX_NAME)
  checkTextLength('note', relationshipNote, MAX_NOTE)
  const yearError = validateChildRow({ birthYear, birthOrder: '' })
  if (yearError) throw new RelationshipValidationError(yearError)
  const year = parseBirthYear(birthYear)

  const newSpouseGender =
    person.gender === 'male'
      ? 'female'
      : person.gender === 'female'
      ? 'male'
      : 'female'

  const personPayload: Record<string, unknown> = {
    temp_id: 'spouse_0',
    full_name: fullName,
    gender: newSpouseGender,
    is_in_law: person.is_in_law === true ? false : true
  }

  if (person.generation != null) {
    personPayload.generation = person.generation
  }
  if (year != null) personPayload.birth_year = year

  try {
    const res = await createBatch({
      persons: [personPayload],
      relationships: [
        {
          type: 'marriage',
          person_a: person.id,
          person_b: 'spouse_0',
          note: relationshipNote || null,
          status,
          ended_year: status !== 'active' ? endedYear : null
        }
      ]
    })
    memberSearchCache.clear()
    const created = res.persons[0]
    if (!created) throw new PersonNotCreatedError()
    return { person: created, relationship: res.relationships[0] }
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      throw new PersonNotCreatedError()
    }
    throw err
  }
}
