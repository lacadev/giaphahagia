import { describe, expect, test } from 'bun:test'

import { isPureRankSpouseNote, spouseRoleLabel } from './spouseLabel'

describe('spouseLabel', () => {
  test('identifies pure rank notes vs semantic notes', () => {
    expect(isPureRankSpouseNote('Vợ cả')).toBe(true)
    expect(isPureRankSpouseNote('Vợ hai')).toBe(true)
    expect(isPureRankSpouseNote('Vợ kế')).toBe(true)
    expect(isPureRankSpouseNote('vợ 2')).toBe(true)
    expect(isPureRankSpouseNote('Vợ thứ 3')).toBe(true)
    expect(isPureRankSpouseNote('Chồng')).toBe(true)
    expect(isPureRankSpouseNote('Vợ')).toBe(true)

    expect(isPureRankSpouseNote('')).toBe(false)
    expect(isPureRankSpouseNote(null)).toBe(false)
    expect(isPureRankSpouseNote('Chồng trước')).toBe(false)
    expect(isPureRankSpouseNote('Đã ly hôn')).toBe(false)
    expect(isPureRankSpouseNote('Vợ sau khi goá')).toBe(false)
    expect(isPureRankSpouseNote('Vợ cả (đã mất)')).toBe(false)
  })

  test('single spouse ignores pure rank note like "Vợ cả" and shows "Vợ"/"Chồng"', () => {
    expect(
      spouseRoleLabel({
        note: 'Vợ cả',
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Vợ')

    expect(
      spouseRoleLabel({
        note: 'Vợ kế',
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Vợ')

    expect(
      spouseRoleLabel({
        note: 'vợ 2',
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Vợ')

    expect(
      spouseRoleLabel({
        note: 'Vợ cả',
        spouseGender: 'male',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Chồng')

    expect(
      spouseRoleLabel({
        note: 'Chồng',
        spouseGender: 'male',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Chồng')

    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'other',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Vợ/Chồng')
  })

  test('non-rank descriptive notes are always preserved verbatim', () => {
    expect(
      spouseRoleLabel({
        note: 'Chồng trước',
        spouseGender: 'male',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Chồng trước')

    expect(
      spouseRoleLabel({
        note: 'Đã ly hôn',
        spouseGender: 'female',
        spouseCount: 1,
        orderIndex: 0
      })
    ).toBe('Đã ly hôn')

    expect(
      spouseRoleLabel({
        note: 'Vợ sau khi goá',
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 1
      })
    ).toBe('Vợ sau khi goá')
  })

  test('two or more spouses use ordinal ranks and preserve explicit Vợ hai/Vợ ba', () => {
    // Empty notes default to Vợ cả / Vợ kế
    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 0
      })
    ).toBe('Vợ cả')
    expect(
      spouseRoleLabel({
        note: '',
        spouseGender: 'female',
        spouseCount: 2,
        orderIndex: 1
      })
    ).toBe('Vợ kế')

    // Explicit Vợ hai / Vợ ba kept
    expect(
      spouseRoleLabel({
        note: 'Vợ hai',
        spouseGender: 'female',
        spouseCount: 3,
        orderIndex: 1
      })
    ).toBe('Vợ hai')
    expect(
      spouseRoleLabel({
        note: 'Vợ ba',
        spouseGender: 'female',
        spouseCount: 3,
        orderIndex: 2
      })
    ).toBe('Vợ ba')

    // Multiple husbands with mismatched wife note on marriage row fall back to Chồng 1 / Chồng 2
    expect(
      spouseRoleLabel({
        note: 'Vợ cả',
        spouseGender: 'male',
        spouseCount: 2,
        orderIndex: 0
      })
    ).toBe('Chồng 1')
    expect(
      spouseRoleLabel({
        note: null,
        spouseGender: 'male',
        spouseCount: 2,
        orderIndex: 1
      })
    ).toBe('Chồng 2')
  })
})
