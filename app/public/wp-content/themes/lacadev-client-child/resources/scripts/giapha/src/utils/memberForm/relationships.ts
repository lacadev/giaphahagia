import {
  type ChildKind,
  type Gender,
  type MarriageStatus,
  OUT_OF_WEDLOCK_NOTE,
  type Person,
  type Relationship,
  type RelationshipType
} from '@/types'
import {
  buildCoParentSpouseInputs,
  CO_PARENT_UNKNOWN,
  resolveCoParentRule
} from '@/utils/relationships/coParent'
import type { RelationshipDirection } from '@/utils/relationships/shared'
import {
  type DatedPerson,
  type RelationshipValidationCode,
  type RelationshipWarningCode,
  relationshipWarning,
  validateRelationship
} from '@/utils/relationshipValidation'

export type DraftRelationshipRole = 'parent_of' | 'child_of' | 'spouse_of'

export interface DraftRelationshipRow {
  rowId: string
  role: DraftRelationshipRole
  childKind: 'biological_child' | 'adopted_child'
  /** Phân loại H1 chi tiết hơn cho role === 'child_of' ('ruot' | 'nuoi' | 'roi'). */
  childKindH1?: ChildKind
  targetId: string | null
  /** Vợ/chồng của targetId được tích thêm ở gợi ý "Cũng là con của". */
  coParentIds: string[]
  /** Lựa chọn H1: '', CO_PARENT_UNKNOWN, hoặc UUID của cha/mẹ còn lại. */
  coParentSelection?: string
  /** Thứ bậc / ghi chú hôn nhân (tuỳ chọn, mặc định rỗng cho vợ/chồng đầu tiên). */
  note?: string
  /** Tình trạng hôn nhân khi role === 'spouse_of'. */
  marriageStatus?: MarriageStatus
  /** Năm kết thúc hôn nhân (chuỗi số tuỳ chọn). */
  marriageEndedYear?: string
}

export interface ResolvedDraftRelationship {
  direction: RelationshipDirection
  relType: RelationshipType
  targetId: string
  note?: string
  status?: MarriageStatus
  endedYear?: number | null
  childKind?: ChildKind
  otherParentId?: string | null
  otherParentUnknown?: boolean
}

export function getRowChildKind(row: DraftRelationshipRow): ChildKind {
  if (row.childKindH1) return row.childKindH1
  return row.childKind === 'adopted_child' ? 'nuoi' : 'ruot'
}

export function createEmptyDraftRow(rowId: string): DraftRelationshipRow {
  return {
    rowId,
    role: 'child_of',
    childKind: 'biological_child',
    childKindH1: 'ruot',
    targetId: null,
    coParentIds: [],
    coParentSelection: '',
    note: '',
    marriageStatus: 'active',
    marriageEndedYear: ''
  }
}

/**
 * Kiểm tra các dòng `child_of` theo luật chung H1 trước khi lưu thành viên mới.
 * Trả về lỗi đầu tiên kèm `rowId` để focus đúng ô chọn.
 */
export function findDraftCoParentError(
  rows: DraftRelationshipRow[],
  persons: Person[],
  relationships: Relationship[]
): { rowId: string; message: string } | null {
  const personsMap = new Map(persons.map((p) => [p.id, p]))
  for (const row of rows) {
    if (row.role !== 'child_of' || !row.targetId) continue
    const anchor = personsMap.get(row.targetId)
    if (!anchor) continue
    const spouses = buildCoParentSpouseInputs(
      anchor.id,
      relationships,
      personsMap
    )
    const kind = getRowChildKind(row)
    const selected =
      row.coParentSelection !== undefined
        ? row.coParentSelection
        : row.coParentIds[0] ?? ''
    const rule = resolveCoParentRule({
      anchor,
      spouses,
      childKind: kind,
      selectedValue: selected,
      allPersons: persons
    })
    if (rule.mode === 'required' && rule.error) {
      return { rowId: row.rowId, message: rule.error }
    }
  }
  return null
}

/**
 * Chuyển các dòng quan hệ trên form thêm mới (kèm gợi ý đồng cha/mẹ đã tích)
 * sang định dạng chuẩn để validate, tính đời dự kiến và lưu lên API.
 *
 * Lưu ý ánh xạ chiều với `addRelationshipWithTargetSync`:
 *  - `parent_of` ("Người này là Cha/Mẹ của X") → direction = 'child' (personA = người mới, personB = X)
 *  - `child_of`  ("Người này là Con của X")    → direction = 'parent' (personA = X, personB = người mới)
 *  - `spouse_of` ("Người này là Vợ/Chồng của X") → direction = 'spouse'
 */
