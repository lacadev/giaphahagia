import { __, sprintf } from '@wordpress/i18n'

import {
  type ChildKind,
  type Gender,
  type MarriageStatus,
  OUT_OF_WEDLOCK_NOTE,
  type Person,
  type Relationship
} from '@/types'
import {
  effectiveMarriageStatus,
  isDivorcedOrFormer,
  spouseRoleLabel
} from '@/utils/spouseLabel'
import { compareSpouses } from '@/utils/treeHelpers'

/** Giá trị đặc biệt biểu thị người dùng đã chủ động chọn "Chưa rõ" / "Chỉ ông/bà này". */
export const CO_PARENT_UNKNOWN = '__unknown__' as const

export type CoParentMode = 'auto' | 'required' | 'none'

export interface CoParentSpouseInput {
  person: Pick<
    Person,
    'id' | 'full_name' | 'gender' | 'birth_year' | 'is_deceased'
  >
  note?: string | null
  status?: MarriageStatus | null
  endedYear?: number | null
}

export interface CoParentOption {
  value: string
  label: string
  kind: 'spouse' | 'person' | 'unknown'
  personId?: string
  isActive?: boolean
}

export interface ResolveCoParentInput {
  anchor: Pick<Person, 'id' | 'full_name' | 'gender' | 'is_deceased'>
  spouses: ReadonlyArray<CoParentSpouseInput>
  childKind: ChildKind
  /** Giá trị hiện tại: '', null/undefined (chưa chọn), CO_PARENT_UNKNOWN, hoặc UUID. */
  selectedValue?: string | null
  /** Danh sách ứng viên bổ sung cho con rơi (vợ/chồng chính thức luôn bị loại khỏi gợi ý). */
  allPersons?: ReadonlyArray<
    Pick<Person, 'id' | 'full_name' | 'gender' | 'birth_year'>
  >
}

export interface ResolveCoParentResult {
  mode: CoParentMode
  coParentRoleLabel: string
  anchorHonorific: string
  autoBanner?: string
  notThisSpouseLabel?: string
  options: CoParentOption[]
  defaultValue: string
  error?: string
  officialSpouseIds: ReadonlySet<string>
}

export interface ResolvedChildPayload {
  child_kind: ChildKind
  type: 'biological_child' | 'adopted_child'
  note: string | null
  other_parent_id: string | null
  other_parent_unknown: boolean
}

export function getCoParentRoleLabel(anchorGender: Gender): string {
  if (anchorGender === 'male') return __('Mẹ', 'laca')
  if (anchorGender === 'female') return __('Cha', 'laca')
  return __('Cha/mẹ còn lại', 'laca')
}

function getAnchorHonorific(gender: Gender): string {
  if (gender === 'male') return __('ông', 'laca')
  if (gender === 'female') return __('bà', 'laca')
  return __('người', 'laca')
}

function formatTitledName(
  person: Pick<Person, 'full_name' | 'gender'>
): string {
  if (person.gender === 'female') {
    return sprintf(
      /* translators: %s: họ tên người nữ */
      __('bà %s', 'laca'),
      person.full_name
    )
  }
  if (person.gender === 'male') {
    return sprintf(
      /* translators: %s: họ tên người nam */
      __('ông %s', 'laca'),
      person.full_name
    )
  }
  return person.full_name
}

function requiredChoiceError(anchorGender: Gender): string {
  if (anchorGender === 'male') {
    return __('Vui lòng chọn mẹ của người con.', 'laca')
  }
  if (anchorGender === 'female') {
    return __('Vui lòng chọn cha của người con.', 'laca')
  }
  return __('Vui lòng chọn mẹ/cha của người con.', 'laca')
}

function unknownBioLabel(anchorGender: Gender): string {
  if (anchorGender === 'male') return __('Chưa rõ con bà nào', 'laca')
  if (anchorGender === 'female') return __('Chưa rõ con ông nào', 'laca')
  return __('Chưa rõ cha/mẹ còn lại', 'laca')
}

