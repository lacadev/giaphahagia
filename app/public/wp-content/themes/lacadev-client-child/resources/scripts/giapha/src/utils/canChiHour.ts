import { __, sprintf } from '@wordpress/i18n'

/**
 * Chuyển giờ 24h (HH:MM) sang tên giờ Địa Chi Việt Nam (GP-08 P8).
 * Khớp 1-1 với PHP `App\GiaPha\Services\CanChiHour::fromTime()`.
 */

const BRANCHES = [
  'Tý', // 23:00 - 00:59
  'Sửu', // 01:00 - 02:59
  'Dần', // 03:00 - 04:59
  'Mão', // 05:00 - 06:59
  'Thìn', // 07:00 - 08:59
  'Tỵ', // 09:00 - 10:59
  'Ngọ', // 11:00 - 12:59
  'Mùi', // 13:00 - 14:59
  'Thân', // 15:00 - 16:59
  'Dậu', // 17:00 - 18:59
  'Tuất', // 19:00 - 20:59
  'Hợi' // 21:00 - 22:59
] as const

export type CanChiBranch = (typeof BRANCHES)[number]

export interface CanChiHourResult {
  hhmm: string
  branch: CanChiBranch
  label: string
}

export function canChiHour(time?: string | null): CanChiHourResult | null {
  if (!time || typeof time !== 'string') return null
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(time.trim())
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2])
  const idx = Math.floor(((hour + 1) % 24) / 2)
  const branch = BRANCHES[idx] ?? 'Tý'
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )}`

  return {
    hhmm,
    branch,
    /* translators: %s: tên Địa Chi của giờ (Tý, Sửu, Dần…) */
    label: sprintf(__('giờ %s', 'laca'), branch)
  }
}

export function formatTimeWithCanChi(time?: string | null): string | null {
  const info = canChiHour(time)
  if (!info) return null
  return `${info.hhmm} · ${info.label}`
}
