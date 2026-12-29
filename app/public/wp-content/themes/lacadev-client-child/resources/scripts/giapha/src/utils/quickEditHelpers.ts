import { __ } from '@wordpress/i18n'

import type {
  PersonRestoreBundle,
  QuickAddPayload,
  QuickAddRelationKind,
  ReorderChildrenItem,
  ReplaceRelationshipPayload
} from '@/lib/api/endpoints'
import type {
  ChildKind,
  Gender,
  MarriageStatus,
  Person,
  Relationship
} from '@/types'
import { solarToLunar } from '@/utils/lunarCalendar'

export const QUICK_EDIT_STORAGE_KEY = 'gp_quick_edit_mode'

export function readQuickEditMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(QUICK_EDIT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeQuickEditMode(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(QUICK_EDIT_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage errors in private mode
  }
}

/**
 * Gợi ý họ cho con khi thêm nhanh: nếu cha/mẹ mang họ Hà thì điền sẵn "Hà ".
 */
export function suggestChildNamePrefix(
  parent: Pick<Person, 'full_name'>
): string {
  const trimmed = parent.full_name.trim()
  if (/^Hà\s+/i.test(trimmed)) {
    return 'Hà '
  }
  return ''
}

/**
 * Gợi ý thứ tự sinh kế tiếp dựa trên các con hiện có (mặc định 1).
 */
export function suggestNextBirthOrder(
  siblings: Pick<Person, 'birth_order'>[]
): number {
  let maxOrder = 0
  for (const s of siblings) {
    if (typeof s.birth_order === 'number' && s.birth_order > maxOrder) {
      maxOrder = s.birth_order
    }
  }
  return maxOrder + 1
}

/**
 * Gợi ý nhãn thứ bậc hôn nhân mặc định khi thêm vợ/chồng mới:
 * - Vợ/chồng đầu tiên (`existingSpousesCount === 0`) → để trống (không ghi "Vợ cả").
 * - Từ vợ thứ hai trở đi → gợi ý "Vợ kế".
 */
export function suggestNextSpouseOrder(
  existingSpousesCount: number,
  newSpouseGender: Gender
): string {
  if (existingSpousesCount === 0) {
    return ''
  }
  if (newSpouseGender === 'female') {
    return 'Vợ kế'
  }
  return ''
}

export interface QuickAddFormValues {
  fullName: string
  gender: Gender
  birthOrder: number | ''
  birthYear: number | ''
  isDeceased: boolean
  isInLaw: boolean
  otherParentId: string
  otherParentUnknown?: boolean
  marryExistingParentId?: string | null
  childKind?: ChildKind
  spouseOrder: string
  marriageStatus?: MarriageStatus
  marriageEndedYear?: number | '' | null
}

/**
 * Dựng payload gửi lên `POST giapha/v1/persons/quick-add`.
 */
export function buildQuickAddPayload(
  kind: QuickAddRelationKind,
  anchorId: string,
  values: QuickAddFormValues
): QuickAddPayload {
  const person: Record<string, unknown> = {
    full_name: values.fullName.trim(),
    gender: values.gender,
    is_deceased: Boolean(values.isDeceased),
    is_in_law: kind === 'spouse' ? Boolean(values.isInLaw) : false
  }
  if (
    values.birthOrder !== '' &&
    Number.isInteger(Number(values.birthOrder)) &&
    Number(values.birthOrder) >= 1
  ) {
    person.birth_order = Number(values.birthOrder)
  }
  if (values.birthYear !== '' && Number.isInteger(Number(values.birthYear))) {
    person.birth_year = Number(values.birthYear)
  }

  const relation: QuickAddPayload['relation'] = {
    kind,
    anchor_id: anchorId
  }
  if (kind === 'child') {
    if (values.childKind) {
      relation.child_kind = values.childKind
    }
    if (values.otherParentId.trim() !== '') {
      relation.other_parent_id = values.otherParentId.trim()
    }
    if (values.otherParentUnknown) {
      relation.other_parent_unknown = true
    }
  }
  if (kind === 'parent' && values.marryExistingParentId?.trim()) {
    relation.marry_existing_parent_id = values.marryExistingParentId.trim()
  }
  if (kind === 'sibling' && values.otherParentUnknown) {
    relation.other_parent_unknown = true
  }
  if (kind === 'spouse') {
    if (values.spouseOrder.trim() !== '') {
      relation.spouse_order = values.spouseOrder.trim()
    }
    if (values.marriageStatus && values.marriageStatus !== 'active') {
      relation.status = values.marriageStatus
      if (
        values.marriageEndedYear !== '' &&
        values.marriageEndedYear != null &&
        Number.isInteger(Number(values.marriageEndedYear))
      ) {
        relation.ended_year = Number(values.marriageEndedYear)
      }
    }
  }

  return { person, relation }
}

/**
 * Chọn mẹ/cha còn lại mặc định khi mở hộp "Thêm con":
 * - Nếu có `preferredSpouseId` (bấm từ nhánh vợ cụ thể) và hợp lệ → chọn người đó.
 * - Nếu người này chỉ có đúng 1 vợ/chồng → chọn sẵn người đó.
 * - Nếu người này có >= 2 vợ/chồng mà không truyền `preferredSpouseId` → trả '' để người dùng chủ động chọn!
 */
export function pickDefaultOtherParentId(
  spouses: Array<{ person: Pick<Person, 'id'> }>,
  preferredSpouseId?: string | null
): string {
  if (
    preferredSpouseId &&
    spouses.some((s) => s.person.id === preferredSpouseId)
  ) {
    return preferredSpouseId
  }
  if (spouses.length === 1) {
    return spouses[0].person.id
  }
  return ''
}

export interface DeceasedSnapshot {
  is_deceased: boolean
  death_year: number | null
  death_month: number | null
  death_day: number | null
  death_lunar_year: number | null
  death_lunar_month: number | null
  death_lunar_day: number | null
  death_time: string | null
}

/**
 * Lưu bản chụp trạng thái đã mất hiện tại để dùng cho "Hoàn tác" (GP-10 R2).
 */
export function captureDeceasedSnapshot(
  person: Pick<
    Person,
    | 'is_deceased'
    | 'death_year'
    | 'death_month'
    | 'death_day'
    | 'death_lunar_year'
    | 'death_lunar_month'
    | 'death_lunar_day'
    | 'death_time'
  >
): DeceasedSnapshot {
  return {
    is_deceased: Boolean(person.is_deceased),
    death_year: person.death_year ?? null,
    death_month: person.death_month ?? null,
    death_day: person.death_day ?? null,
    death_lunar_year: person.death_lunar_year ?? null,
    death_lunar_month: person.death_lunar_month ?? null,
    death_lunar_day: person.death_lunar_day ?? null,
    death_time: person.death_time ?? null
  }
}

/**
 * Payload bật/tắt nhanh "Đã mất" trong popup xem nhanh (GP-10 R2).
 */
export function buildDeceasedTogglePayload(
  nextDeceased: boolean
): Record<string, unknown> {
  return { is_deceased: Boolean(nextDeceased) }
}

/**
 * Dựng payload cập nhật ngày mất dương lịch (YYYY-MM-DD) + giờ mất (HH:mm) tuỳ chọn
 * ngay trong popup xem nhanh; tự quy đổi sang ngày giỗ âm lịch nếu đủ ngày/tháng/năm.
 */
export function buildOptionalDeathDetailsPayload(
  solarDateStr: string,
  deathTimeStr: string
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    is_deceased: true
  }
  const cleanDate = solarDateStr.trim()
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDate)
  if (dateMatch) {
    const year = Number(dateMatch[1])
    const month = Number(dateMatch[2])
    const day = Number(dateMatch[3])
    if (
      year >= 1000 &&
      year <= 2100 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      payload.death_year = year
      payload.death_month = month
      payload.death_day = day
      const lunar = solarToLunar(year, month, day)
      if (lunar) {
        payload.death_lunar_year = lunar.year
        payload.death_lunar_month = lunar.month
        payload.death_lunar_day = lunar.day
      }
    }
  }
  const cleanTime = deathTimeStr.trim()
  if (cleanTime !== '') {
    payload.death_time = cleanTime
  }
  return payload
}

