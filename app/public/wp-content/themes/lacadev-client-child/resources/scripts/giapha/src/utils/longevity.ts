import type { Person, Relationship } from '@/types'
import {
  buildLineagePath,
  getCurrentLunarYearVn,
  isEffectivelyDeceased,
  isSuspectOver105
} from '@/utils/completeness'
import {
  lunarAnniversaryInYear,
  lunarYearName,
  solarToLunar
} from '@/utils/lunarCalendar'

export const DEFAULT_LONGEVITY_MILESTONES = [70, 80, 90, 100]
export const DEFAULT_LONGEVITY_SENIOR_AGE = 70

export interface BirthLunarInfo {
  birthLunarYear: number
  birthLunarMonth: number | null
  birthLunarDay: number | null
  birthLunarLeap: boolean
  birthCanChi: string
  estimated: boolean
}

export interface LongevityEntry {
  person: Person
  lunarAge: number
  birthLunarYear: number
  birthCanChi: string
  birthLunarMonth: number | null
  birthLunarDay: number | null
  birthLunarLeap: boolean
  estimated: boolean
  branchId: string | null
  lineagePath: string
}

export interface LongevityReport {
  currentLunarYear: number
  currentYearCanChi: string
  currentYearLabel: string
  nextLunarYear: number
  nextYearCanChi: string
  nextYearLabel: string
  milestones: number[]
  seniorAge: number
  currentYearCelebrants: LongevityEntry[]
  nextYearCelebrants: LongevityEntry[]
  seniors: LongevityEntry[]
  excludedSuspectCount: number
}

export interface LongevityCalendarEvent {
  personId: string
  personName: string
  lunarAge: number
  lunarDay: number
  lunarMonth: number
  lunarLeap: boolean
  solarYear: number
  solarMonth: number
  solarDay: number
}

export interface LongevityOptions {
  currentLunarYear?: number
  milestones?: number[]
  seniorAge?: number
  relationships?: Relationship[]
  personBranches?: Record<string, string>
}

export function resolveBirthLunarInfo(person: Person): BirthLunarInfo | null {
  if (!person.birth_year) return null

  if (person.birth_month && person.birth_day) {
    const lunar = solarToLunar(
      person.birth_year,
      person.birth_month,
      person.birth_day
    )
    if (lunar) {
      return {
        birthLunarYear: lunar.year,
        birthLunarMonth: lunar.month,
        birthLunarDay: lunar.day,
        birthLunarLeap: lunar.leap,
        birthCanChi: lunarYearName(lunar.year),
        estimated: false
      }
    }
  }

  return {
    birthLunarYear: person.birth_year,
    birthLunarMonth: null,
    birthLunarDay: null,
    birthLunarLeap: false,
    birthCanChi: lunarYearName(person.birth_year),
    estimated: true
  }
}

/**
 * Tuổi âm (tuổi mụ) = năm âm lịch đích - năm âm lịch sinh + 1.
 */
export function calculateLunarAge(
  birthLunarYear: number,
  targetLunarYear: number
): number {
  return targetLunarYear - birthLunarYear + 1
}

export function formatLunarYearHeading(lunarYear: number): string {
  return `${lunarYearName(lunarYear)} (${lunarYear})`
}

function buildParentMap(
  persons: Person[],
  relationships: Relationship[]
): { personMap: Map<string, Person>; parentsOf: Map<string, string[]> } {
  const personMap = new Map<string, Person>()
  for (const p of persons) personMap.set(p.id, p)
  const parentsOf = new Map<string, string[]>()
  for (const rel of relationships) {
    if (rel.type === 'biological_child' || rel.type === 'adopted_child') {
      const arr = parentsOf.get(rel.person_b)
      if (!arr) {
        parentsOf.set(rel.person_b, [rel.person_a])
      } else if (!arr.includes(rel.person_a)) {
        arr.push(rel.person_a)
      }
    }
  }
  return { personMap, parentsOf }
}

