import { describe, expect, test } from 'bun:test'

import type { Person } from '@/types'
import {
  buildLongevityEventsForLunarYear,
  calculateLunarAge,
  computeLongevityReport,
  resolveBirthLunarInfo
} from '@/utils/longevity'

function makePerson(overrides: Partial<Person> & { id: string }): Person {
  return {
    full_name: overrides.id,
    gender: 'male',
    birth_year: 1947,
    birth_month: null,
    birth_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    avatar_url: null,
    note: null,
    is_deceased: false,
    status_confirmed: true,
    is_in_law: false,
    birth_order: null,
    generation: 13,
    other_names: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

describe('longevity calculations', () => {
  test('handles lunar age accurately around Tet (before vs after Lunar New Year)', () => {
    // Tết Đinh Hợi 1947 rơi vào ngày 22/01/1947 dương lịch.
    // Sinh 15/01/1947 (trước Tết) -> năm âm lịch 1946 (Bính Tuất) -> năm 2026 tròn 81 tuổi âm.
    // Sinh 01/03/1947 (sau Tết) -> năm âm lịch 1947 (Đinh Hợi) -> năm 2026 tròn 80 tuổi âm.
    const beforeTet = makePerson({
      id: 'before_tet',
      full_name: 'Cụ Trước Tết',
      birth_year: 1947,
      birth_month: 1,
      birth_day: 15
    })
    const afterTet = makePerson({
      id: 'after_tet',
      full_name: 'Cụ Sau Tết',
      birth_year: 1947,
      birth_month: 3,
      birth_day: 1
    })

    const infoBefore = resolveBirthLunarInfo(beforeTet)
    const infoAfter = resolveBirthLunarInfo(afterTet)

    expect(infoBefore?.birthLunarYear).toBe(1946)
    expect(infoBefore?.birthCanChi).toBe('Bính Tuất')
    expect(infoBefore?.estimated).toBe(false)
    expect(calculateLunarAge(infoBefore!.birthLunarYear, 2026)).toBe(81)

    expect(infoAfter?.birthLunarYear).toBe(1947)
    expect(infoAfter?.birthCanChi).toBe('Đinh Hợi')
    expect(infoAfter?.estimated).toBe(false)
    expect(calculateLunarAge(infoAfter!.birthLunarYear, 2026)).toBe(80)
  })

  test('marks year-only birth date as estimated and computes current/next year celebrants', () => {
    const yearOnly80 = makePerson({
      id: 'y80',
      full_name: 'Cụ Sinh 1947',
      birth_year: 1947
    })
    const nextYear70 = makePerson({
      id: 'y70_next',
      full_name: 'Ông Sinh 1958',
      birth_year: 1958
    })
    const deceased80 = makePerson({
      id: 'dead',
      full_name: 'Cụ Đã Mất',
      birth_year: 1947,
      is_deceased: true
    })
    const suspect110 = makePerson({
      id: 'suspect',
      full_name: 'Cụ Nghi Sai Tuổi',
      birth_year: 1917,
      status_confirmed: false
    })
    const confirmed106 = makePerson({
      id: 'real106',
      full_name: 'Cụ 106 Đã Xác Nhận',
      birth_year: 1921,
      status_confirmed: true
    })

    const report = computeLongevityReport(
      [yearOnly80, nextYear70, deceased80, suspect110, confirmed106],
      { currentLunarYear: 2026 }
    )

    expect(report.currentYearLabel).toBe('Bính Ngọ (2026)')
    expect(report.nextYearLabel).toBe('Đinh Mùi (2027)')
    expect(report.currentYearCelebrants.map((e) => e.person.id)).toEqual([
      'y80'
    ])
    expect(report.currentYearCelebrants[0].lunarAge).toBe(80)
    expect(report.currentYearCelebrants[0].estimated).toBe(true)
    expect(report.nextYearCelebrants.map((e) => e.person.id)).toEqual([
      'y70_next'
    ])
    expect(report.nextYearCelebrants[0].lunarAge).toBe(70)
    // suspect110 bị loại khỏi seniors, còn confirmed106 (106) và yearOnly80 (80)
    expect(report.excludedSuspectCount).toBe(1)
    expect(report.seniors.map((e) => e.person.id)).toEqual(['real106', 'y80'])
  })

  test('buildLongevityEventsForLunarYear returns only celebrants with known solar birth day/month', () => {
    const withFullDate = makePerson({
      id: 'full',
      full_name: 'Cụ Có Ngày Sinh',
      birth_year: 1947,
      birth_month: 5,
      birth_day: 20
    })
    const yearOnly = makePerson({
      id: 'year_only',
      full_name: 'Cụ Chỉ Có Năm',
      birth_year: 1947
    })

    const events = buildLongevityEventsForLunarYear(
      [withFullDate, yearOnly],
      2026,
      [70, 80, 90, 100],
      2026
    )

    expect(events).toHaveLength(1)
    expect(events[0].personId).toBe('full')
    expect(events[0].lunarAge).toBe(80)
    expect(events[0].solarYear).toBe(2026)
  })
})