export interface QuickInfoFormValues {
  fullName: string
  otherNames: string
  gender: Gender
  birthOrder: string
  birthYear: string
  birthMonth: string
  birthDay: string
  isDeceased: boolean
  deathYear: string
  deathMonth: string
  deathDay: string
  isInLaw: boolean
  note: string
}

export function personToQuickInfoFormValues(
  person: Person
): QuickInfoFormValues {
  return {
    fullName: person.full_name ?? '',
    otherNames: person.other_names ?? '',
    gender: person.gender ?? 'male',
    birthOrder: person.birth_order != null ? String(person.birth_order) : '',
    birthYear: person.birth_year != null ? String(person.birth_year) : '',
    birthMonth: person.birth_month != null ? String(person.birth_month) : '',
    birthDay: person.birth_day != null ? String(person.birth_day) : '',
    isDeceased: Boolean(person.is_deceased),
    deathYear: person.death_year != null ? String(person.death_year) : '',
    deathMonth: person.death_month != null ? String(person.death_month) : '',
    deathDay: person.death_day != null ? String(person.death_day) : '',
    isInLaw: Boolean(person.is_in_law),
    note: person.note ?? ''
  }
}

function parseOptionalInt(
  raw: string,
  min: number,
  max: number
): { ok: true; value: number | null } | { ok: false } {
  const t = raw.trim()
  if (t === '') return { ok: true, value: null }
  if (!/^\d+$/.test(t)) return { ok: false }
  const n = Number(t)
  if (!Number.isInteger(n) || n < min || n > max) return { ok: false }
  return { ok: true, value: n }
}

