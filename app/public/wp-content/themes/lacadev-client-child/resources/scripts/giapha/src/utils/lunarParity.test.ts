import { describe, expect, test } from 'bun:test'

import fixture from './__fixtures__/lunar-php.json'
import {
  lunarAnniversaryInYear,
  lunarYearName,
  solarToLunar
} from './lunarCalendar'

describe('PHP <-> TypeScript lunar calendar parity', () => {
  test('solarToLunar matches PHP across >= 500 samples including all of 2025-2027', () => {
    expect(fixture.solarToLunar.length).toBeGreaterThanOrEqual(500)
    const mismatches: Array<{
      solar: number[]
      php: unknown
      ts: unknown
    }> = []

    for (const sample of fixture.solarToLunar) {
      const [y, m, d] = sample.solar
      const ts = solarToLunar(y, m, d)
      if (JSON.stringify(ts) !== JSON.stringify(sample.lunar)) {
        mismatches.push({ solar: sample.solar, php: sample.lunar, ts })
      }
    }

    expect(mismatches).toEqual([])
  })

  test('lunarAnniversaryInYear matches PHP across >= 200 samples (leap months + day 30)', () => {
    expect(fixture.lunarAnniversaryInYear.length).toBeGreaterThanOrEqual(200)
    const mismatches: Array<{
      input: unknown
      php: unknown
      ts: unknown
    }> = []

    for (const sample of fixture.lunarAnniversaryInYear) {
      const [ly, lm, ld, leap] = sample.input as [
        number,
        number,
        number,
        boolean
      ]
      const ts = lunarAnniversaryInYear(ly, lm, ld, leap)
      if (JSON.stringify(ts) !== JSON.stringify(sample.solar)) {
        mismatches.push({ input: sample.input, php: sample.solar, ts })
      }
    }

    expect(mismatches).toEqual([])
  })

  test('lunarYearName (Can Chi) matches PHP across 1900-2100', () => {
    for (const sample of fixture.lunarYearName) {
      expect(lunarYearName(sample.year)).toBe(sample.name)
    }
  })

  test('user example: death on 12/10/2025 solar — 49d/100d and 2026 Giỗ đầu match between PHP and TS', () => {
    const tsDeathLunar = solarToLunar(2025, 10, 12)!
    expect(tsDeathLunar).toEqual(fixture.userExample.deathLunar)

    // 49 ngày (+48 ngày từ 12/10/2025) = 29/11/2025; 100 ngày (+99 ngày) = 19/01/2026
    const items2025 = fixture.userExample.year2025
    const items2026 = fixture.userExample.year2026

    expect(
      items2025.some((i) => i.type === 'day49' && i.solar_date === '2025-11-29')
    ).toBe(true)
    expect(items2025.some((i) => i.type === 'gio_dau')).toBe(false)

    // 100 ngày từ 12/10/2025 (+99 ngày) rơi sang 19/01/2026!
    expect(
      items2026.some(
        (i) => i.type === 'day100' && i.solar_date === '2026-01-19'
      )
    ).toBe(true)

    const tsGioDau2026 = lunarAnniversaryInYear(
      tsDeathLunar.year + 1,
      tsDeathLunar.month,
      tsDeathLunar.day,
      tsDeathLunar.leap
    )!
    const gioDauIso = `${tsGioDau2026.year}-${String(
      tsGioDau2026.month
    ).padStart(2, '0')}-${String(tsGioDau2026.day).padStart(2, '0')}`
    const phpGioDau = items2026.find((i) => i.type === 'gio_dau')
    expect(phpGioDau).toBeDefined()
    expect(phpGioDau?.solar_date).toBe(gioDauIso)
    expect(phpGioDau?.lunar_day).toBe(tsDeathLunar.day)
    expect(phpGioDau?.lunar_month).toBe(tsDeathLunar.month)
    expect(phpGioDau?.lunar_year).toBe(tsDeathLunar.year + 1)
  })
})
