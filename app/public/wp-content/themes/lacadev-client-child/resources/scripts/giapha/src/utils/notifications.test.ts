import { describe, expect, test } from '@jest/globals'

import {
  formatNotificationBadge,
  formatRelativeTime,
  parseModerationTabParam,
  toSpaNotificationHref
} from '@/utils/notifications'

describe('notifications helpers (GP-23)', () => {
  test('formatNotificationBadge xử lý 0, số thường, 99 và >99 thành 99+', () => {
    expect(formatNotificationBadge(0)).toBe('')
    expect(formatNotificationBadge(-3)).toBe('')
    expect(formatNotificationBadge(1)).toBe('1')
    expect(formatNotificationBadge(42)).toBe('42')
    expect(formatNotificationBadge(99)).toBe('99')
    expect(formatNotificationBadge(100)).toBe('99+')
    expect(formatNotificationBadge(250)).toBe('99+')
  })

  test('toSpaNotificationHref chuẩn hoá URL tuyệt đối về route nội bộ SPA kèm query', () => {
    expect(
      toSpaNotificationHref(
        'http://giaphahagia.local/gia-pha/dashboard/cho-duyet?tab=photos'
      )
    ).toBe('/dashboard/cho-duyet?tab=photos')
    expect(
      toSpaNotificationHref('https://example.com/gia-pha/dashboard/users')
    ).toBe('/dashboard/users')
    expect(toSpaNotificationHref('/gia-pha/cho-duyet?tab=edit_person')).toBe(
      '/dashboard/cho-duyet?tab=edit_person'
    )
    expect(toSpaNotificationHref('')).toBe('/dashboard/cho-duyet')
  })

  test('parseModerationTabParam chỉ chấp nhận 3 tab hợp lệ', () => {
    expect(parseModerationTabParam('new_person')).toBe('new_person')
    expect(parseModerationTabParam('edit_person')).toBe('edit_person')
    expect(parseModerationTabParam('photos')).toBe('photos')
    expect(parseModerationTabParam('invalid')).toBeNull()
    expect(parseModerationTabParam(null)).toBeNull()
    expect(parseModerationTabParam('')).toBeNull()
  })

  test('formatRelativeTime trả chuỗi hợp lệ từ Intl.RelativeTimeFormat', () => {
    const now = Date.UTC(2026, 11, 30, 10, 0, 0)
    const fiveMinsAgo = new Date(now - 5 * 60 * 1000).toISOString()
    const resVi = formatRelativeTime(fiveMinsAgo, 'vi', now)
    const resEn = formatRelativeTime(fiveMinsAgo, 'en', now)
    expect(resVi).toContain('5')
    expect(resEn).toContain('5')
    expect(formatRelativeTime('not-a-date', 'vi', now)).toBe('')
  })
})
