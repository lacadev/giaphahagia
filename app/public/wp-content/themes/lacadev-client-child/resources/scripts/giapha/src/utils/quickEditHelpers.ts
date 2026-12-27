import type { QuickAddPayload, QuickAddRelationKind } from '@/lib/api/endpoints'
import type { Gender, Person, Relationship } from '@/types'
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
 * Gợi ý nhãn thứ bậc hôn nhân mặc định khi thêm vợ/chồng mới.
 */
export function suggestNextSpouseOrder(
  existingSpousesCount: number,
  newSpouseGender: Gender
): string {
  if (newSpouseGender === 'female') {
    return existingSpousesCount === 0 ? 'Vợ cả' : 'Vợ kế'
  }
  if (newSpouseGender === 'male') {
    return 'Chồng'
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
  spouseOrder: string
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
  if (kind === 'child' && values.otherParentId.trim() !== '') {
    relation.other_parent_id = values.otherParentId.trim()
  }
  if (kind === 'spouse' && values.spouseOrder.trim() !== '') {
    relation.spouse_order = values.spouseOrder.trim()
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

export async function executeQuickUndo(
  descriptor: QuickUndoDescriptor,
  api: {
    deletePerson: (id: string) => Promise<unknown>
    updatePerson: (
      id: string,
      payload: Record<string, unknown>
    ) => Promise<unknown>
  }
): Promise<void> {
  if (descriptor.type === 'delete_created') {
    await api.deletePerson(descriptor.personId)
    return
  }
  await api.updatePerson(descriptor.personId, { ...descriptor.previous })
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
