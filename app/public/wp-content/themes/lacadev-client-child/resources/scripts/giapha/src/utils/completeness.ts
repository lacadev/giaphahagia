import { __, sprintf } from '@wordpress/i18n'

import {
  type BranchItem,
  OUT_OF_WEDLOCK_NOTE,
  type Person,
  type Relationship
} from '@/types'
import { solarToLunar } from '@/utils/lunarCalendar'
import { isDivorcedOrFormer, noteSuggestsDivorce } from '@/utils/spouseLabel'

export type CompletenessIssueType =
  | 'missing_single_spouse_parent'
  | 'missing_second_parent'
  | 'missing_birth_order'
  | 'deceased_missing_death_date'
  | 'unconfirmed_life_status'
  | 'missing_spouse_with_children'
  | 'missing_birth_year'
  | 'suspect_over_105'
  | 'divorce_note_marriage'

/**
 * Trọng số cho từng loại kiểm tra mức độ hoàn thiện gia phả (GP-11 B + GP-16 H0/H5).
 * Công thức:
 *   Điểm hoàn thiện (%) = round( (Σ trọng số kiểm tra đạt) / (Σ trọng số kiểm tra áp dụng) * 100 )
 * Kiểm 1 (chưa rõ mẹ/cha), 3 (đã mất chưa có ngày giỗ), 4 (chưa xác nhận còn sống/đã mất)
 * có trọng số 2; các kiểm còn lại có trọng số 1; nhóm rà soát ghi chú ly hôn có trọng số 0.
 */
export const COMPLETENESS_WEIGHTS: Record<CompletenessIssueType, number> = {
  missing_single_spouse_parent: 2,
  missing_second_parent: 2,
  missing_birth_order: 1,
  deceased_missing_death_date: 2,
  unconfirmed_life_status: 2,
  missing_spouse_with_children: 1,
  missing_birth_year: 1,
  suspect_over_105: 1,
  divorce_note_marriage: 0
}

export const COMPLETENESS_ISSUE_ORDER: CompletenessIssueType[] = [
  'missing_single_spouse_parent',
  'missing_second_parent',
  'divorce_note_marriage',
  'deceased_missing_death_date',
  'unconfirmed_life_status',
  'missing_birth_order',
  'missing_spouse_with_children',
  'missing_birth_year',
  'suspect_over_105'
]

export interface CompletenessIssue {
  id: string
  type: CompletenessIssueType
  weight: number
  person: Person
  branchId: string | null
  lineagePath: string
  description: string
  /** Khi type === 'missing_second_parent' | 'missing_single_spouse_parent'. */
  knownParent?: Person
  candidateSpouses?: Person[]
  missingParentRole?: 'mother' | 'father' | 'parent'
  /** Khi type === 'suspect_over_105': tuổi âm hiện tại. */
  lunarAge?: number
  /** Khi type === 'divorce_note_marriage': quan hệ hôn nhân & người phối ngẫu. */
  marriageRelId?: string
  marriagePartner?: Person
  marriageNote?: string | null
}

export interface BranchCompletenessScore {
  branchId: string
  branchName: string
  founderPersonId: string
  memberCount: number
  passedWeight: number
  totalWeight: number
  percent: number | null
  issueCount: number
}

export interface CompletenessReport {
  percent: number | null
  passedWeight: number
  totalWeight: number
  issues: CompletenessIssue[]
  issuesByType: Record<CompletenessIssueType, CompletenessIssue[]>
  branchScores: BranchCompletenessScore[]
  suspectOver105Ids: Set<string>
}

export interface CompletenessOptions {
  /** Ngưỡng đời tuyệt đối (nếu cấu hình rõ); mặc định tính tương đối theo `generationStart + 2` (đời thứ 3 của sổ — GP-14 D3). */
  lifeStatusCheckFromGeneration?: number
  generationStart?: number
  currentLunarYear?: number
  branches?: BranchItem[]
  personBranches?: Record<string, string>
}

export function isEffectivelyDeceased(person: Person): boolean {
  return Boolean(
    person.is_deceased ||
      person.death_year ||
      person.death_month ||
      person.death_day ||
      person.death_lunar_year ||
      person.death_lunar_month ||
      person.death_lunar_day
  )
}