function onlyAnchorAdoptedLabel(anchorGender: Gender): string {
  if (anchorGender === 'male') return __('Chỉ ông này nhận nuôi', 'laca')
  if (anchorGender === 'female') return __('Chỉ bà này nhận nuôi', 'laca')
  return __('Chỉ người này nhận nuôi', 'laca')
}

function unknownOutOfWedlockLabel(anchorGender: Gender): string {
  if (anchorGender === 'male') return __('Chưa rõ mẹ', 'laca')
  if (anchorGender === 'female') return __('Chưa rõ cha', 'laca')
  return __('Chưa rõ mẹ/cha', 'laca')
}

/**
 * Xây danh sách vợ/chồng đã sắp thứ tự chuẩn `compareSpouses` cho một người neo.
 */
export function buildCoParentSpouseInputs(
  anchorId: string,
  relationships: ReadonlyArray<Relationship>,
  personsMap: ReadonlyMap<string, Person>
): CoParentSpouseInput[] {
  const seen = new Set<string>()
  const entries: Array<{
    person: Person
    note?: string | null
    status?: MarriageStatus | null
    endedYear?: number | null
    createdAt: string
    relId: string
  }> = []

  for (const r of relationships) {
    if (r.type !== 'marriage') continue
    const spouseId =
      r.person_a === anchorId
        ? r.person_b
        : r.person_b === anchorId
        ? r.person_a
        : null
    if (!spouseId || seen.has(spouseId)) continue
    const sp = personsMap.get(spouseId)
    if (!sp) continue
    seen.add(spouseId)
    entries.push({
      person: sp,
      note: r.note ?? null,
      status: r.status ?? 'active',
      endedYear: r.ended_year ?? null,
      createdAt: r.created_at ?? '',
      relId: r.id
    })
  }

  entries.sort(compareSpouses)
  return entries.map(({ person, note, status, endedYear }) => ({
    person,
    note,
    status,
    endedYear
  }))
}

/**
 * Luật chung H1: xác định chế độ chọn cha/mẹ còn lại (`auto` | `required` | `none`),
 * danh sách lựa chọn, giá trị mặc định và thông báo lỗi theo:
 * - người neo (cha hoặc mẹ đã biết),
 * - danh sách vợ/chồng của người neo (đã sắp theo `compareSpouses`),
 * - loại con (`ruot` | `nuoi` | `roi`),
 * - giá trị đang chọn.
 */
