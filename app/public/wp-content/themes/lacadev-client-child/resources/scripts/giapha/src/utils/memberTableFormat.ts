import type { TranslationKey } from '@/lib/i18n/messages'
import type { Translate } from '@/utils/dateHelpers'
import { vnToday } from '@/utils/dateHelpers'
import {
  formatHouseholdRankLabel,
  isOnlyChildPerson
} from '@/utils/kinship/householdRank'
import { isStoredLunarLeap } from '@/utils/lineageBook'
import {
  lunarAnniversaryInYear,
  lunarYearName,
  solarToLunar
} from '@/utils/lunarCalendar'
import {
  isDivorcedOrFormer,
  isPureRankSpouseNote,
  spouseRoleLabel
} from '@/utils/spouseLabel'
import { compareSpouses } from '@/utils/treeHelpers'
import type { Person, Relationship } from '@/types'

/** Lấy chữ cái đầu của tên gọi (từ cuối trong họ tên) để hiện avatar chữ cái. */
export function getPersonInitial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts[parts.length - 1].charAt(0).toUpperCase()
}

export function isPersonDeceased(
  person: Pick<
    Person,
    | 'is_deceased'
    | 'death_year'
    | 'death_month'
    | 'death_day'
    | 'death_lunar_year'
    | 'death_lunar_month'
    | 'death_lunar_day'
  >
): boolean {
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

/** Định dạng gọn cột "Năm sinh – mất" theo wireframe GP-06. */
export function formatLifeSpan(person: Person, t: Translate): string {
  const dead = isPersonDeceased(person)
  const b = person.birth_year
  const d = person.death_year ?? person.death_lunar_year
  if (b != null && dead) {
    return `${b} – ${d != null ? d : '?'}`
  }
  if (b != null) {
    return `${b}`
  }
  if (dead && d != null) {
    return `? – ${d}`
  }
  return t('tableUnknownBirthYear')
}

/** Xưng hô ngắn trước tên trong cột "Cha mẹ / vợ chồng": cụ (2 đời đầu của sổ), ông/bà (GP-14 D6). */
function honorificPrefix(person: Person, generationStart = 1): string {
  const gen = person.generation
  if (gen != null && gen - generationStart + 1 <= 2) return 'cụ'
  if (person.gender === 'female') return 'bà'
  if (person.gender === 'male') return 'ông'
  return ''
}

function namedWithHonorific(person: Person, generationStart = 1): string {
  const prefix = honorificPrefix(person, generationStart)
  const name = person.full_name.trim()
  return prefix ? `${prefix} ${name}` : name
}

function resolveGenerationStart(
  personMap: Map<string, Person>,
  explicitStart?: number
): number {
  if (explicitStart != null && Number.isFinite(explicitStart)) {
    return explicitStart
  }
  let minGen = Infinity
  for (const p of personMap.values()) {
    if (p.generation != null && p.generation < minGen) {
      minGen = p.generation
    }
  }
  return Number.isFinite(minGen) ? minGen : 1
}

function findMarriageRelation(
  personA: string,
  personB: string,
  relationships: Relationship[]
): Relationship | undefined {
  return relationships.find(
    (r) =>
      r.type === 'marriage' &&
      ((r.person_a === personA && r.person_b === personB) ||
        (r.person_a === personB && r.person_b === personA))
  )
}

function findMarriageNote(
  personA: string,
  personB: string,
  relationships: Relationship[]
): string | null {
  const rel = findMarriageRelation(personA, personB, relationships)
  const note = rel?.note?.trim()
  return note ? note : null
}

function resolvePartnerSpouseRank(
  person: Person,
  partnerId: string,
  spousesOf: Map<string, string[]>,
  relationships: Relationship[],
  personMap?: Map<string, Person>
): { label: string; partnerSpouseCount: number; note: string | null } {
  const partnerSpouseIds = spousesOf.get(partnerId) ?? [person.id]
  const note = findMarriageNote(person.id, partnerId, relationships)

  const ordered = partnerSpouseIds
    .map((sid) => {
      const rel = findMarriageRelation(partnerId, sid, relationships)
      const p = sid === person.id ? person : personMap?.get(sid)
      return {
        id: sid,
        person: { birth_year: p?.birth_year ?? null },
        note: rel?.note ?? null,
        status: rel?.status ?? 'active',
        createdAt: rel?.created_at ?? '',
        relId: rel?.id ?? sid
      }
    })
    .sort(compareSpouses)

  const orderIndex = Math.max(
    0,
    ordered.findIndex((item) => item.id === person.id)
  )
  const currentEntry = ordered[orderIndex]
  const hasDivorcedSpouse = ordered.some((item) =>
    isDivorcedOrFormer(item.status)
  )
  const spouseCount = Math.max(1, partnerSpouseIds.length)
  const label = spouseRoleLabel({
    note,
    spouseGender: person.gender,
    spouseCount,
    orderIndex,
    status: currentEntry?.status,
    hasDivorcedSpouse
  })
  return { label, partnerSpouseCount: spouseCount, note }
}

/**
 * Tạo câu ngắn cho cột "Cha mẹ / vợ chồng" của bảng Phương án B:
 *  - Có cha mẹ → "Con cụ Văn Tổ & cụ Thị Hiền"
 *  - Không có cha mẹ nhưng có vợ/chồng → "Vợ cả cụ Văn Tổ", "Chồng bà Thị Mai", "Vợ ông Văn Trưởng"
 *  - Là tổ gốc có con (không cha mẹ, không vợ chồng) → "—"
 *  - Hoàn toàn chưa nối với ai → "Chưa nối"
 */
export function formatFamilyRelationSummary(
  person: Person,
  parentsOf: Map<string, string[]>,
  spousesOf: Map<string, string[]>,
  childrenOf: Map<string, string[]>,
  relationships: Relationship[],
  personMap: Map<string, Person>,
  t: Translate,
  generationStart?: number
): string {
  const genStart = resolveGenerationStart(personMap, generationStart)
  const parentIds = parentsOf.get(person.id) ?? []
  const parents = parentIds
    .map((id) => personMap.get(id))
    .filter((p): p is Person => Boolean(p))

  if (parents.length > 0) {
    // Ưu tiên cha trước mẹ
    const ordered = [...parents].sort((a, b) => {
      if (a.gender === 'male' && b.gender !== 'male') return -1
      if (a.gender !== 'male' && b.gender === 'male') return 1
      return 0
    })
    const joined = ordered
      .slice(0, 2)
      .map((p) => namedWithHonorific(p, genStart))
      .join(' & ')
    return t('tableChildOf', { parents: joined })
  }

  const spouseIds = spousesOf.get(person.id) ?? []
  const spouses = spouseIds
    .map((id) => personMap.get(id))
    .filter((p): p is Person => Boolean(p))

  if (spouses.length > 0) {
    // Nếu là dâu/rể hoặc không có cha mẹ thì mô tả qua người bạn đời đầu tiên
    const partner = spouses[0]
    const partnerLabel = namedWithHonorific(partner, genStart)
    const { label, partnerSpouseCount, note } = resolvePartnerSpouseRank(
      person,
      partner.id,
      spousesOf,
      relationships,
      personMap
    )
    if (
      (partnerSpouseCount >= 2 && person.is_in_law) ||
      (note && !isPureRankSpouseNote(note))
    ) {
      return t('tableSpouseRankedOf', { rank: label, name: partnerLabel })
    }
    if (person.gender === 'female') {
      return t('tableSpouseWifeOf', { name: partnerLabel })
    }
    if (person.gender === 'male') {
      return t('tableSpouseHusbandOf', { name: partnerLabel })
    }
    return t('tableSpousePartnerOf', { name: partnerLabel })
  }

  const childIds = childrenOf.get(person.id) ?? []
  if (childIds.length > 0) {
    return '—'
  }

  return t('tableUnlinked')
}

export interface FamilyRoleBadge {
  label: string
  tone: 'gen' | 'inlaw'
}

/**
 * Nhãn ngắn cho cột "Vai trong họ":
 *  - Dâu / Rể (hoặc ghi chú thứ bậc vợ cả / vợ hai nếu là dâu/rể)
 *  - Con trưởng / Con thứ N
 */
export function formatFamilyRoleBadge(
  person: Person,
  spousesOf: Map<string, string[]>,
  relationships: Relationship[],
  t: Translate
): FamilyRoleBadge | null {
  if (person.is_in_law) {
    const spouseIds = spousesOf.get(person.id) ?? []
    if (spouseIds.length > 0) {
      const { label, partnerSpouseCount, note } = resolvePartnerSpouseRank(
        person,
        spouseIds[0],
        spousesOf,
        relationships
      )
      if (partnerSpouseCount >= 2) {
        return { label, tone: 'inlaw' }
      }
      if (note && !isPureRankSpouseNote(note)) {
        return { label: note, tone: 'inlaw' }
      }
    }
    if (person.gender === 'female') {
      return { label: t('inLawFemale'), tone: 'inlaw' }
    }
    if (person.gender === 'male') {
      return { label: t('inLawMale'), tone: 'inlaw' }
    }
    return { label: t('inLawOther'), tone: 'inlaw' }
  }

  if (person.birth_order != null && person.birth_order >= 1) {
    const label = formatHouseholdRankLabel(person.birth_order, {
      isOnlyChild: isOnlyChildPerson(person.id, relationships)
    })
    if (label) {
      return {
        label,
        tone: 'gen'
      }
    }
  }

  return null
}

const WEEKDAY_KEYS: readonly TranslationKey[] = [
  'weekdaySun',
  'weekdayMon',
  'weekdayTue',
  'weekdayWed',
  'weekdayThu',
  'weekdayFri',
  'weekdaySat'
]

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export interface NextDeathAnniversaryInfo {
  solarDisplay: string
  lunarDisplay: string
  kindLabel: string
  daysUntil: number
  lunarDayMonthShort: string
  /** Năm âm lịch của kỳ giỗ được chọn (GP-14 C1). */
  chosenLunarYear: number
  /** true khi kỳ giỗ rơi vào năm âm lịch hiện tại ("Giỗ năm nay"), false khi sang năm sau ("Giỗ sắp tới"). */
  isThisLunarYear: boolean
}

/**
 * Tính mốc "Giỗ năm nay" (hoặc mốc giỗ sắp tới gần nhất) cho thẻ Chi tiết thành viên A.
 */
export function computeNextDeathAnniversary(
  person: Person,
  t: Translate,
  now: Date = vnToday()
): NextDeathAnniversaryInfo | null {
  if (!isPersonDeceased(person)) return null

  let lDay = person.death_lunar_day ?? null
  let lMonth = person.death_lunar_month ?? null
  let lYear = person.death_lunar_year ?? null
  let lLeap = isStoredLunarLeap(person)

  if (
    (!lDay || !lMonth) &&
    person.death_year &&
    person.death_month &&
    person.death_day
  ) {
    const converted = solarToLunar(
      person.death_year,
      person.death_month,
      person.death_day
    )
    if (converted) {
      lDay = converted.day
      lMonth = converted.month
      lYear = converted.year
      lLeap = converted.leap
    }
  } else if (lYear == null && person.death_year) {
    if (person.death_month && person.death_day) {
      const converted = solarToLunar(
        person.death_year,
        person.death_month,
        person.death_day
      )
      lYear = converted?.year ?? person.death_year
    } else {
      // GP-14 C9: thiếu năm âm nhưng có năm dương -> không xếp giỗ vào/trước năm mất
      lYear = person.death_year
    }
  }

  if (!lDay || !lMonth) return null

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayLunar = solarToLunar(
    today.getFullYear(),
    today.getMonth() + 1,
    today.getDate()
  )
  if (!todayLunar) return null

  const candidateYears = [
    todayLunar.year,
    todayLunar.year + 1,
    todayLunar.year + 2
  ]

  let chosenSolar: { year: number; month: number; day: number } | null = null
  let chosenLunarYear = todayLunar.year

  for (const ly of candidateYears) {
    if (lYear != null && ly <= lYear) continue
    const s = lunarAnniversaryInYear(ly, lMonth, lDay, lLeap)
    if (!s) continue
    const dt = new Date(s.year, s.month - 1, s.day)
    if (dt >= today) {
      chosenSolar = s
      chosenLunarYear = ly
      break
    }
  }

  if (!chosenSolar) return null

  const targetDt = new Date(
    chosenSolar.year,
    chosenSolar.month - 1,
    chosenSolar.day
  )
  const daysUntil = Math.round(
    (targetDt.getTime() - today.getTime()) / 86_400_000
  )
  const weekdayKey = WEEKDAY_KEYS[targetDt.getDay()]
  const weekday = weekdayKey ? t(weekdayKey) : ''
  const solarDisplay = `${weekday} ${pad2(chosenSolar.day)}/${pad2(
    chosenSolar.month
  )}/${chosenSolar.year}`.trim()

  const lunarMonthText = lLeap
    ? t('lunarMonthLeapSuffix', { month: lMonth })
    : `${lMonth}`
  const lunarDayMonthShort = `${lDay}/${lunarMonthText}`
  const yearCanChi = lunarYearName(chosenLunarYear)
  const lunarDisplay = `${lunarDayMonthShort} ${yearCanChi}`

  let kindLabel = t('detailAnnivRegular')
  if (lYear != null) {
    const n = chosenLunarYear - lYear
    if (n === 1) kindLabel = t('detailAnnivFirst')
    else if (n === 2) kindLabel = t('detailAnnivSecond')
    else if (n >= 3) kindLabel = t('detailAnnivNth', { n })
  }

  return {
    solarDisplay,
    lunarDisplay,
    kindLabel,
    daysUntil,
    lunarDayMonthShort,
    chosenLunarYear,
    isThisLunarYear: chosenLunarYear === todayLunar.year
  }
}