/**
 * Tạo payload PATCH chỉ chứa các trường thực sự thay đổi cho hộp "Sửa thông tin nhanh" (GP-12 E.1),
 * kèm `previous` để Hoàn tác và `errors` theo từng ô.
 */
export function buildQuickInfoPatch(
  original: Person,
  draft: QuickInfoFormValues
): {
  patch: Record<string, unknown>
  previous: Record<string, unknown>
  errors: Record<string, string>
} {
  const errors: Record<string, string> = {}
  const fullName = draft.fullName.trim()
  if (!fullName) {
    errors.fullName = __('Vui lòng nhập họ và tên.', 'laca')
  }

  const birthOrderRes = parseOptionalInt(draft.birthOrder, 1, 100)
  if (!birthOrderRes.ok) {
    errors.birthOrder = __('Thứ tự phải là số nguyên từ 1 đến 100.', 'laca')
  }
  const birthYearRes = parseOptionalInt(draft.birthYear, 1000, 2100)
  if (!birthYearRes.ok) {
    errors.birthYear = __('Năm sinh không hợp lệ (1000–2100).', 'laca')
  }
  const birthMonthRes = parseOptionalInt(draft.birthMonth, 1, 12)
  if (!birthMonthRes.ok) {
    errors.birthMonth = __('Tháng sinh phải từ 1 đến 12.', 'laca')
  }
  const birthDayRes = parseOptionalInt(draft.birthDay, 1, 31)
  if (!birthDayRes.ok) {
    errors.birthDay = __('Ngày sinh phải từ 1 đến 31.', 'laca')
  }

  const deathYearRes = parseOptionalInt(draft.deathYear, 1000, 2100)
  if (draft.isDeceased && !deathYearRes.ok) {
    errors.deathYear = __('Năm mất không hợp lệ (1000–2100).', 'laca')
  }
  const deathMonthRes = parseOptionalInt(draft.deathMonth, 1, 12)
  if (draft.isDeceased && !deathMonthRes.ok) {
    errors.deathMonth = __('Tháng mất phải từ 1 đến 12.', 'laca')
  }
  const deathDayRes = parseOptionalInt(draft.deathDay, 1, 31)
  if (draft.isDeceased && !deathDayRes.ok) {
    errors.deathDay = __('Ngày mất phải từ 1 đến 31.', 'laca')
  }

  if (Object.keys(errors).length > 0) {
    return { patch: {}, previous: {}, errors }
  }

  const nextValues: Record<string, unknown> = {
    full_name: fullName,
    other_names: draft.otherNames.trim() || null,
    gender: draft.gender,
    birth_order: birthOrderRes.ok ? birthOrderRes.value : null,
    birth_year: birthYearRes.ok ? birthYearRes.value : null,
    birth_month: birthMonthRes.ok ? birthMonthRes.value : null,
    birth_day: birthDayRes.ok ? birthDayRes.value : null,
    is_deceased: Boolean(draft.isDeceased),
    is_in_law: Boolean(draft.isInLaw),
    note: draft.note.trim() || null
  }

  if (draft.isDeceased) {
    const dy = deathYearRes.ok ? deathYearRes.value : null
    const dm = deathMonthRes.ok ? deathMonthRes.value : null
    const dd = deathDayRes.ok ? deathDayRes.value : null
    nextValues.death_year = dy
    nextValues.death_month = dm
    nextValues.death_day = dd
    const solarChanged =
      dy !== (original.death_year ?? null) ||
      dm !== (original.death_month ?? null) ||
      dd !== (original.death_day ?? null)
    if (solarChanged && dy && dm && dd) {
      const lunar = solarToLunar(dy, dm, dd)
      if (lunar) {
        nextValues.death_lunar_year = lunar.year
        nextValues.death_lunar_month = lunar.month
        nextValues.death_lunar_day = lunar.day
      }
    }
  } else if (original.is_deceased) {
    nextValues.death_year = null
    nextValues.death_month = null
    nextValues.death_day = null
    nextValues.death_lunar_year = null
    nextValues.death_lunar_month = null
    nextValues.death_lunar_day = null
  }

  const origRecord = original as unknown as Record<string, unknown>
  const patch: Record<string, unknown> = {}
  const previous: Record<string, unknown> = {}

  for (const [key, val] of Object.entries(nextValues)) {
    const prevRaw = origRecord[key]
    const prevVal = prevRaw === undefined ? null : prevRaw
    if (val !== prevVal) {
      patch[key] = val
      previous[key] = prevVal
    }
  }

  return { patch, previous, errors: {} }
}