export function resolveCoParentRule({
  anchor,
  spouses,
  childKind,
  selectedValue,
  allPersons
}: ResolveCoParentInput): ResolveCoParentResult {
  const roleLabel = getCoParentRoleLabel(anchor.gender)
  const anchorHonorific = getAnchorHonorific(anchor.gender)
  const officialSpouseIds = new Set(spouses.map((s) => s.person.id))
  const hasDivorcedSpouse = spouses.some((s) => isDivorcedOrFormer(s.status))
  const selected = (selectedValue ?? '').trim()

  const enrichedSpouses = spouses.map((sp, idx) => {
    const eff = effectiveMarriageStatus(
      sp.status,
      sp.person.is_deceased,
      anchor.is_deceased
    )
    const labelRole = spouseRoleLabel({
      note: sp.note,
      spouseGender: sp.person.gender,
      spouseCount: spouses.length,
      orderIndex: idx,
      status: sp.status,
      hasDivorcedSpouse
    })
    return {
      ...sp,
      effectiveStatus: eff,
      isActive: eff === 'active',
      roleLabel: labelRole
    }
  })

  // Với danh sách chọn nhiều vợ/chồng: người đang chung sống xếp đầu, giữ nguyên thứ tự tương đối còn lại.
  const orderedForSelect = [
    ...enrichedSpouses.filter((s) => s.isActive),
    ...enrichedSpouses.filter((s) => !s.isActive)
  ]

  // ── 1. CON RUỘT ──────────────────────────────────────────────────────────
  if (childKind === 'ruot') {
    if (spouses.length === 0) {
      return {
        mode: 'none',
        coParentRoleLabel: roleLabel,
        anchorHonorific,
        options: [],
        defaultValue: '',
        officialSpouseIds
      }
    }

    if (spouses.length === 1) {
      const sole = enrichedSpouses[0]
      if (sole.isActive) {
        const titled = formatTitledName(sole.person)
        return {
          mode: 'auto',
          coParentRoleLabel: roleLabel,
          anchorHonorific,
          autoBanner: sprintf(
            /* translators: 1: Mẹ/Cha, 2: bà/ông + họ tên */
            __('%1$s: %2$s (tự động)', 'laca'),
            roleLabel,
            titled
          ),
          notThisSpouseLabel: sprintf(
            /* translators: %s: bà/ông + họ tên vợ/chồng */
            __('Không phải con %s', 'laca'),
            titled
          ),
          options: [
            {
              value: sole.person.id,
              label: `${sole.person.full_name} (${sole.roleLabel})`,
              kind: 'spouse',
              personId: sole.person.id,
              isActive: true
            }
          ],
          defaultValue: sole.person.id,
          officialSpouseIds
        }
      }

      // 1 vợ/chồng nhưng đã ly hôn hoặc goá → bắt chọn
      const options: CoParentOption[] = [
        {
          value: sole.person.id,
          label: `${sole.person.full_name} (${sole.roleLabel})`,
          kind: 'spouse',
          personId: sole.person.id,
          isActive: false
        },
        {
          value: CO_PARENT_UNKNOWN,
          label: unknownBioLabel(anchor.gender),
          kind: 'unknown'
        }
      ]
      let error: string | undefined
      if (!selected) {
        error = requiredChoiceError(anchor.gender)
      } else if (
        selected !== CO_PARENT_UNKNOWN &&
        !officialSpouseIds.has(selected)
      ) {
        error = __(
          'Cha/mẹ còn lại phải là vợ hoặc chồng của thành viên gốc.',
          'laca'
        )
      }
      return {
        mode: 'required',
        coParentRoleLabel: roleLabel,
        anchorHonorific,
        options,
        defaultValue: '',
        error,
        officialSpouseIds
      }
    }

    // ≥ 2 vợ/chồng (tính cả đã ly hôn và goá) → bắt chọn, đang chung sống xếp đầu
    const options: CoParentOption[] = [
      ...orderedForSelect.map((s) => ({
        value: s.person.id,
        label: `${s.person.full_name} (${s.roleLabel})`,
        kind: 'spouse' as const,
        personId: s.person.id,
        isActive: s.isActive
      })),
      {
        value: CO_PARENT_UNKNOWN,
        label: unknownBioLabel(anchor.gender),
        kind: 'unknown' as const
      }
    ]
    let error: string | undefined
    if (!selected) {
      error = requiredChoiceError(anchor.gender)
    } else if (
      selected !== CO_PARENT_UNKNOWN &&
      !officialSpouseIds.has(selected)
    ) {
      error = __(
        'Cha/mẹ còn lại phải là vợ hoặc chồng của thành viên gốc.',
        'laca'
      )
    }
    return {
      mode: 'required',
      coParentRoleLabel: roleLabel,
      anchorHonorific,
      options,
      defaultValue: '',
      error,
      officialSpouseIds
    }
  }

  // ── 2. CON NUÔI ──────────────────────────────────────────────────────────
  if (childKind === 'nuoi') {
    const onlyOption: CoParentOption = {
      value: CO_PARENT_UNKNOWN,
      label: onlyAnchorAdoptedLabel(anchor.gender),
      kind: 'unknown'
    }
    let options: CoParentOption[]
    if (spouses.length === 0) {
      options = [onlyOption]
    } else if (spouses.length === 1) {
      const sole = enrichedSpouses[0]
      options = [
        {
          value: sole.person.id,
          label: sprintf(
            /* translators: %s: họ tên vợ/chồng cùng nhận nuôi */
            __('Cả hai cùng nhận nuôi (%s)', 'laca'),
            sole.person.full_name
          ),
          kind: 'spouse',
          personId: sole.person.id,
          isActive: sole.isActive
        },
        onlyOption
      ]
    } else {
      options = [
        ...orderedForSelect.map((s) => ({
          value: s.person.id,
          label: sprintf(
            /* translators: 1: họ tên vợ/chồng, 2: nhãn vai (Vợ trước/Vợ sau/Vợ cả…) */
            __('Cùng %1$s (%2$s) nhận nuôi', 'laca'),
            s.person.full_name,
            s.roleLabel
          ),
          kind: 'spouse' as const,
          personId: s.person.id,
          isActive: s.isActive
        })),
        onlyOption
      ]
    }

    let error: string | undefined
    if (!selected) {
      error = __(
        'Vui lòng chọn người cùng nhận nuôi hoặc chỉ mình thành viên này.',
        'laca'
      )
    } else if (
      selected !== CO_PARENT_UNKNOWN &&
      !officialSpouseIds.has(selected)
    ) {
      error = __(
        'Người cùng nhận nuôi phải là vợ hoặc chồng của thành viên gốc.',
        'laca'
      )
    }

    return {
      mode: 'required',
      coParentRoleLabel: roleLabel,
      anchorHonorific,
      options,
      defaultValue: '',
      error,
      officialSpouseIds
    }
  }

  // ── 3. CON RƠI (NGOÀI GIÁ THÚ) ───────────────────────────────────────────
  const unknownOption: CoParentOption = {
    value: CO_PARENT_UNKNOWN,
    label: unknownOutOfWedlockLabel(anchor.gender),
    kind: 'unknown'
  }
  const candidatePersons: CoParentOption[] = (allPersons ?? [])
    .filter((p) => p.id !== anchor.id && !officialSpouseIds.has(p.id))
    .map((p) => ({
      value: p.id,
      label: p.birth_year ? `${p.full_name} (${p.birth_year})` : p.full_name,
      kind: 'person' as const,
      personId: p.id
    }))

  const options: CoParentOption[] = [unknownOption, ...candidatePersons]

  let error: string | undefined
  if (!selected) {
    error = requiredChoiceError(anchor.gender)
  } else if (selected === anchor.id) {
    error = __('Cha và mẹ không thể là cùng một người.', 'laca')
  } else if (
    selected !== CO_PARENT_UNKNOWN &&
    officialSpouseIds.has(selected)
  ) {
    error = __(
      'Con ngoài giá thú không thể chọn vợ hoặc chồng chính thức làm cha/mẹ còn lại.',
      'laca'
    )
  }

  return {
    mode: 'required',
    coParentRoleLabel: roleLabel,
    anchorHonorific,
    options,
    defaultValue: '',
    error,
    officialSpouseIds
  }
}

