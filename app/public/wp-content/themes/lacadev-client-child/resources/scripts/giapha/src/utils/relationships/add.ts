import { ApiError } from '@/lib/api/client'
import {
  createRelationship,
  deleteRelationship as apiDeleteRelationship,
  updatePerson
} from '@/lib/api/endpoints'
import type { Person, Relationship, RelationshipType } from '@/types'
import {
  relationshipWarning,
  RelationshipValidationError,
  RelationshipWarningError,
  validateRelationship
} from '@/utils/relationshipValidation'
import {
  PersonNotUpdatedError,
  RelationshipNotDeletedError
} from '@/utils/writeErrors'

import {
  errorMessage,
  type AddRelationshipResult,
  type NewRelationshipInput,
  type RelationshipDirection
} from './shared'

export async function deleteRelationship(
  relationshipId: string
): Promise<void> {
  try {
    await apiDeleteRelationship(relationshipId)
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      throw new RelationshipNotDeletedError()
    }
    throw err
  }
}

export async function addRelationshipWithTargetSync(
  persons: Person[],
  relationships: Relationship[],
  input: NewRelationshipInput
): Promise<AddRelationshipResult> {
  const {
    personId,
    selectedTargetId,
    direction,
    relType,
    note,
    status,
    endedYear,
    childKind,
    otherParentId,
    otherParentUnknown
  } = input

  let personA = personId
  let personB = selectedTargetId

  if (direction === 'parent') {
    personA = selectedTargetId
    personB = personId
  } else if (direction === 'child') {
    personA = personId
    personB = selectedTargetId
  }

  let type: RelationshipType = 'biological_child'
  if (direction === 'spouse') type = 'marriage'
  else if (relType === 'adopted_child' || childKind === 'nuoi')
    type = 'adopted_child'

  const candidate = { person_a: personA, person_b: personB, type }
  const invalid = validateRelationship(persons, relationships, candidate)
  if (invalid) throw new RelationshipValidationError(invalid)
  const warning = relationshipWarning(persons, candidate, relationships)
  if (warning && !input.acceptWarnings)
    throw new RelationshipWarningError(warning)

  const apiPayload: Record<string, unknown> = {
    ...candidate,
    note: note ? note : null
  }
  if (direction === 'spouse') {
    if (status) apiPayload.status = status
    if (endedYear != null) apiPayload.ended_year = endedYear
  } else {
    if (childKind) apiPayload.child_kind = childKind
    if (otherParentId) apiPayload.other_parent_id = otherParentId
    if (otherParentUnknown) apiPayload.other_parent_unknown = true
  }

  const createdRaw = (await createRelationship(apiPayload)) as Relationship & {
    created_relationships?: Relationship[]
  }
  const createdRelationships = Array.isArray(createdRaw.created_relationships)
    ? createdRaw.created_relationships
    : [createdRaw]

  const targetPerson = persons.find((p) => p.id === selectedTargetId)
  const targetUpdateError = await autoUpdateTargetProperties(
    targetPerson,
    selectedTargetId,
    direction,
    input.person
  )

  return {
    createdRelationship: createdRaw,
    createdRelationships,
    targetUpdateError
  }
}

async function autoUpdateTargetProperties(
  targetPerson: Person | undefined,
  selectedTargetId: string,
  direction: RelationshipDirection,
  person: Person
): Promise<string | PersonNotUpdatedError | null> {
  if (!targetPerson) return null
  try {
    // Chỉ đồng bộ is_in_law; "Đời thứ" (generation) được tính tập trung qua syncGenerations().
    const updates: { is_in_law?: boolean } = {}

    if (targetPerson.is_in_law == null) {
      if (direction === 'child' || direction === 'parent')
        updates.is_in_law = false
      else if (direction === 'spouse')
        updates.is_in_law = person.is_in_law !== true
    }

    if (Object.keys(updates).length > 0) {
      try {
        await updatePerson(selectedTargetId, updates)
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          return new PersonNotUpdatedError()
        }
        return errorMessage(err)
      }
    }
    return null
  } catch (err) {
    return errorMessage(err)
  }
}