export type InlineListField =
  | 'full_name'
  | 'birth_order'
  | 'birth_year'
  | 'death_year'
  | 'is_deceased'

/**
 * Tạo payload PATCH cho 1 ô sửa tại chỗ trên bảng Danh sách (GP-12 E.4).
 */
export function buildInlineCellPatch(
  person: Person,
  field: InlineListField,
  rawValue: string | boolean
): {
  patch: Record<string, unknown>
  previous: Record<string, unknown>
  error?: string
} {
  if (field === 'full_name') {
    const next = String(rawValue).trim()
    if (!next) {
      return {
        patch: {},
        previous: {},
        error: __('Họ và tên không được để trống.', 'laca')
      }
    }
    if (next === person.full_name) return { patch: {}, previous: {} }
    return {
      patch: { full_name: next },
      previous: { full_name: person.full_name }
    }
  }

  if (field === 'birth_order') {
    const parsed = parseOptionalInt(String(rawValue), 1, 100)
    if (!parsed.ok) {
      return {
        patch: {},
        previous: {},
        error: __('Thứ tự phải từ 1 đến 100.', 'laca')
      }
    }
    const prev = person.birth_order ?? null
    if (parsed.value === prev) return { patch: {}, previous: {} }
    return {
      patch: { birth_order: parsed.value },
      previous: { birth_order: prev }
    }
  }

  if (field === 'birth_year') {
    const parsed = parseOptionalInt(String(rawValue), 1000, 2100)
    if (!parsed.ok) {
      return {
        patch: {},
        previous: {},
        error: __('Năm sinh phải từ 1000 đến 2100.', 'laca')
      }
    }
    const prev = person.birth_year ?? null
    if (parsed.value === prev) return { patch: {}, previous: {} }
    return {
      patch: { birth_year: parsed.value },
      previous: { birth_year: prev }
    }
  }

  if (field === 'death_year') {
    const parsed = parseOptionalInt(String(rawValue), 1000, 2100)
    if (!parsed.ok) {
      return {
        patch: {},
        previous: {},
        error: __('Năm mất phải từ 1000 đến 2100.', 'laca')
      }
    }
    const prevYear = person.death_year ?? null
    const prevDec = Boolean(person.is_deceased)
    if (parsed.value === prevYear) return { patch: {}, previous: {} }
    const patch: Record<string, unknown> = { death_year: parsed.value }
    const previous: Record<string, unknown> = { death_year: prevYear }
    if (parsed.value !== null && !prevDec) {
      patch.is_deceased = true
      previous.is_deceased = false
    }
    return { patch, previous }
  }

  // is_deceased
  const nextDec = Boolean(rawValue)
  const prevDec = Boolean(person.is_deceased)
  if (nextDec === prevDec) return { patch: {}, previous: {} }
  return {
    patch: { is_deceased: nextDec },
    previous: { is_deceased: prevDec }
  }
}

