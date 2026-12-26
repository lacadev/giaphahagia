import { describe, expect, it } from 'bun:test'

import { canChiHour, formatTimeWithCanChi } from './canChiHour'

describe('canChiHour', () => {
  it('maps boundary times across all 12 Vietnamese earthly branches', () => {
    expect(canChiHour('23:00')).toEqual({
      hhmm: '23:00',
      branch: 'Tý',
      label: 'giờ Tý'
    })
    expect(canChiHour('00:59')).toEqual({
      hhmm: '00:59',
      branch: 'Tý',
      label: 'giờ Tý'
    })
    expect(canChiHour('01:00')).toEqual({
      hhmm: '01:00',
      branch: 'Sửu',
      label: 'giờ Sửu'
    })
    expect(canChiHour('02:59')?.branch).toBe('Sửu')
    expect(canChiHour('05:30')?.branch).toBe('Mão')
    expect(canChiHour('12:00')?.branch).toBe('Ngọ')
    expect(canChiHour('14:30')).toEqual({
      hhmm: '14:30',
      branch: 'Mùi',
      label: 'giờ Mùi'
    })
    expect(canChiHour('22:59')).toEqual({
      hhmm: '22:59',
      branch: 'Hợi',
      label: 'giờ Hợi'
    })
  })

  it('supports HH:MM:SS and formats human readable string', () => {
    expect(formatTimeWithCanChi('14:30:00')).toBe('14:30 · giờ Mùi')
    expect(formatTimeWithCanChi('06:05')).toBe('06:05 · giờ Mão')
  })

  it('returns null for empty or invalid values', () => {
    expect(canChiHour(null)).toBeNull()
    expect(canChiHour('')).toBeNull()
    expect(canChiHour('25:00')).toBeNull()
    expect(canChiHour('abc')).toBeNull()
  })
})
