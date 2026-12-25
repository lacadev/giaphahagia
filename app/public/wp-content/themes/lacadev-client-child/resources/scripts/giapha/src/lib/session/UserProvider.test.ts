import { describe, expect, test } from 'bun:test'

import type { BootstrapResponse } from '@/lib/api/endpoints'
import { buildLoginUrl } from '@/lib/config'
import { deriveUserSession } from '@/lib/session/UserProvider'

const SAMPLE_SETTINGS = {
  introduction: 'Giới thiệu dòng họ',
  kinship_terms: { chú: 'chú' }
}

describe('deriveUserSession', () => {
  test('guest with publicView enabled can view read-only without edit/admin caps', () => {
    const data: BootstrapResponse = {
      user: null,
      settings: SAMPLE_SETTINGS,
      data_version: 'v1'
    }
    const session = deriveUserSession(data, true)
    expect(session.user).toBeNull()
    expect(session.profile).toBeNull()
    expect(session.isGuest).toBe(true)
    expect(session.isActive).toBe(false)
    expect(session.canView).toBe(true)
    expect(session.isEditor).toBe(false)
    expect(session.isAdmin).toBe(false)
    expect(session.caps).toEqual([])
    expect(session.settings).toEqual(SAMPLE_SETTINGS)
    expect(session.dataVersion).toBe('v1')
  })

  test('guest with publicView disabled cannot view', () => {
    const session = deriveUserSession(null, false)
    expect(session.isGuest).toBe(true)
    expect(session.canView).toBe(false)
    expect(session.isActive).toBe(false)
  })

  test('pending user with publicView enabled can browse as read-only guest', () => {
    const data: BootstrapResponse = {
      user: {
        id: 12,
        email: 'pending@example.test',
        display_name: 'Chờ duyệt',
        role: 'member',
        caps: ['giapha_view'],
        status: 'pending',
        locked_at: null
      },
      settings: SAMPLE_SETTINGS,
      data_version: 'v1'
    }
    const session = deriveUserSession(data, true)
    expect(session.isGuest).toBe(false)
    expect(session.isActive).toBe(false)
    expect(session.canView).toBe(true)
    expect(session.status).toBe('pending')
    expect(session.caps).toEqual([])
    expect(session.isEditor).toBe(false)
    expect(session.isAdmin).toBe(false)
  })

  test('locked user with publicView disabled is blocked', () => {
    const data: BootstrapResponse = {
      user: {
        id: 13,
        email: 'locked@example.test',
        display_name: 'Bị khoá',
        role: 'editor',
        caps: ['giapha_view', 'giapha_edit'],
        status: 'locked',
        locked_at: '2026-01-01T00:00:00Z'
      },
      settings: SAMPLE_SETTINGS,
      data_version: ''
    }
    const session = deriveUserSession(data, false)
    expect(session.isGuest).toBe(false)
    expect(session.isActive).toBe(false)
    expect(session.canView).toBe(false)
    expect(session.status).toBe('locked')
    expect(session.isEditor).toBe(false)
  })

  test('active admin has full capabilities', () => {
    const data: BootstrapResponse = {
      user: {
        id: 1,
        email: 'admin@example.test',
        display_name: 'Quản trị',
        role: 'admin',
        caps: ['giapha_view', 'giapha_edit', 'giapha_manage'],
        status: 'active',
        locked_at: null
      },
      settings: SAMPLE_SETTINGS,
      data_version: 'v1'
    }
    const session = deriveUserSession(data, false)
    expect(session.isGuest).toBe(false)
    expect(session.isActive).toBe(true)
    expect(session.canView).toBe(true)
    expect(session.isEditor).toBe(true)
    expect(session.isAdmin).toBe(true)
    expect(session.user?.id).toBe('1')
  })
})

describe('buildLoginUrl', () => {
  test('attaches redirect_to query parameter to absolute login URL', () => {
    const url = buildLoginUrl(
      'http://giaphahagia.local/gia-pha/members/new',
      'http://giaphahagia.local/wp-login.php'
    )
    expect(url).toBe(
      'http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fgiaphahagia.local%2Fgia-pha%2Fmembers%2Fnew'
    )
  })

  test('replaces existing redirect_to parameter', () => {
    const url = buildLoginUrl(
      'http://giaphahagia.local/gia-pha/events',
      'http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fold.test'
    )
    expect(url).toBe(
      'http://giaphahagia.local/wp-login.php?redirect_to=http%3A%2F%2Fgiaphahagia.local%2Fgia-pha%2Fevents'
    )
  })
})