export type QuickUndoDescriptor =
  | {
      type: 'delete_created'
      personId: string
      fullName: string
    }
  | {
      type: 'restore_deceased'
      personId: string
      fullName: string
      previous: DeceasedSnapshot
    }
  | {
      type: 'restore_person_patch'
      personId: string
      fullName: string
      previous: Record<string, unknown>
    }
  | {
      type: 'restore_deleted_person'
      fullName: string
      bundle: PersonRestoreBundle
    }
  | {
      type: 'restore_deleted_relationship'
      relationship: {
        type: Relationship['type']
        person_a: string
        person_b: string
        note?: string | null
      }
    }
  | {
      type: 'restore_replaced_relationship'
      newId: string
      oldRelationship: {
        type: Relationship['type']
        person_a: string
        person_b: string
        note?: string | null
      }
    }
  | {
      type: 'restore_relationship_note'
      relId: string
      previousNote: string | null
    }
  | {
      type: 'restore_children_order'
      previous: ReorderChildrenItem[]
    }
  | {
      type: 'delete_created_relationship'
      relId: string
      extraRelIds?: string[]
    }

export interface QuickUndoApi {
  deletePerson: (id: string) => Promise<unknown>
  updatePerson: (
    id: string,
    payload: Record<string, unknown>
  ) => Promise<unknown>
  restorePerson?: (bundle: PersonRestoreBundle) => Promise<unknown>
  createRelationship?: (payload: Record<string, unknown>) => Promise<unknown>
  updateRelationship?: (
    id: string,
    payload: Record<string, unknown>
  ) => Promise<unknown>
  deleteRelationship?: (id: string) => Promise<unknown>
  replaceRelationship?: (
    payload: ReplaceRelationshipPayload
  ) => Promise<unknown>
  reorderChildren?: (payload: {
    items: ReorderChildrenItem[]
  }) => Promise<unknown>
}

