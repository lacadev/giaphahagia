import { useMemo, useSyncExternalStore } from 'react'

import {
  back,
  forward,
  getLocationKey,
  navigate,
  subscribeLocation,
  toUpstreamPathname,
  triggerRefresh
} from '@/router/history'

export class NotFoundError extends Error {
  constructor() {
    super('NOT_FOUND')
    this.name = 'NotFoundError'
  }
}

export function useRouter() {
  return useMemo(
    () => ({
      push: (href: string, options?: { scroll?: boolean }) =>
        navigate(href, { replace: false, scroll: options?.scroll }),
      replace: (href: string, options?: { scroll?: boolean }) =>
        navigate(href, { replace: true, scroll: options?.scroll }),
      back,
      forward,
      refresh: () => triggerRefresh(),
      prefetch: () => {}
    }),
    []
  )
}

export function usePathname(): string {
  const key = useSyncExternalStore(
    subscribeLocation,
    getLocationKey,
    () => '/gia-pha/'
  )
  const qIndex = key.indexOf('?')
  const pathname = qIndex >= 0 ? key.slice(0, qIndex) : key
  return toUpstreamPathname(pathname)
}

export function useSearchParams(): URLSearchParams {
  const key = useSyncExternalStore(
    subscribeLocation,
    getLocationKey,
    () => '/gia-pha/'
  )
  return useMemo(() => {
    const qIndex = key.indexOf('?')
    const search = qIndex >= 0 ? key.slice(qIndex + 1) : ''
    return new URLSearchParams(search)
  }, [key])
}

export function redirect(href: string): never {
  navigate(href, { replace: true })
  throw new Error(`REDIRECT:${href}`)
}

export function notFound(): never {
  throw new NotFoundError()
}
