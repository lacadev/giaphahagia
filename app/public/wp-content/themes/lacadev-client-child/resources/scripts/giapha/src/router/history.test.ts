import { describe, expect, it } from 'bun:test'

import { resolveHref, toUpstreamPathname } from './history'

describe('resolveHref', () => {
  it('maps dashboard routes under /gia-pha basename', () => {
    expect(resolveHref('/dashboard')).toEqual({
      kind: 'app',
      url: '/gia-pha/'
    })
    expect(resolveHref('/dashboard/members?x=1')).toEqual({
      kind: 'app',
      url: '/gia-pha/members?x=1'
    })
    expect(resolveHref('/about')).toEqual({
      kind: 'app',
      url: '/gia-pha/about'
    })
  })

  it('maps /login and / to external WordPress URLs', () => {
    const login = resolveHref('/login')
    expect(login.kind).toBe('external')
    expect(login.url).toContain('wp-login.php')
    expect(login.url).toContain('redirect_to=')

    expect(resolveHref('/')).toEqual({
      kind: 'external',
      url: '/'
    })
  })

  it('keeps https links external', () => {
    expect(resolveHref('https://homielab.com/docs')).toEqual({
      kind: 'external',
      url: 'https://homielab.com/docs'
    })
  })

  it('blocks javascript:, data:, and vbscript: URLs', () => {
    expect(resolveHref('javascript:alert(1)')).toEqual({
      kind: 'external',
      url: '#'
    })
    expect(resolveHref('  JAVASCRIPT:alert(1)')).toEqual({
      kind: 'external',
      url: '#'
    })
    expect(resolveHref('data:text/html,<script>alert(1)</script>')).toEqual({
      kind: 'external',
      url: '#'
    })
    expect(resolveHref('vbscript:msgbox(1)')).toEqual({
      kind: 'external',
      url: '#'
    })
  })

  it('maps browser pathnames back to upstream paths', () => {
    expect(toUpstreamPathname('/gia-pha/')).toBe('/dashboard')
    expect(toUpstreamPathname('/gia-pha/members')).toBe('/dashboard/members')
    expect(toUpstreamPathname('/gia-pha/about')).toBe('/about')
  })
})
