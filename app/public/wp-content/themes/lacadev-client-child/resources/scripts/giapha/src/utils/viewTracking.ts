import { __, _n, sprintf } from '@wordpress/i18n'

import { getAppConfig } from '@/lib/config'

export type ViewObjectType = 'site' | 'album' | 'person'

export interface ViewCountResult {
  total: number
  today: number
  counted?: boolean
}

export interface DailyViewPoint {
  date: string
  views: number
}

export interface TopAlbumViewItem {
  id: string
  title: string
  views: number
}

export interface TopPersonViewItem {
  id: string
  full_name: string
  generation: number | null
  views: number
}

export interface ViewsSummaryResponse {
  site: {
    total: number
    today: number
    last30: DailyViewPoint[]
  }
  topAlbums: TopAlbumViewItem[]
  topPersons: TopPersonViewItem[]
}

const STORAGE_PREFIX = 'gp_view_'
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Trả về ngày hiện tại dạng YYYY-MM-DD theo múi giờ cục bộ của thiết bị.
 */
export function localDateKey(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function viewStorageKey(
  type: ViewObjectType,
  id = '',
  dateStr: string = localDateKey()
): string {
  const cleanId = type === 'site' ? '' : id
  return `${STORAGE_PREFIX}${type}_${cleanId}_${dateStr}`
}

/**
 * Dọn các khoá gp_view_* cũ hơn 2 ngày trong localStorage (bỏ qua mọi lỗi storage).
 */
export function cleanupOldViewKeys(
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | null,
  now: Date = new Date()
): void {
  if (!storage) return
  try {
    const todayMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime()
    const cutoff = todayMidnight - 2 * DAY_MS
    const toRemove: string[] = []
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (!k || !k.startsWith(STORAGE_PREFIX)) continue
      const m = k.match(/_(\d{4})-(\d{2})-(\d{2})$/)
      if (!m) {
        toRemove.push(k)
        continue
      }
      const dt = new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3])
      ).getTime()
      if (Number.isNaN(dt) || dt < cutoff) {
        toRemove.push(k)
      }
    }
    for (const k of toRemove) {
      storage.removeItem(k)
    }
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage (Safari Private Mode...).
  }
}

export function formatViewCount(count: number): string {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0))
  return sprintf(
    /* translators: %s: số lượt xem đã định dạng */
    _n('%s lượt xem', '%s lượt xem', n, 'laca'),
    n.toLocaleString('vi-VN')
  )
}

function getStorageSafe(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

async function fetchViewsJson<T>(
  url: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<T | null> {
  const { nonce } = getAppConfig()

  const doFetch = async (includeNonce: boolean): Promise<Response> => {
    const headers: Record<string, string> = {}
    if (includeNonce && nonce) {
      headers['X-WP-Nonce'] = nonce
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    return fetch(url, {
      method,
      headers,
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  }

  try {
    let res = await doFetch(Boolean(nonce))
    if (res.status === 403 && nonce) {
      // Trang có thể mang nonce cũ từ cache → thử lại không kèm nonce để khách vẫn xem/đếm được.
      res = await doFetch(false)
    }
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

/**
 * Ghi nhận lượt xem (tối đa 1 lần/máy/ngày) cho site, album hoặc person.
 * - Đã có khoá hôm nay trong localStorage → không POST, chỉ gọi GET lấy số hiện tại.
 * - Chưa có khoá (hoặc localStorage lỗi) → gọi POST; server vẫn tự chặn trùng theo IP+UA+ngày.
 * - Mọi lỗi mạng đều trả về null, không văng lỗi ra giao diện.
 */
export async function trackView(
  type: ViewObjectType,
  id = '',
  now: Date = new Date()
): Promise<ViewCountResult | null> {
  const cleanId = type === 'site' ? '' : id.trim()
  if (type !== 'site' && !cleanId) {
    return null
  }

  const storage = getStorageSafe()
  cleanupOldViewKeys(storage, now)

  const key = viewStorageKey(type, cleanId, localDateKey(now))
  let alreadyRecorded = false
  if (storage) {
    try {
      alreadyRecorded = storage.getItem(key) === '1'
    } catch {
      alreadyRecorded = false
    }
  }

  const cleanRest = getAppConfig().restUrl.replace(/\/+$/, '')

  if (alreadyRecorded) {
    const getUrl =
      type === 'site'
        ? `${cleanRest}/views/site`
        : `${cleanRest}/views/${type}/${encodeURIComponent(cleanId)}`
    return fetchViewsJson<ViewCountResult>(getUrl, 'GET')
  }

  const result = await fetchViewsJson<ViewCountResult>(
    `${cleanRest}/views`,
    'POST',
    { type, id: cleanId }
  )
  if (result && storage) {
    try {
      storage.setItem(key, '1')
    } catch {
      // Bỏ qua khi quota đầy hoặc chế độ riêng tư.
    }
  }
  return result
}

let siteViewPromise: Promise<ViewCountResult | null> | null = null

/**
 * Đảm bảo lượt xem `site` chỉ chạy đúng 1 lần trong vòng đời SPA tải trang.
 */
export function trackSiteViewOnce(): Promise<ViewCountResult | null> {
  if (!siteViewPromise) {
    siteViewPromise = trackView('site', '')
  }
  return siteViewPromise
}

export async function fetchViewsSummary(): Promise<ViewsSummaryResponse> {
  const cleanRest = getAppConfig().restUrl.replace(/\/+$/, '')
  const data = await fetchViewsJson<ViewsSummaryResponse>(
    `${cleanRest}/views/summary`,
    'GET'
  )
  if (!data || !data.site) {
    throw new Error(__('Không thể tải thống kê lượt xem.', 'laca'))
  }
  return data
}