export function computeLongevityReport(
  persons: Person[],
  options: LongevityOptions = {}
): LongevityReport {
  const currentLunarYear = options.currentLunarYear ?? getCurrentLunarYearVn()
  const nextLunarYear = currentLunarYear + 1
  const milestones =
    options.milestones && options.milestones.length > 0
      ? options.milestones
      : DEFAULT_LONGEVITY_MILESTONES
  const milestoneSet = new Set(milestones)
  const seniorAge = options.seniorAge ?? DEFAULT_LONGEVITY_SENIOR_AGE
  const personBranches = options.personBranches ?? {}
  const { personMap, parentsOf } = buildParentMap(
    persons,
    options.relationships ?? []
  )

  const currentYearCelebrants: LongevityEntry[] = []
  const nextYearCelebrants: LongevityEntry[] = []
  const seniors: LongevityEntry[] = []
  let excludedSuspectCount = 0

  for (const person of persons) {
    if (isEffectivelyDeceased(person)) continue
    if (!person.birth_year) continue

    if (isSuspectOver105(person, currentLunarYear)) {
      excludedSuspectCount += 1
      continue
    }

    const birthInfo = resolveBirthLunarInfo(person)
    if (!birthInfo) continue

    const ageThisYear = calculateLunarAge(
      birthInfo.birthLunarYear,
      currentLunarYear
    )
    const ageNextYear = calculateLunarAge(
      birthInfo.birthLunarYear,
      nextLunarYear
    )
    const lineagePath = buildLineagePath(person.id, personMap, parentsOf)
    const branchId = personBranches[person.id] ?? null

    const makeEntry = (lunarAge: number): LongevityEntry => ({
      person,
      lunarAge,
      birthLunarYear: birthInfo.birthLunarYear,
      birthCanChi: birthInfo.birthCanChi,
      birthLunarMonth: birthInfo.birthLunarMonth,
      birthLunarDay: birthInfo.birthLunarDay,
      birthLunarLeap: birthInfo.birthLunarLeap,
      estimated: birthInfo.estimated,
      branchId,
      lineagePath
    })

    if (milestoneSet.has(ageThisYear)) {
      currentYearCelebrants.push(makeEntry(ageThisYear))
    }
    if (milestoneSet.has(ageNextYear)) {
      nextYearCelebrants.push(makeEntry(ageNextYear))
    }
    if (ageThisYear >= seniorAge) {
      seniors.push(makeEntry(ageThisYear))
    }
  }

  const sortEntries = (a: LongevityEntry, b: LongevityEntry) => {
    if (b.lunarAge !== a.lunarAge) return b.lunarAge - a.lunarAge
    return a.person.full_name.localeCompare(b.person.full_name, 'vi')
  }

  currentYearCelebrants.sort(sortEntries)
  nextYearCelebrants.sort(sortEntries)
  seniors.sort(sortEntries)

  return {
    currentLunarYear,
    currentYearCanChi: lunarYearName(currentLunarYear),
    currentYearLabel: formatLunarYearHeading(currentLunarYear),
    nextLunarYear,
    nextYearCanChi: lunarYearName(nextLunarYear),
    nextYearLabel: formatLunarYearHeading(nextLunarYear),
    milestones,
    seniorAge,
    currentYearCelebrants,
    nextYearCelebrants,
    seniors,
    excludedSuspectCount
  }
}

/**
 * Sự kiện "Mừng thọ" cho trang Lịch/Sự kiện: chỉ tính người còn sống tròn mốc
 * trong năm âm lịch đích và có đủ ngày tháng sinh âm lịch.
 */
export function buildLongevityEventsForLunarYear(
  persons: Person[],
  targetLunarYear: number,
  milestones: number[] = DEFAULT_LONGEVITY_MILESTONES,
  currentLunarYear: number = getCurrentLunarYearVn()
): LongevityCalendarEvent[] {
  const milestoneSet = new Set(milestones)
  const events: LongevityCalendarEvent[] = []

  for (const person of persons) {
    if (isEffectivelyDeceased(person)) continue
    if (!person.birth_year) continue
    if (isSuspectOver105(person, currentLunarYear)) continue

    const birthInfo = resolveBirthLunarInfo(person)
    if (
      !birthInfo ||
      birthInfo.birthLunarMonth === null ||
      birthInfo.birthLunarDay === null
    ) {
      continue
    }

    const lunarAge = calculateLunarAge(
      birthInfo.birthLunarYear,
      targetLunarYear
    )
    if (!milestoneSet.has(lunarAge)) continue

    const observed = lunarAnniversaryInYear(
      targetLunarYear,
      birthInfo.birthLunarMonth,
      birthInfo.birthLunarDay,
      birthInfo.birthLunarLeap
    )
    if (!observed) continue

    events.push({
      personId: person.id,
      personName: person.full_name,
      lunarAge,
      lunarDay: birthInfo.birthLunarDay,
      lunarMonth: birthInfo.birthLunarMonth,
      lunarLeap: birthInfo.birthLunarLeap,
      solarYear: observed.year,
      solarMonth: observed.month,
      solarDay: observed.day
    })
  }

  events.sort((a, b) => {
    const da = a.solarYear * 10000 + a.solarMonth * 100 + a.solarDay
    const db = b.solarYear * 10000 + b.solarMonth * 100 + b.solarDay
    if (da !== db) return da - db
    return a.personName.localeCompare(b.personName, 'vi')
  })

  return events
}