export function getCurrentLunarYearVn(now: Date = new Date()): number {
  // Dịch sang UTC+7 để lấy đúng ngày Việt Nam bất kể múi giờ máy khách
  const vnMs = now.getTime() + 7 * 3600 * 1000
  const vnDate = new Date(vnMs)
  const lunar = solarToLunar(
    vnDate.getUTCFullYear(),
    vnDate.getUTCMonth() + 1,
    vnDate.getUTCDate()
  )
  return lunar ? lunar.year : vnDate.getUTCFullYear()
}

export function computePersonLunarAge(
  person: Person,
  targetLunarYear: number
): number | null {
  if (!person.birth_year) return null
  let birthLunarYear = person.birth_year
  if (person.birth_month && person.birth_day) {
    const lunar = solarToLunar(
      person.birth_year,
      person.birth_month,
      person.birth_day
    )
    if (lunar) {
      birthLunarYear = lunar.year
    }
  }
  return targetLunarYear - birthLunarYear + 1
}

/**
 * Kiểm tra 7: người còn sống, chưa xác nhận trạng thái mà tuổi âm > 105
 * (dùng chung cho cả bảng "Thông tin còn thiếu" và trang "Mừng thọ").
 */
export function isSuspectOver105(
  person: Person,
  currentLunarYear: number
): boolean {
  if (isEffectivelyDeceased(person)) return false
  if (person.status_confirmed) return false
  const age = computePersonLunarAge(person, currentLunarYear)
  return age !== null && age > 105
}

export function getIssueGroupTitle(type: CompletenessIssueType): string {
  switch (type) {
    case 'missing_single_spouse_parent':
      return __('Con chưa nối mẹ/cha, mà cha/mẹ chỉ có 1 vợ/chồng', 'laca')
    case 'missing_second_parent':
      return __('Chưa nối đủ cha / mẹ', 'laca')
    case 'divorce_note_marriage':
      return __(
        'Ghi chú vợ chồng có chữ ly hôn / ly dị / chồng trước / vợ trước',
        'laca'
      )
    case 'deceased_missing_death_date':
      return __('Đã mất nhưng chưa có ngày giỗ', 'laca')
    case 'unconfirmed_life_status':
      return __('Chưa xác nhận còn sống hay đã mất', 'laca')
    case 'missing_birth_order':
      return __('Chưa có thứ tự trong nhà', 'laca')
    case 'missing_spouse_with_children':
      return __('Đã có con nhưng chưa ghi vợ / chồng', 'laca')
    case 'missing_birth_year':
      return __('Chưa có năm sinh', 'laca')
    case 'suspect_over_105':
      return __('Còn sống nhưng tuổi trên 105 (cần xác nhận)', 'laca')
  }
}

export function buildLineagePath(
  personId: string,
  personMap: Map<string, Person>,
  parentsOf: Map<string, string[]>,
  maxAncestors = 3
): string {
  const names: string[] = []
  let currentId = personId
  const visited = new Set<string>([personId])

  for (let step = 0; step < maxAncestors; step++) {
    const pIds = parentsOf.get(currentId) ?? []
    if (pIds.length === 0) break
    const parentPersons = pIds
      .map((id) => personMap.get(id))
      .filter((p): p is Person => Boolean(p))
    if (parentPersons.length === 0) break

    // Ưu tiên đi theo cha (hoặc người ruột của họ) để đường dẫn dòng dõi rõ ràng
    const chosen =
      parentPersons.find((p) => !p.is_in_law && p.gender === 'male') ??
      parentPersons.find((p) => !p.is_in_law) ??
      parentPersons[0]

    if (visited.has(chosen.id)) break
    visited.add(chosen.id)
    names.unshift(chosen.full_name)
    currentId = chosen.id
  }

  return names.join(' → ')
}

