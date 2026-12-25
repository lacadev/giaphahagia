import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react'

import { navigate, resolveHref } from '@/router/history'

export interface LinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string | { pathname?: string; query?: Record<string, string> }
  replace?: boolean
  scroll?: boolean
  prefetch?: boolean
  children?: ReactNode
}

function normalizeHrefProp(href: LinkProps['href']): string {
  if (typeof href === 'string') return href
  const path = href.pathname ?? '/dashboard'
  if (!href.query) return path
  const qs = new URLSearchParams(href.query).toString()
  return qs ? `${path}?${qs}` : path
}

export default function Link({
  href,
  replace,
  scroll,
  prefetch: _prefetch,
  onClick,
  target,
  download,
  children,
  ...rest
}: LinkProps) {
  const rawHref = normalizeHrefProp(href)
  const resolved = resolveHref(rawHref)

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      target ||
      download ||
      resolved.kind === 'external'
    ) {
      return
    }
    event.preventDefault()
    navigate(rawHref, { replace, scroll })
  }

  return (
    <a
      href={resolved.url}
      target={target}
      download={download}
      onClick={handleClick}
      {...rest}>
      {children}
    </a>
  )
}
