export type MapProvider = 'osm' | 'google'

export interface HallMapConfig {
  name: string
  address: string
  hours: string
  phone: string
  lat: number
  lng: number
}

export interface MapBootConfig {
  provider: MapProvider
  googleKey: string
  hall: HallMapConfig | null
}

export interface AppConfig {
  restUrl: string
  nonce: string
  ajaxUrl: string
  basePath: string
  homeUrl: string
  loginUrl: string
  logoutUrl: string
  registerUrl: string
  assetsUrl: string
  siteName: string
  contactEmail: string
  contactPhone: string
  isLoggedIn: boolean
  publicView: boolean
  locale: string
  version: string
  map: MapBootConfig
}

const DEFAULT_CONFIG: AppConfig = {
  restUrl: '/wp-json/giapha/v1/',
  nonce: '',
  ajaxUrl: '/wp-admin/admin-ajax.php',
  basePath: '/gia-pha',
  homeUrl: '/',
  loginUrl: '/wp-login.php',
  logoutUrl: '/wp-login.php?action=logout',
  registerUrl: '',
  assetsUrl: '/wp-content/themes/lacadev-client-child/dist/giapha/public/',
  siteName: 'Gia Phả',
  contactEmail: '',
  contactPhone: '',
  isLoggedIn: false,
  publicView: true,
  locale: 'vi',
  version: '0',
  map: {
    provider: 'osm',
    googleKey: '',
    hall: null
  }
}

let cachedConfig: AppConfig | null = null

export function getAppConfig(): AppConfig {
  if (cachedConfig) return cachedConfig

  if (typeof document !== 'undefined') {
    const root = document.getElementById('giapha-root')
    const raw = root?.getAttribute('data-config')
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<AppConfig>
        cachedConfig = { ...DEFAULT_CONFIG, ...parsed }
        return cachedConfig
      } catch {
        // Fallback to defaults if attribute is malformed
      }
    }
  }

  cachedConfig = { ...DEFAULT_CONFIG }
  return cachedConfig
}

/**
 * Gắn tham số `redirect_to` vào URL đăng nhập WordPress theo trang hiện tại.
 */
export function buildLoginUrl(
  targetUrl?: string,
  baseLoginUrl?: string
): string {
  const loginBase = baseLoginUrl ?? getAppConfig().loginUrl
  const redirectTarget =
    targetUrl ?? (typeof window !== 'undefined' ? window.location.href : '')
  if (!redirectTarget) return loginBase

  try {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost'
    const url = new URL(loginBase, origin)
    url.searchParams.set('redirect_to', redirectTarget)
    return /^https?:\/\//i.test(loginBase)
      ? url.toString()
      : `${url.pathname}${url.search}${url.hash}`
  } catch {
    const sep = loginBase.includes('?') ? '&' : '?'
    return `${loginBase}${sep}redirect_to=${encodeURIComponent(redirectTarget)}`
  }
}