export function expandDraftRelationships(
  rows: DraftRelationshipRow[]
): ResolvedDraftRelationship[] {
  const result: ResolvedDraftRelationship[] = []

  for (const row of rows) {
    if (!row.targetId) continue
    if (row.role === 'parent_of') {
      result.push({
        direction: 'child',
        relType: 'biological_child',
        targetId: row.targetId
      })
    } else if (row.role === 'child_of') {
      const ck = getRowChildKind(row)
      const relType: RelationshipType =
        ck === 'nuoi' ? 'adopted_child' : 'biological_child'
      const relNote = ck === 'roi' ? OUT_OF_WEDLOCK_NOTE : undefined
      const sel = (row.coParentSelection ?? '').trim()
      const otherUnknown = sel === CO_PARENT_UNKNOWN
      const extraIds =
        sel && sel !== CO_PARENT_UNKNOWN
          ? [sel]
          : row.coParentSelection === undefined
          ? row.coParentIds
          : []

      result.push({
        direction: 'parent',
        relType,
        targetId: row.targetId,
        note: relNote,
        childKind: ck,
        otherParentUnknown: otherUnknown
      })
      for (const coId of extraIds) {
        if (coId && coId !== row.targetId) {
          result.push({
            direction: 'parent',
            relType,
            targetId: coId,
            note: relNote,
            childKind: ck
          })
        }
      }
    } else {
      const status: MarriageStatus = row.marriageStatus ?? 'active'
      const parsedEnded =
        status !== 'active' && row.marriageEndedYear?.trim()
          ? Number(row.marriageEndedYear.trim())
          : null
      result.push({
        direction: 'spouse',
        relType: 'marriage',
        targetId: row.targetId,
        note: row.note?.trim() || '',
        status,
        endedYear:
          parsedEnded && Number.isInteger(parsedEnded) ? parsedEnded : null
      })
    }
  }

  return result
}

/** Trả về các targetId bị chọn trùng hơn 1 lần trên toàn bộ dòng quan hệ. */
export function findDuplicateTargetIds(
  resolved: ResolvedDraftRelationship[]
): string[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const item of resolved) {
    if (seen.has(item.targetId)) {
      duplicates.add(item.targetId)
    } else {
      seen.add(item.targetId)
    }
  }
  return Array.from(duplicates)
}

export function toRelationshipCandidate(
  personId: string,
  item: ResolvedDraftRelationship
): Pick<Relationship, 'person_a' | 'person_b' | 'type'> {
  if (item.direction === 'parent') {
    return {
      person_a: item.targetId,
      person_b: personId,
      type:
        item.relType === 'adopted_child' ? 'adopted_child' : 'biological_child'
    }
  }
  if (item.direction === 'child') {
    return {
      person_a: personId,
      person_b: item.targetId,
      type:
        item.relType === 'adopted_child' ? 'adopted_child' : 'biological_child'
    }
  }
  return {
    person_a: personId,
    person_b: item.targetId,
    type: 'marriage'
  }
}

export interface DraftRelationshipCheckResult {
  error: { targetId: string; code: RelationshipValidationCode } | null
  warnings: Array<{ targetId: string; issue: RelationshipWarningCode }>
}

/**
 * Kiểm tra toàn bộ danh sách quan hệ dự kiến trước khi gọi POST /persons
 * để tránh tạo thành viên mồ côi khi có quan hệ chắc chắn sai.
 */
export function validateDraftRelationships(
  draftPerson: DatedPerson & { gender: Gender },
  resolved: ResolvedDraftRelationship[],
  persons: Person[],
  relationships: Relationship[]
): DraftRelationshipCheckResult {
  const allPersons: DatedPerson[] = [...persons, draftPerson]
  const accumulated = [...relationships]
  const warnings: Array<{ targetId: string; issue: RelationshipWarningCode }> =
    []

  for (const item of resolved) {
    const candidate = toRelationshipCandidate(draftPerson.id, item)
    const invalid = validateRelationship(allPersons, accumulated, candidate)
    if (invalid) {
      return { error: { targetId: item.targetId, code: invalid }, warnings }
    }
    const warn = relationshipWarning(allPersons, candidate, accumulated)
    if (warn) {
      warnings.push({ targetId: item.targetId, issue: warn })
    }
    accumulated.push({
      id: `draft-${accumulated.length}`,
      ...candidate,
      created_at: '',
      updated_at: ''
    })
  }

  return { error: null, warnings }
}
