export type ModerationTabKey = 'new_person' | 'edit_person' | 'photos'

export function formatNotificationBadge(total: number): string {
  const n = Number.isFinite(total) ? Math.floor(total) : 0
  if (n <= 0) return ''
  return n > 99 ? '99+' : String(n)
}

export function formatRelativeTime(
  isoString: string,
  locale = 'vi',
  nowMs: number = Date.now()
): string {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''

  const diffSec = Math.round((date.getTime() - nowMs) / 1000)
  const absSec = Math.abs(diffSec)
  const safeLocale = (locale || 'vi').replace('_', '-')

  if (
    typeof Intl !== 'undefined' &&
    typeof Intl.RelativeTimeFormat === 'function'
  ) {
    try {
      const rtf = new Intl.RelativeTimeFormat(safeLocale, { numeric: 'auto' })
      if (absSec < 60) return rtf.format(diffSec, 'second')
      const diffMin = Math.round(diffSec / 60)
      if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute')
      const diffHour = Math.round(diffMin / 60)
      if (Math.abs(diffHour) < 24) return rtf.format(diffHour, 'hour')
      const diffDay = Math.round(diffHour / 24)
      if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day')
      const diffMonth = Math.round(diffDay / 30)
      if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month')
      return rtf.format(Math.round(diffDay / 365), 'year')
    } catch {
      // Fallback below
    }
  }

  try {
    return date.toLocaleString(safeLocale)
  } catch {
    return date.toISOString()
  }
}

/**
 * Chuyển URL đầy đủ (vd https://site/gia-pha/dashboard/cho-duyet?tab=photos)
 * thành đường dẫn nội bộ SPA (/dashboard/cho-duyet?tab=photos) để dùng <Link> không reload.
 */
export function toSpaNotificationHref(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim()
  if (!trimmed) return '/dashboard/cho-duyet'

  try {
    const parsed = new URL(trimmed, 'http://localhost')
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/'
    const search = parsed.search || ''
    const baseMatch = /^\/gia-pha(\/.*)?$/.exec(pathname)
    if (baseMatch) {
      const tail = baseMatch[1] || '/'
      if (tail === '/') return `/dashboard${search}`
      if (tail.startsWith('/dashboard')) return `${tail}${search}`
      return `/dashboard${tail}${search}`
    }
    if (pathname.startsWith('/dashboard')) {
      return `${pathname}${search}`
    }
  } catch {
    // Fallback below
  }

  return '/dashboard/cho-duyet'
}

export function parseModerationTabParam(
  raw: string | null | undefined
): ModerationTabKey | null {
  if (raw === 'new_person' || raw === 'edit_person' || raw === 'photos') {
    return raw
  }
  return null
}

export function dispatchNotificationsRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gp:notifications-refresh'))
  }
}