export function computeCompleteness(
  persons: Person[],
  relationships: Relationship[],
  options: CompletenessOptions = {}
): CompletenessReport {
  // GP-14 D3: Ngưỡng kiểm tra "chưa rõ còn sống hay đã mất" tính tương đối từ đời thứ 3 của sổ
  // (`generationStart + 2`), vẫn cho phép ghi đè qua `lifeStatusCheckFromGeneration`.
  let inferredMinGen = Infinity
  for (const p of persons) {
    if (p.generation != null && p.generation < inferredMinGen) {
      inferredMinGen = p.generation
    }
  }
  const effectiveGenStart =
    options.generationStart ??
    (Number.isFinite(inferredMinGen) ? inferredMinGen : 11)
  const fromGen = options.lifeStatusCheckFromGeneration ?? effectiveGenStart + 2
  const currentLunarYear = options.currentLunarYear ?? getCurrentLunarYearVn()
  const branches = options.branches ?? []
  const personBranches = options.personBranches ?? {}

  const personMap = new Map<string, Person>()
  for (const p of persons) {
    personMap.set(p.id, p)
  }

  const parentsOf = new Map<string, string[]>()
  const parentRelsOf = new Map<string, Relationship[]>()
  const childrenOf = new Map<string, string[]>()
  const spousesOf = new Map<string, string[]>()
  const marriageRelsOf = new Map<string, Relationship[]>()

  const pushUnique = (map: Map<string, string[]>, key: string, val: string) => {
    const arr = map.get(key)
    if (!arr) {
      map.set(key, [val])
    } else if (!arr.includes(val)) {
      arr.push(val)
    }
  }

  for (const rel of relationships) {
    if (!personMap.has(rel.person_a) || !personMap.has(rel.person_b)) continue
    if (rel.type === 'biological_child' || rel.type === 'adopted_child') {
      pushUnique(childrenOf, rel.person_a, rel.person_b)
      pushUnique(parentsOf, rel.person_b, rel.person_a)
      const pRels = parentRelsOf.get(rel.person_b) ?? []
      pRels.push(rel)
      parentRelsOf.set(rel.person_b, pRels)
    } else if (rel.type === 'marriage') {
      pushUnique(spousesOf, rel.person_a, rel.person_b)
      pushUnique(spousesOf, rel.person_b, rel.person_a)
      const mA = marriageRelsOf.get(rel.person_a) ?? []
      mA.push(rel)
      marriageRelsOf.set(rel.person_a, mA)
      const mB = marriageRelsOf.get(rel.person_b) ?? []
      mB.push(rel)
      marriageRelsOf.set(rel.person_b, mB)
    }
  }

  // Để tính điểm cho chi cha bao gồm luôn chi con, dựng map branch -> tất cả chi con cháu
  const childBranches = new Map<string, string[]>()
  for (const b of branches) {
    if (b.parent_branch_id) {
      pushUnique(childBranches, b.parent_branch_id, b.id)
    }
  }
  const branchAncestors = new Map<string, string[]>()
  for (const b of branches) {
    const ancestors: string[] = [b.id]
    let cur = b.parent_branch_id
    const seen = new Set<string>([b.id])
    while (cur && !seen.has(cur)) {
      seen.add(cur)
      ancestors.push(cur)
      const parent = branches.find((item) => item.id === cur)
      cur = parent?.parent_branch_id ?? null
    }
    branchAncestors.set(b.id, ancestors)
  }

  const branchStats = new Map<
    string,
    {
      passedWeight: number
      totalWeight: number
      issueCount: number
      members: Set<string>
    }
  >()
  for (const b of branches) {
    branchStats.set(b.id, {
      passedWeight: 0,
      totalWeight: 0,
      issueCount: 0,
      members: new Set<string>()
    })
  }

  let totalWeight = 0
  let passedWeight = 0
  const issues: CompletenessIssue[] = []
  const suspectOver105Ids = new Set<string>()

  const recordCheck = (
    person: Person,
    branchId: string | null,
    weight: number,
    passed: boolean,
    issue?: Omit<CompletenessIssue, 'weight' | 'branchId' | 'lineagePath'>
  ) => {
    totalWeight += weight
    if (passed) {
      passedWeight += weight
    }

    const affectedBranches = branchId
      ? branchAncestors.get(branchId) ?? [branchId]
      : []
    for (const bid of affectedBranches) {
      const st = branchStats.get(bid)
      if (!st) continue
      st.totalWeight += weight
      if (passed) {
        st.passedWeight += weight
      } else {
        st.issueCount += 1
      }
    }

    if (!passed && issue) {
      issues.push({
        ...issue,
        weight,
        branchId,
        lineagePath: buildLineagePath(person.id, personMap, parentsOf)
      })
    }
  }

  for (const person of persons) {
    const branchId = personBranches[person.id] ?? null
    if (branchId) {
      for (const bid of branchAncestors.get(branchId) ?? [branchId]) {
        branchStats.get(bid)?.members.add(person.id)
      }
    }

    const deceased = isEffectivelyDeceased(person)
    const pIds = parentsOf.get(person.id) ?? []
    const cIds = childrenOf.get(person.id) ?? []
    const sIds = spousesOf.get(person.id) ?? []

    // Kiểm 7: Còn sống mà tuổi > 105 (áp dụng cho mọi người còn sống có năm sinh)
    if (!deceased && person.birth_year) {
      const age = computePersonLunarAge(person, currentLunarYear)
      const isSuspect = !person.status_confirmed && age !== null && age > 105
      if (isSuspect) {
        suspectOver105Ids.add(person.id)
      }
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.suspect_over_105,
        !isSuspect,
        isSuspect
          ? {
              id: `${person.id}:suspect_over_105`,
              type: 'suspect_over_105',
              person,
              lunarAge: age ?? undefined,
              description: sprintf(
                /* translators: %d: estimated lunar age */
                __(
                  'Tuổi âm hiện tại là %d tuổi nhưng vẫn ghi còn sống',
                  'laca'
                ),
                age ?? 0
              )
            }
          : undefined
      )
    }

    // Các kiểm tra 1–6 chỉ tính người ruột của họ
    if (person.is_in_law) {
      continue
    }

    // Kiểm 1: Chưa rõ mẹ/cha — tách nhóm H5 (cha/mẹ chỉ có 1 vợ/chồng chưa ly hôn) khỏi nhóm >= 2 vợ/chồng,
    // và với con nuôi / con rơi đã chọn Chưa rõ thì ghi "Chưa rõ mẹ/cha" thay vì "con bà nào" (H4).
    if (pIds.length >= 2) {
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.missing_second_parent,
        true
      )
    } else if (pIds.length === 1) {
      const knownParent = personMap.get(pIds[0])
      const knownParentSpouses = (spousesOf.get(pIds[0]) ?? [])
        .map((id) => personMap.get(id))
        .filter((p): p is Person => Boolean(p))
      const singleParentRel = (parentRelsOf.get(person.id) ?? [])[0]
      const isAdoptedOrOutOfWedlock = Boolean(
        singleParentRel &&
          (singleParentRel.type === 'adopted_child' ||
            (singleParentRel.note?.trim() ?? '') === OUT_OF_WEDLOCK_NOTE)
      )

      if (
        knownParent &&
        (knownParentSpouses.length >= 1 || isAdoptedOrOutOfWedlock)
      ) {
        const missingParentRole: 'mother' | 'father' | 'parent' =
          knownParent.gender === 'male'
            ? 'mother'
            : knownParent.gender === 'female'
            ? 'father'
            : 'parent'

        if (isAdoptedOrOutOfWedlock) {
          const desc =
            missingParentRole === 'mother'
              ? __('Chưa rõ mẹ', 'laca')
              : missingParentRole === 'father'
              ? __('Chưa rõ cha', 'laca')
              : __('Chưa rõ mẹ/cha', 'laca')
          recordCheck(
            person,
            branchId,
            COMPLETENESS_WEIGHTS.missing_second_parent,
            false,
            {
              id: `${person.id}:missing_second_parent`,
              type: 'missing_second_parent',
              person,
              knownParent,
              candidateSpouses: [],
              missingParentRole,
              description: desc
            }
          )
        } else if (knownParentSpouses.length === 1) {
          const soleSpouse = knownParentSpouses[0]
          const soleMarriage = (marriageRelsOf.get(knownParent.id) ?? []).find(
            (m) =>
              (m.person_a === knownParent.id && m.person_b === soleSpouse.id) ||
              (m.person_b === knownParent.id && m.person_a === soleSpouse.id)
          )
          const soleDivorced = isDivorcedOrFormer(soleMarriage?.status)
          const issueType: CompletenessIssueType = soleDivorced
            ? 'missing_second_parent'
            : 'missing_single_spouse_parent'
          const desc =
            missingParentRole === 'mother'
              ? sprintf(
                  /* translators: %s: sole wife's full name */
                  __('Chưa nối với mẹ — có thể là bà %s', 'laca'),
                  soleSpouse.full_name
                )
              : missingParentRole === 'father'
              ? sprintf(
                  /* translators: %s: sole husband's full name */
                  __('Chưa nối với cha — có thể là ông %s', 'laca'),
                  soleSpouse.full_name
                )
              : sprintf(
                  /* translators: %s: sole spouse's full name */
                  __('Chưa nối với cha/mẹ còn lại — có thể là %s', 'laca'),
                  soleSpouse.full_name
                )
          recordCheck(
            person,
            branchId,
            COMPLETENESS_WEIGHTS[issueType],
            false,
            {
              id: `${person.id}:${issueType}`,
              type: issueType,
              person,
              knownParent,
              candidateSpouses: [soleSpouse],
              missingParentRole,
              description: desc
            }
          )
        } else {
          const desc =
            missingParentRole === 'mother'
              ? sprintf(
                  /* translators: %s: father's full name */
                  __('Chưa rõ con bà nào (cha: %s)', 'laca'),
                  knownParent.full_name
                )
              : missingParentRole === 'father'
              ? sprintf(
                  /* translators: %s: mother's full name */
                  __('Chưa rõ con ông nào (mẹ: %s)', 'laca'),
                  knownParent.full_name
                )
              : sprintf(
                  /* translators: %s: known parent's full name */
                  __('Chưa rõ cha/mẹ còn lại (đã ghi: %s)', 'laca'),
                  knownParent.full_name
                )
          recordCheck(
            person,
            branchId,
            COMPLETENESS_WEIGHTS.missing_second_parent,
            false,
            {
              id: `${person.id}:missing_second_parent`,
              type: 'missing_second_parent',
              person,
              knownParent,
              candidateSpouses: knownParentSpouses,
              missingParentRole,
              description: desc
            }
          )
        }
      }
    }

    // Kiểm 2: Chưa có thứ tự trong nhà (thiếu birth_order mà có anh chị em)
    let hasSiblings = false
    for (const pid of pIds) {
      const siblings = childrenOf.get(pid) ?? []
      if (siblings.some((sibId) => sibId !== person.id)) {
        hasSiblings = true
        break
      }
    }
    if (hasSiblings) {
      const hasOrder =
        person.birth_order !== null &&
        person.birth_order !== undefined &&
        person.birth_order > 0
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.missing_birth_order,
        hasOrder,
        !hasOrder
          ? {
              id: `${person.id}:missing_birth_order`,
              type: 'missing_birth_order',
              person,
              description: __('Chưa ghi thứ tự sinh trong gia đình', 'laca')
            }
          : undefined
      )
    }

    // Kiểm 3: Đã mất nhưng chưa có ngày giỗ (không có ngày+tháng âm lẫn ngày+tháng dương)
    if (deceased) {
      const hasLunarDeath = Boolean(
        person.death_lunar_day && person.death_lunar_month
      )
      const hasSolarDeath = Boolean(person.death_day && person.death_month)
      const hasDeathDate = hasLunarDeath || hasSolarDeath
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.deceased_missing_death_date,
        hasDeathDate,
        !hasDeathDate
          ? {
              id: `${person.id}:deceased_missing_death_date`,
              type: 'deceased_missing_death_date',
              person,
              description: __('Đã mất nhưng chưa ghi ngày giỗ âm/dương', 'laca')
            }
          : undefined
      )
    }

    // Kiểm 4: Chưa xác nhận còn sống/đã mất (đời >= ngưỡng, còn sống, status_confirmed = 0)
    if (person.generation !== null && person.generation >= fromGen) {
      const confirmed = deceased || Boolean(person.status_confirmed)
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.unconfirmed_life_status,
        confirmed,
        !confirmed
          ? {
              id: `${person.id}:unconfirmed_life_status`,
              type: 'unconfirmed_life_status',
              person,
              description: sprintf(
                /* translators: %d: generation number */
                __('Đời %d — chưa xác nhận còn sống hay đã mất', 'laca'),
                person.generation
              )
            }
          : undefined
      )
    }

    // Kiểm 5: Đã có con nhưng chưa ghi vợ/chồng
    if (cIds.length > 0) {
      const hasSpouse = sIds.length > 0
      recordCheck(
        person,
        branchId,
        COMPLETENESS_WEIGHTS.missing_spouse_with_children,
        hasSpouse,
        !hasSpouse
          ? {
              id: `${person.id}:missing_spouse_with_children`,
              type: 'missing_spouse_with_children',
              person,
              description: sprintf(
                /* translators: %d: number of children */
                __('Đã có %d người con nhưng chưa ghi vợ / chồng', 'laca'),
                cIds.length
              )
            }
          : undefined
      )
    }

    // Kiểm 6: Chưa có năm sinh
    const hasBirthYear =
      person.birth_year !== null && person.birth_year !== undefined
    recordCheck(
      person,
      branchId,
      COMPLETENESS_WEIGHTS.missing_birth_year,
      hasBirthYear,
      !hasBirthYear
        ? {
            id: `${person.id}:missing_birth_year`,
            type: 'missing_birth_year',
            person,
            description: __('Chưa có năm sinh', 'laca')
          }
        : undefined
    )
  }

  // Kiểm H0: Ghi chú vợ chồng có chữ ly hôn/ly dị/chồng trước/vợ trước nhưng chưa chuyển status = divorced
  for (const rel of relationships) {
    if (rel.type !== 'marriage') continue
    if (isDivorcedOrFormer(rel.status)) continue
    if (!noteSuggestsDivorce(rel.note)) continue
    const pA = personMap.get(rel.person_a)
    const pB = personMap.get(rel.person_b)
    if (!pA || !pB) continue
    const primary = !pA.is_in_law ? pA : !pB.is_in_law ? pB : pA
    const partner = primary.id === pA.id ? pB : pA
    const branchId = personBranches[primary.id] ?? null
    issues.push({
      id: `${rel.id}:divorce_note_marriage`,
      type: 'divorce_note_marriage',
      weight: COMPLETENESS_WEIGHTS.divorce_note_marriage,
      person: primary,
      branchId,
      lineagePath: buildLineagePath(primary.id, personMap, parentsOf),
      marriageRelId: rel.id,
      marriagePartner: partner,
      marriageNote: rel.note ?? null,
      description: sprintf(
        /* translators: 1: tên vợ/chồng, 2: ghi chú hôn nhân */
        __(
          'Hôn nhân với %1$s đang ghi chú "%2$s" (chưa đặt tình trạng Đã ly hôn)',
          'laca'
        ),
        partner.full_name,
        rel.note?.trim() ?? ''
      )
    })
  }

  // Sắp xếp issues theo đời tăng dần, rồi theo tên tiếng Việt
  issues.sort((a, b) => {
    const ga = a.person.generation ?? 999
    const gb = b.person.generation ?? 999
    if (ga !== gb) return ga - gb
    return a.person.full_name.localeCompare(b.person.full_name, 'vi')
  })

  const issuesByType: Record<CompletenessIssueType, CompletenessIssue[]> = {
    missing_single_spouse_parent: [],
    missing_second_parent: [],
    divorce_note_marriage: [],
    missing_birth_order: [],
    deceased_missing_death_date: [],
    unconfirmed_life_status: [],
    missing_spouse_with_children: [],
    missing_birth_year: [],
    suspect_over_105: []
  }
  for (const item of issues) {
    issuesByType[item.type].push(item)
  }

  const branchScores: BranchCompletenessScore[] = branches.map((b) => {
    const st = branchStats.get(b.id)
    const tW = st?.totalWeight ?? 0
    const pW = st?.passedWeight ?? 0
    return {
      branchId: b.id,
      branchName: b.name,
      founderPersonId: b.founder_person_id,
      memberCount: st?.members.size ?? 0,
      passedWeight: pW,
      totalWeight: tW,
      // GP-14 D4: Làm tròn xuống (Math.floor) để không báo 100% khi vẫn còn mục thiếu; không có mục kiểm thì trả null (hiển thị "—").
      percent: tW === 0 ? null : Math.floor((pW / tW) * 100),
      issueCount: st?.issueCount ?? 0
    }
  })

  const percent =
    totalWeight === 0 ? null : Math.floor((passedWeight / totalWeight) * 100)

  return {
    percent,
    passedWeight,
    totalWeight,
    issues,
    issuesByType,
    branchScores,
    suspectOver105Ids
  }
}