/**
 * Chuyển kết quả từ `resolveCoParentRule` + lựa chọn người dùng thành payload gửi API.
 */
export function buildChildRelationPayload(
  childKind: ChildKind,
  rule: ResolveCoParentResult,
  selectedValue: string | null | undefined
): ResolvedChildPayload {
  const type: 'biological_child' | 'adopted_child' =
    childKind === 'nuoi' ? 'adopted_child' : 'biological_child'
  const note = childKind === 'roi' ? OUT_OF_WEDLOCK_NOTE : null

  if (rule.mode === 'none') {
    return {
      child_kind: childKind,
      type,
      note,
      other_parent_id: null,
      other_parent_unknown: false
    }
  }

  if (rule.mode === 'auto') {
    return {
      child_kind: childKind,
      type,
      note,
      other_parent_id: rule.defaultValue || null,
      other_parent_unknown: false
    }
  }

  const trimmed = (selectedValue ?? '').trim()
  if (trimmed === CO_PARENT_UNKNOWN || trimmed === '') {
    return {
      child_kind: childKind,
      type,
      note,
      other_parent_id: null,
      other_parent_unknown: trimmed === CO_PARENT_UNKNOWN
    }
  }

  return {
    child_kind: childKind,
    type,
    note,
    other_parent_id: trimmed,
    other_parent_unknown: false
  }
}
