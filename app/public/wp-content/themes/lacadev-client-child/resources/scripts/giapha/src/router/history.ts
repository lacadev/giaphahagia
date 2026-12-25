import { getAppConfig } from '@/lib/config'

export interface NavigateOptions {
  replace?: boolean
  scroll?: boolean
}

export interface ResolvedHref {
  kind: 'app' | 'external'
  url: string
}

const listeners = new Set<() => void>()
const refreshHandlers = new Set<() => Promise<void> | void>()
let popstateBound = false

function notify() {
  listeners.forEach((listener) => listener())
}

function ensurePopstateListener() {
  if (popstateBound || typeof window === 'undefined') return
  popstateBound = true
  window.addEventListener('popstate', () => {
    notify()
    focusMainLandmark()
  })
}

export function getBasePath(): string {
  const raw = getAppConfig().basePath || '/gia-pha'
  const clean = '/' + raw.replace(/^\/+|\/+$/g, '')
  return clean === '/' ? '/gia-pha' : clean
}

function splitUrlParts(href: string): { path: string; suffix: string } {
  const qIndex = href.indexOf('?')
  const hIndex = href.indexOf('#')
  let cut = -1
  if (qIndex >= 0 && hIndex >= 0) cut = Math.min(qIndex, hIndex)
  else if (qIndex >= 0) cut = qIndex
  else if (hIndex >= 0) cut = hIndex

  if (cut === -1) return { path: href, suffix: '' }
  return { path: href.slice(0, cut), suffix: href.slice(cut) }
}

function buildLoginRedirectUrl(): string {
  const { loginUrl } = getAppConfig()
  try {
    const url = new URL(loginUrl, window.location.origin)
    url.searchParams.set('redirect_to', window.location.href)
    return url.toString()
  } catch {
    return loginUrl
  }
}

/**
 * Map upstream Next.js hrefs (/dashboard, /dashboard/members, /about, /login, /)
 * to real WordPress URLs under basePath (/gia-pha/...).
 */
export function resolveHref(href: string): ResolvedHref {
  const sanitized = href.replace(/^[\u0000-\u0020]+/, '')
  if (/^(javascript|data|vbscript):/i.test(sanitized)) {
    return { kind: 'external', url: '#' }
  }

  if (
    /^(https?:|mailto:|tel:)/i.test(sanitized) ||
    sanitized.startsWith('//') ||
    sanitized.startsWith('#')
  ) {
    return { kind: 'external', url: sanitized }
  }

  const { path, suffix } = splitUrlParts(sanitized)
  const normalized = path.replace(/\/+$/, '') || '/'
  const basePath = getBasePath()

  if (normalized === '/login') {
    return { kind: 'external', url: buildLoginRedirectUrl() }
  }

  if (normalized === '/') {
    return { kind: 'external', url: getAppConfig().homeUrl }
  }

  if (normalized === '/dashboard') {
    return { kind: 'app', url: `${basePath}/${suffix}` }
  }

  if (normalized.startsWith('/dashboard/')) {
    const rest = normalized.slice('/dashboard'.length)
    return { kind: 'app', url: `${basePath}${rest}${suffix}` }
  }

  if (normalized === '/about') {
    return { kind: 'app', url: `${basePath}/about${suffix}` }
  }

  if (normalized === basePath || normalized.startsWith(`${basePath}/`)) {
    const tail =
      normalized === basePath ? '/' : normalized.slice(basePath.length)
    return { kind: 'app', url: `${basePath}${tail}${suffix}` }
  }

  const cleanSub = normalized.startsWith('/') ? normalized : `/${normalized}`
  return { kind: 'app', url: `${basePath}${cleanSub}${suffix}` }
}

/**
 * Convert real browser pathname (/gia-pha/members/123) back to upstream-style
 * pathname (/dashboard/members/123) so copied components work unchanged.
 */
export function toUpstreamPathname(browserPathname: string): string {
  const basePath = getBasePath()
  let relative = browserPathname
  if (relative === basePath || relative === `${basePath}/`) {
    return '/dashboard'
  }
  if (relative.startsWith(`${basePath}/`)) {
    relative = relative.slice(basePath.length)
  }
  const clean = relative.replace(/\/+$/, '') || '/'
  if (clean === '/') return '/dashboard'
  if (clean === '/about') return '/about'
  if (clean.startsWith('/dashboard')) return clean
  return `/dashboard${clean}`
}

export function focusMainLandmark() {
  if (typeof document === 'undefined') return
  window.requestAnimationFrame(() => {
    const main = document.querySelector<HTMLElement>('main')
    if (!main) return
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1')
    }
    main.focus({ preventScroll: true })
  })
}

export function navigate(href: string, options: NavigateOptions = {}) {
  if (typeof window === 'undefined') return
  const resolved = resolveHref(href)

  if (resolved.kind === 'external') {
    if (resolved.url === '#') return
    if (options.replace) {
      window.location.replace(resolved.url)
    } else {
      window.location.assign(resolved.url)
    }
    return
  }

  const current =
    window.location.pathname + window.location.search + window.location.hash
  if (resolved.url !== current) {
    if (options.replace) {
      window.history.replaceState(null, '', resolved.url)
    } else {
      window.history.pushState(null, '', resolved.url)
    }
    notify()
  }

  if (options.scroll !== false) {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }
  focusMainLandmark()
}

export function back() {
  if (typeof window === 'undefined') return
  window.history.back()
}

export function forward() {
  if (typeof window === 'undefined') return
  window.history.forward()
}

export function subscribeLocation(listener: () => void): () => void {
  ensurePopstateListener()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getLocationKey(): string {
  if (typeof window === 'undefined') return '/gia-pha/'
  return window.location.pathname + window.location.search
}

export function registerRefreshHandler(
  handler: () => Promise<void> | void
): () => void {
  refreshHandlers.add(handler)
  return () => {
    refreshHandlers.delete(handler)
  }
}

export function triggerRefresh(): void {
  refreshHandlers.forEach((fn) => {
    void fn()
  })
}
