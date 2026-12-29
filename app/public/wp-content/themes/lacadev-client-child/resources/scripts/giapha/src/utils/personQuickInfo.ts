import { translate } from '@/lib/i18n/messages'
import type { Gender, MarriageStatus, Person } from '@/types'
import {
  formatDisplayDate,
  formatLunarDate,
  type Translate
} from '@/utils/dateHelpers'
import { formatHouseholdRankLabel } from '@/utils/kinship/householdRank'
import { solarToLunar } from '@/utils/lunarCalendar'
import { isDivorcedOrFormer, spouseRoleLabel } from '@/utils/spouseLabel'
import { type AdjacencyLists, getNodeChildren } from '@/utils/treeHelpers'

export interface QuickCardSpouse {
  id: string
  name: string
  label: string | null
  status?: MarriageStatus | null
  endedYear?: number | null
}

export interface PersonQuickInfo {
  id: string
  fullName: string
  otherNames: string | null
  isDeceased: boolean
  isInLaw: boolean
  inLawLabel: string | null
  birthDeathLabel: string | null
  lunarDeathLabel: string | null
  generationLabel: string | null
  birthOrderLabel: string | null
  parents: string[]
  singleParentGender?: Gender | null
  spouses: QuickCardSpouse[]
  childrenCount: number
  note: string | null
  privateInfo: {
    phoneNumber: string | null
    occupation: string | null
    currentResidence: string | null
  } | null
}

const defaultTranslate: Translate = (key, values) =>
  translate('vi', key, values)

function hasAnyDate(
  y: number | null,
  m: number | null,
  d: number | null
): boolean {
  return Boolean(y || m || (d && m))
}

function buildLunarDeathLabel(person: Person, t: Translate): string | null {
  if (!person.is_deceased) return null

  const lunarFromSolar =
    person.death_year && person.death_month && person.death_day
      ? solarToLunar(person.death_year, person.death_month, person.death_day)
      : null

  if (person.death_lunar_month && person.death_lunar_day) {
    const leap =
      Boolean(lunarFromSolar?.leap) &&
      lunarFromSolar?.month === person.death_lunar_month &&
      lunarFromSolar?.day === person.death_lunar_day
    const formatted = formatLunarDate(
      {
        day: person.death_lunar_day,
        month: person.death_lunar_month,
        year: person.death_lunar_year ?? null,
        leap
      },
      t
    )
    return formatted ? t('quickCardLunarDeath', { date: formatted }) : null
  }

  if (lunarFromSolar) {
    const formatted = formatLunarDate(lunarFromSolar, t)
    return formatted ? t('quickCardLunarDeath', { date: formatted }) : null
  }

  return null
}

/**
 * Dựng dữ liệu hiển thị cho popup xem nhanh từ snapshot hiện có và adjacency lists (O(1)).
 * Không gọi API, chỉ hiện trường riêng tư khi snapshot đã mang sẵn (admin).
 */
export function buildPersonQuickInfo(
  person: Person,
  adj: AdjacencyLists,
  t: Translate = defaultTranslate
): PersonQuickInfo {
  const isDeceased = Boolean(
    person.is_deceased ||
      person.death_year ||
      person.death_month ||
      person.death_day ||
      person.death_lunar_year ||
      person.death_lunar_month ||
      person.death_lunar_day
  )

  const hasBirth = hasAnyDate(
    person.birth_year,
    person.birth_month,
    person.birth_day
  )
  const hasDeath = hasAnyDate(
    person.death_year,
    person.death_month,
    person.death_day
  )

  let birthDeathLabel: string | null = null
  if (hasBirth || hasDeath) {
    if (isDeceased) {
      const bStr = formatDisplayDate(
        person.birth_year,
        person.birth_month,
        person.birth_day,
        t
      )
      const dStr = formatDisplayDate(
        person.death_year,
        person.death_month,
        person.death_day,
        t
      )
      birthDeathLabel = t('quickCardBirthDeath', { birth: bStr, death: dStr })
    } else {
      birthDeathLabel = formatDisplayDate(
        person.birth_year,
        person.birth_month,
        person.birth_day,
        t
      )
    }
  }

  const lunarDeathLabel = buildLunarDeathLabel(
    isDeceased ? { ...person, is_deceased: true } : person,
    t
  )

  const generationLabel =
    person.generation !== null && person.generation !== undefined
      ? t('quickCardGeneration', { n: person.generation })
      : null

  const parentObjs = adj.parentsByPersonId.get(person.id) ?? []
  const parents = parentObjs.map((p) => p.full_name)
  const singleParentGender =
    parentObjs.length === 1 ? parentObjs[0].gender : null

  const isOnlyChild =
    parentObjs.length > 0 &&
    parentObjs.every((par) => {
      const kids = adj.childrenByPersonId.get(par.id) ?? []
      return kids.every((k) => k.id === person.id)
    })

  const birthOrderLabel = !person.is_in_law
    ? formatHouseholdRankLabel(person.birth_order, { isOnlyChild })
    : null

  let inLawLabel: string | null = null
  if (person.is_in_law) {
    if (person.gender === 'male') inLawLabel = t('inLawMale')
    else if (person.gender === 'female') inLawLabel = t('inLawFemale')
    else inLawLabel = t('inLawOther')
  }

  const spouseEntries = adj.spousesByPersonId.get(person.id) ?? []
  const hasDivorcedSpouse = spouseEntries.some((s) =>
    isDivorcedOrFormer(s.status)
  )
  const spouses: QuickCardSpouse[] = spouseEntries.map((s, idx) => ({
    id: s.person.id,
    name: s.person.full_name,
    label: spouseRoleLabel({
      note: s.note,
      spouseGender: s.person.gender,
      spouseCount: spouseEntries.length,
      orderIndex: idx,
      status: s.status,
      hasDivorcedSpouse
    }),
    ...(s.status && s.status !== 'active' ? { status: s.status } : {}),
    ...(s.endedYear != null ? { endedYear: s.endedYear } : {})
  }))

  const childrenCount = getNodeChildren(person.id, adj, spouseEntries).length

  const phoneNumber = person.phone_number?.trim() || null
  const occupation = person.occupation?.trim() || null
  const currentResidence = person.current_residence?.trim() || null
  const hasPrivate = Boolean(phoneNumber || occupation || currentResidence)

  return {
    id: person.id,
    fullName: person.full_name,
    otherNames: person.other_names?.trim() || null,
    isDeceased,
    isInLaw: Boolean(person.is_in_law),
    inLawLabel,
    birthDeathLabel,
    lunarDeathLabel,
    generationLabel,
    birthOrderLabel,
    parents,
    singleParentGender,
    spouses,
    childrenCount,
    note: person.note?.trim() || null,
    privateInfo: hasPrivate
      ? { phoneNumber, occupation, currentResidence }
      : null
  }
}
