import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test
} from '@jest/globals'

import {
  cleanupOldViewKeys,
  localDateKey,
  trackView,
  viewStorageKey
} from '@/utils/viewTracking'

const origFetch = global.fetch

describe('GP-19 — viewTracking utility', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    global.fetch = origFetch
    jest.restoreAllMocks()
  })

  test('localDateKey và viewStorageKey sinh đúng khoá theo ngày', () => {
    const dt = new Date(2026, 11, 29, 9, 30)
    expect(localDateKey(dt)).toBe('2026-12-29')
    expect(viewStorageKey('site', '', '2026-12-29')).toBe(
      'gp_view_site__2026-12-29'
    )
    expect(viewStorageKey('album', 'abc-123', '2026-12-29')).toBe(
      'gp_view_album_abc-123_2026-12-29'
    )
  })

  test('cleanupOldViewKeys chỉ xoá khoá gp_view_* cũ hơn 2 ngày', () => {
    const now = new Date(2026, 11, 29, 12, 0)
    window.localStorage.setItem('gp_view_site__2026-12-26', '1') // 3 ngày trước → xoá
    window.localStorage.setItem('gp_view_site__2026-12-27', '1') // 2 ngày trước → giữ
    window.localStorage.setItem('gp_view_site__2026-12-29', '1') // hôm nay → giữ
    window.localStorage.setItem('other_key', 'keep')

    cleanupOldViewKeys(window.localStorage, now)

    expect(window.localStorage.getItem('gp_view_site__2026-12-26')).toBeNull()
    expect(window.localStorage.getItem('gp_view_site__2026-12-27')).toBe('1')
    expect(window.localStorage.getItem('gp_view_site__2026-12-29')).toBe('1')
    expect(window.localStorage.getItem('other_key')).toBe('keep')
  })

  test('chưa có khoá thì POST và lưu khoá; đã có khoá cùng ngày thì chỉ GET không POST', async () => {
    const calls: Array<{ url: string; method: string }> = []
    global.fetch = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), method: init?.method || 'GET' })
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total: 5,
            today: 2,
            counted: init?.method === 'POST'
          })
        } as Response
      }
    ) as unknown as typeof fetch

    const now = new Date(2026, 11, 29, 10, 0)
    const first = await trackView(
      'album',
      '11111111-1111-4111-8111-111111111111',
      now
    )
    expect(first?.total).toBe(5)
    expect(calls[0]).toEqual({
      url: '/wp-json/giapha/v1/views',
      method: 'POST'
    })
    expect(
      window.localStorage.getItem(
        'gp_view_album_11111111-1111-4111-8111-111111111111_2026-12-29'
      )
    ).toBe('1')

    const second = await trackView(
      'album',
      '11111111-1111-4111-8111-111111111111',
      now
    )
    expect(second?.total).toBe(5)
    expect(calls[1]).toEqual({
      url: '/wp-json/giapha/v1/views/album/11111111-1111-4111-8111-111111111111',
      method: 'GET'
    })
  })

  test('localStorage throw lỗi vẫn POST được bình thường và không văng lỗi', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ total: 9, today: 1, counted: true })
    }))
    global.fetch = mockFetch as unknown as typeof fetch

    const res = await trackView('site', '', new Date(2026, 11, 29))
    expect(res).toEqual({ total: 9, today: 1, counted: true })
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  test('lỗi mạng trả về null, không ném exception', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('Network down')
    }) as unknown as typeof fetch

    const res = await trackView('site', '', new Date(2026, 11, 29))
    expect(res).toBeNull()
  })
})
