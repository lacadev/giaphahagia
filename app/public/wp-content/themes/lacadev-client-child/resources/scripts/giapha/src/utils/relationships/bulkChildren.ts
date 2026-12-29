import type { BulkChildRow } from '@/components/relationship/relationshipTypes'
import { createBatch } from '@/lib/api/endpoints'
import {
  type ChildKind,
  OUT_OF_WEDLOCK_NOTE,
  type Person,
  type Relationship
} from '@/types'
import { vnToday } from '@/utils/dateHelpers'
import { checkTextLength, MAX_NAME } from '@/utils/limits'
import { memberSearchCache } from '@/utils/memberSearchCache'
import {
  type DatedPerson,
  type RelationshipValidationCode,
  RelationshipValidationError,
  validateNewChildren
} from '@/utils/relationshipValidation'

import { errorMessage } from './shared'

export interface BulkChildInput {
  child: BulkChildRow
  parentId: string
  otherParentId: string
  parentGeneration: number | null
}

const MAX_INT = 2147483647

function parseWholeNumber(value: string): number | null {
  const text = value.trim()
  if (!/^\d+$/.test(text)) return null
  const number = Number(text)
  return number <= MAX_INT ? number : null
}

export function parseBirthYear(value: string): number | null {
  if (value.trim() === '') return null
  return parseWholeNumber(value) ?? NaN
}

function parseBirthOrder(value: string): number | null {
  if (value.trim() === '') return null
  return parseWholeNumber(value) ?? NaN
}

export function validateChildRow(
  row: Pick<BulkChildRow, 'birthYear' | 'birthOrder'>,
  today: Date = vnToday()
): RelationshipValidationCode | null {
  const year = parseBirthYear(row.birthYear)
  if (year != null) {
    if (Number.isNaN(year) || year < 1) return 'invalidBirthYear'
    if (year > today.getFullYear()) return 'birthYearInFuture'
  }
  const order = parseBirthOrder(row.birthOrder)
  if (order != null && (Number.isNaN(order) || order < 1))
    return 'invalidBirthOrder'
  return null
}

export interface BulkChildFailure {
  child: BulkChildRow
  error: string
  orphaned: boolean
}

export interface BulkCreateResult {
  created: number
  failures: BulkChildFailure[]
  createdPersons?: Person[]
  createdRelationships?: Relationship[]
  coParentSkipped?: boolean
}

export async function bulkCreateChildren(input: {
  children: BulkChildRow[]
  parentId: string
  otherParentId: string
  otherParentUnknown?: boolean
  childKind?: ChildKind
  parentGeneration: number | null
  parents: DatedPerson[]
}): Promise<BulkCreateResult> {
  const {
    children,
    parentId,
    otherParentId,
    otherParentUnknown = false,
    childKind = 'ruot',
    parentGeneration
  } = input

  for (const child of children) {
    checkTextLength('fullName', child.name.trim(), MAX_NAME)
    const code = validateChildRow(child)
    if (code) throw new RelationshipValidationError(code, child.name.trim())
  }

  const invalid = validateNewChildren(
    input.parents,
    children.map((child) => ({ birthYear: parseBirthYear(child.birthYear) }))
  )
  if (invalid) {
    throw new RelationshipValidationError(
      invalid.code,
      children[invalid.index].name.trim()
    )
  }

  const parentIds = [parentId]
  if (
    otherParentId &&
    otherParentId !== 'unknown' &&
    otherParentId !== '__unknown__'
  ) {
    parentIds.push(otherParentId)
  }

  const relType = childKind === 'nuoi' ? 'adopted_child' : 'biological_child'
  const relNote = childKind === 'roi' ? OUT_OF_WEDLOCK_NOTE : null

  const personsPayload: Array<Record<string, unknown>> = []
  const relsPayload: Array<Record<string, unknown>> = []

  children.forEach((child, idx) => {
    const tempId = `child_${idx}`
    const birthYear = parseBirthYear(child.birthYear)
    const birthOrder = parseBirthOrder(child.birthOrder)
    const p: Record<string, unknown> = {
      temp_id: tempId,
      full_name: child.name.trim(),
      gender: child.gender,
      is_in_law: false
    }
    if (parentGeneration != null) p.generation = parentGeneration + 1
    if (birthYear != null) p.birth_year = birthYear
    if (birthOrder != null) p.birth_order = birthOrder
    personsPayload.push(p)

    for (const pid of parentIds) {
      const relItem: Record<string, unknown> = {
        type: relType,
        person_a: pid,
        person_b: tempId,
        child_kind: childKind
      }
      if (relNote) relItem.note = relNote
      if (otherParentUnknown && parentIds.length === 1) {
        relItem.other_parent_unknown = true
      }
      relsPayload.push(relItem)
    }
  })

  try {
    const res = await createBatch({
      persons: personsPayload,
      relationships: relsPayload
    })
    memberSearchCache.clear()
    return {
      created: res.persons.length,
      failures: [],
      createdPersons: res.persons,
      createdRelationships: res.relationships,
      coParentSkipped: Boolean(res.co_parent_skipped)
    }
  } catch (err) {
    return {
      created: 0,
      failures: children.map((child) => ({
        child,
        error: errorMessage(err),
        orphaned: false
      }))
    }
  }
}
