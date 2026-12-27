import { describe, expect, test } from 'bun:test'

import {
  buildPublicAlbumUrl,
  buildPublicMemberAlbumsUrl,
  extractAlbumYear,
  formatQuickCardAlbums
} from '@/utils/quickCardAlbums'

describe('quickCardAlbums', () => {
  test('returns hasAlbums=false when summary is missing or empty', () => {
    const empty1 = formatQuickCardAlbums(
      null,
      'p1',
      'http://giaphahagia.local/'
    )
    expect(empty1.hasAlbums).toBe(false)
    expect(empty1.items).toEqual([])
    expect(empty1.extraCount).toBe(0)

    const empty2 = formatQuickCardAlbums(
      { count: 0, albums: [] },
      'p1',
      'http://giaphahagia.local'
    )
    expect(empty2.hasAlbums).toBe(false)
  })

  test('formats up to 3 albums with year, URL, and extraCount for +N badge', () => {
    const res = formatQuickCardAlbums(
      {
        count: 5,
        albums: [
          {
            id: 'a1',
            title: 'Giỗ ông A năm 2026',
            event_date: '2026-04-12',
            image_count: 8,
            cover_thumb_url: 'https://example.com/1.webp'
          },
          {
            id: 'a2',
            title: 'Họp họ đầu xuân',
            event_date: '2025-02-05',
            image_count: 12,
            cover_thumb_url: 'https://example.com/2.webp'
          },
          {
            id: 'a3',
            title: 'Kỷ niệm xây nhà thờ',
            event_date: null,
            image_count: 4,
            cover_thumb_url: null
          },
          {
            id: 'a4',
            title: 'Album thứ tư không hiện trực tiếp',
            event_date: '2024-01-01',
            image_count: 2,
            cover_thumb_url: null
          }
        ]
      },
      'person-1',
      'http://giaphahagia.local/'
    )

    expect(res.hasAlbums).toBe(true)
    expect(res.items).toHaveLength(3)
    expect(res.totalCount).toBe(5)
    expect(res.extraCount).toBe(2)
    expect(res.items[0]).toEqual({
      id: 'a1',
      title: 'Giỗ ông A năm 2026',
      year: '2026',
      imageCount: 8,
      coverThumbUrl: 'https://example.com/1.webp',
      href: 'http://giaphahagia.local/thu-vien-anh/?album=a1'
    })
    expect(res.items[2].year).toBeNull()
    expect(res.moreHref).toBe(
      'http://giaphahagia.local/thu-vien-anh/?member=person-1'
    )
  })

  test('extractAlbumYear and URL helpers normalize trailing slashes', () => {
    expect(extractAlbumYear('2026-12-27')).toBe('2026')
    expect(extractAlbumYear('')).toBeNull()
    expect(buildPublicAlbumUrl('https://site.vn///', 'abc')).toBe(
      'https://site.vn/thu-vien-anh/?album=abc'
    )
    expect(buildPublicMemberAlbumsUrl('https://site.vn/', 'u1')).toBe(
      'https://site.vn/thu-vien-anh/?member=u1'
    )
  })
})