export async function executeQuickUndo(
  descriptor: QuickUndoDescriptor,
  api: QuickUndoApi
): Promise<void> {
  switch (descriptor.type) {
    case 'delete_created':
      await api.deletePerson(descriptor.personId)
      return
    case 'restore_deceased':
      await api.updatePerson(descriptor.personId, { ...descriptor.previous })
      return
    case 'restore_person_patch':
      await api.updatePerson(descriptor.personId, { ...descriptor.previous })
      return
    case 'restore_deleted_person':
      if (!api.restorePerson) throw new Error('restorePerson unavailable')
      await api.restorePerson(descriptor.bundle)
      return
    case 'restore_deleted_relationship':
      if (!api.createRelationship)
        throw new Error('createRelationship unavailable')
      await api.createRelationship({
        ...descriptor.relationship,
        skip_co_parent_rule: true
      })
      return
    case 'restore_replaced_relationship':
      if (!api.replaceRelationship)
        throw new Error('replaceRelationship unavailable')
      await api.replaceRelationship({
        old_id: descriptor.newId,
        ...descriptor.oldRelationship
      })
      return
    case 'restore_relationship_note':
      if (!api.updateRelationship)
        throw new Error('updateRelationship unavailable')
      await api.updateRelationship(descriptor.relId, {
        note: descriptor.previousNote
      })
      return
    case 'restore_children_order':
      if (!api.reorderChildren) throw new Error('reorderChildren unavailable')
      await api.reorderChildren({ items: descriptor.previous })
      return
    case 'delete_created_relationship':
      if (!api.deleteRelationship)
        throw new Error('deleteRelationship unavailable')
      await api.deleteRelationship(descriptor.relId)
      if (descriptor.extraRelIds && descriptor.extraRelIds.length > 0) {
        for (const extraId of descriptor.extraRelIds) {
          await api.deleteRelationship(extraId)
        }
      }
      break
  }
}

/**
 * Dựng đường dẫn URL sang trang đóng góp cho khách/thành viên (GP-10 C).
 */
export function buildContributeHref(opts: {
  editId?: string
  relatedId?: string
  kind?: QuickAddRelationKind
  deceased?: boolean
}): string {
  const sp = new URLSearchParams()
  if (opts.editId) {
    sp.set('edit', opts.editId)
    if (opts.deceased) sp.set('deceased', '1')
  } else if (opts.relatedId) {
    sp.set('related', opts.relatedId)
    if (opts.kind) sp.set('kind', opts.kind)
  }
  const qs = sp.toString()
  return qs ? `/dashboard/dong-gop?${qs}` : '/dashboard/dong-gop'
}

/**
 * Dựng đường dẫn dòng dõi từ thủy tổ xuống thành viên (GP-10 E.6):
 * vd [Hà Văn Tăng, Hà Văn Hanh, Hà Văn Hợi].
 * Ưu tiên đi lên theo cha/mẹ huyết thống (không phải dâu/rể), có chặn vòng lặp.
 */
export function buildLineageBreadcrumbs(
  personId: string,
  personsMap: Map<string, Person>,
  relationships: Relationship[]
): Person[] {
  const start = personsMap.get(personId)
  if (!start) return []

  const parentsOf = new Map<string, Person[]>()
  for (const r of relationships) {
    if (r.type !== 'biological_child' && r.type !== 'adopted_child') continue
    const par = personsMap.get(r.person_a)
    if (!par) continue
    const list = parentsOf.get(r.person_b)
    if (list) list.push(par)
    else parentsOf.set(r.person_b, [par])
  }

  const chain: Person[] = [start]
  const visited = new Set<string>([start.id])
  let cur = start

  while (true) {
    const pars = (parentsOf.get(cur.id) ?? []).filter((p) => !visited.has(p.id))
    if (pars.length === 0) break
    // Ưu tiên người cùng huyết thống (!is_in_law), rồi đến nam (cha)
    pars.sort((a, b) => {
      const aBlood = a.is_in_law ? 1 : 0
      const bBlood = b.is_in_law ? 1 : 0
      if (aBlood !== bBlood) return aBlood - bBlood
      const aMale = a.gender === 'male' ? 0 : 1
      const bMale = b.gender === 'male' ? 0 : 1
      return aMale - bMale
    })
    const next = pars[0]
    visited.add(next.id)
    chain.push(next)
    cur = next
  }

  return chain.reverse()
}
