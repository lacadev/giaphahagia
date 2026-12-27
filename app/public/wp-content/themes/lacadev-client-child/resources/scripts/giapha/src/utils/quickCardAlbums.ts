import type { Person, PersonAlbumSummary, Relationship } from '@/types'
import { buildLineageBreadcrumbs } from '@/utils/quickEditHelpers'

export interface QuickCardAlbumEntry {
  id: string
  title: string
  year: string | null
  imageCount: number
  coverThumbUrl: string | null
  href: string
}

export interface QuickCardAlbumsView {
  hasAlbums: boolean
  items: QuickCardAlbumEntry[]
  totalCount: number
  extraCount: number
  moreHref: string
}

export function extractAlbumYear(
  eventDate: string | null | undefined
): string | null {
  if (!eventDate) return null
  const m = /^(\d{4})/.exec(eventDate.trim())
  return m ? m[1] : null
}

export function buildPublicAlbumUrl(homeUrl: string, albumId: string): string {
  const base = homeUrl.replace(/\/+$/, '')
  return `${base}/thu-vien-anh/?album=${encodeURIComponent(albumId)}`
}

export function buildPublicMemberAlbumsUrl(
  homeUrl: string,
  personId: string
): string {
  const base = homeUrl.replace(/\/+$/, '')
  return `${base}/thu-vien-anh/?member=${encodeURIComponent(personId)}`
}

/**
 * Định dạng dữ liệu album gắn với thành viên cho popup xem nhanh (GP-11 R4).
 * Tối đa 3 album mới nhất + số album dư (`extraCount` → "+N album").
 */
export function formatQuickCardAlbums(
  summary: PersonAlbumSummary | null | undefined,
  personId: string,
  homeUrl: string
): QuickCardAlbumsView {
  const moreHref = buildPublicMemberAlbumsUrl(homeUrl, personId)
  if (
    !summary ||
    !Array.isArray(summary.albums) ||
    summary.albums.length === 0
  ) {
    return {
      hasAlbums: false,
      items: [],
      totalCount: 0,
      extraCount: 0,
      moreHref
    }
  }

  const shown = summary.albums.slice(0, 3).map((alb) => ({
    id: alb.id,
    title: alb.title,
    year: extractAlbumYear(alb.event_date),
    imageCount: Math.max(0, Number(alb.image_count || 0)),
    coverThumbUrl: alb.cover_thumb_url ?? null,
    href: buildPublicAlbumUrl(homeUrl, alb.id)
  }))

  const totalCount = Math.max(shown.length, Number(summary.count || 0))
  const extraCount = Math.max(0, totalCount - shown.length)

  return {
    hasAlbums: shown.length > 0,
    items: shown,
    totalCount,
    extraCount,
    moreHref
  }
}

/**
 * Tạo chuỗi phân biệt người trùng tên cho bộ chọn nhiều người:
 * "Đời 14 · Hà Văn Tăng → Hà Văn Hanh → Hà Văn Hợi"
 */
export function buildPersonDisambiguationHint(
  person: Person,
  personsMap: Map<string, Person>,
  relationships: Relationship[]
): string {
  const parts: string[] = []
  if (person.generation !== null && person.generation !== undefined) {
    parts.push(`Đời ${person.generation}`)
  }
  if (person.birth_year) {
    parts.push(String(person.birth_year))
  }
  const crumbs = buildLineageBreadcrumbs(person.id, personsMap, relationships)
  if (crumbs.length > 0) {
    const lineage = crumbs
      .slice(-3)
      .map((p) => p.full_name)
      .join(' → ')
    parts.push(lineage)
  }
  return parts.join(' · ')
}
