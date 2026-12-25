import { ApiError } from '@/lib/api/client'
import { deleteGalleryItemApi } from '@/lib/api/endpoints'
import type { GalleryItem } from '@/types'

export const GALLERY_PAGE_SIZE = 24
export const SIGNED_URL_TTL_SECONDS = 60 * 60
export const GALLERY_RESIGN_AFTER_MS = 55 * 60 * 1000
export const GALLERY_FRESH_URL_MS = 60 * 1000
export const GALLERY_BUCKET = 'gallery'

export function shouldResignGallery({
  signedAt,
  now,
  alreadyResigned,
  imageFailed = false
}: {
  signedAt: number
  now: number
  alreadyResigned: boolean
  imageFailed?: boolean
}) {
  if (alreadyResigned) return false
  const age = now - signedAt
  if (imageFailed) return age >= GALLERY_FRESH_URL_MS
  return age >= GALLERY_RESIGN_AFTER_MS
}

export class GallerySigningError extends Error {
  constructor(detail: string) {
    super(`Cannot sign gallery image URLs: ${detail}`)
    this.name = 'GallerySigningError'
  }
}

export class GalleryItemNotDeletedError extends Error {
  constructor() {
    super('Gallery item not deleted')
    this.name = 'GalleryItemNotDeletedError'
  }
}

export interface GalleryPage {
  items: GalleryItem[]
  page: number
  pageCount: number
  total: number
}

export function parseGalleryPage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !/^\d+$/.test(raw)) return 1
  const page = Number(raw)
  return Number.isSafeInteger(page) && page > 0 ? page : 1
}

export function getGalleryPageCount(total: number) {
  return Math.max(1, Math.ceil(total / GALLERY_PAGE_SIZE))
}

export async function deleteGalleryItem(item: GalleryItem): Promise<void> {
  try {
    await deleteGalleryItemApi(item.id)
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
      throw new GalleryItemNotDeletedError()
    }
    throw err
  }
}
