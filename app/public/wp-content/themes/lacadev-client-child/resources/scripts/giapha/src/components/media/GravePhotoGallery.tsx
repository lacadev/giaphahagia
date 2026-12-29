'use client'

import { __, sprintf } from '@wordpress/i18n'
import { useEffect, useMemo, useState } from 'react'

import PhotoLightbox, {
  type LightboxPhoto
} from '@/components/media/PhotoLightbox'
import { fetchPersonGravePhotos } from '@/lib/api/endpoints'
import { buildGravePhotoStrip, type GravePhotoItem } from '@/utils/gravePhotos'

export interface GravePhotoGalleryProps {
  personId: string
  personName: string
  coverUrl?: string | null
  photoCount?: number
}

/**
 * Khối xem bộ ảnh mộ phần trên trang chi tiết thành viên (GP-17 K4):
 * ảnh đầu lớn, bên dưới dải tối đa 4 ô thu nhỏ (ô cuối "+N" khi nhiều hơn),
 * bấm ảnh nào mở PhotoLightbox tại đúng ảnh đó.
 */
export default function GravePhotoGallery({
  personId,
  personName,
  coverUrl,
  photoCount = 0
}: GravePhotoGalleryProps) {
  const [photos, setPhotos] = useState<GravePhotoItem[]>([])
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const shouldFetch = Boolean(coverUrl) || photoCount > 0

  useEffect(() => {
    if (!shouldFetch) {
      setPhotos([])
      return
    }
    let cancelled = false
    fetchPersonGravePhotos(personId)
      .then((res) => {
        if (!cancelled && Array.isArray(res.photos)) {
          setPhotos(res.photos.filter((p) => Boolean(p.url)))
        }
      })
      .catch(() => {
        // Giữ nguyên ảnh bìa dự phòng từ snapshot nếu lỗi mạng
      })
    return () => {
      cancelled = true
    }
  }, [personId, shouldFetch, coverUrl, photoCount])

  const effectivePhotos: LightboxPhoto[] = useMemo(() => {
    if (photos.length > 0) {
      return photos
        .filter((p): p is GravePhotoItem & { url: string } => Boolean(p.url))
        .map((p, i) => ({
          id: p.id,
          url: p.url,
          alt: sprintf(
            /* translators: 1: họ tên thành viên, 2: số thứ tự ảnh mộ */
            __('Ảnh phần mộ %1$s (%2$d)', 'laca'),
            personName,
            i + 1
          )
        }))
    }
    if (coverUrl) {
      return [
        {
          id: `${personId}-cover`,
          url: coverUrl,
          alt: sprintf(
            /* translators: %s: họ tên thành viên */
            __('Ảnh phần mộ %s', 'laca'),
            personName
          )
        }
      ]
    }
    return []
  }, [photos, coverUrl, personId, personName])

  const strip = useMemo(
    () => buildGravePhotoStrip(effectivePhotos),
    [effectivePhotos]
  )

  if (!strip.hero) return null

  const lightboxTitle = sprintf(
    /* translators: %s: họ tên thành viên */
    __('%s — Mộ phần', 'laca'),
    personName
  )

  return (
    <div className='mt-3' data-testid='grave-photo-gallery'>
      <button
        type='button'
        onClick={() => setLightboxIndex(0)}
        aria-label={sprintf(
          /* translators: %s: họ tên thành viên */
          __('Xem phóng to ảnh mộ phần của %s', 'laca'),
          personName
        )}
        data-testid='grave-photo-hero'
        className='group block w-full overflow-hidden rounded-lg border border-line bg-fill text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'>
        <img
          src={strip.hero.url}
          alt={strip.hero.alt || lightboxTitle}
          className='max-h-60 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]'
          loading='lazy'
        />
      </button>

      {strip.thumbs.length > 0 && (
        <div
          className='mt-2 grid grid-cols-4 gap-2'
          data-testid='grave-photo-thumbs'>
          {strip.thumbs.map((tile) => (
            <button
              key={tile.item.id}
              type='button'
              onClick={() => setLightboxIndex(tile.index)}
              aria-label={sprintf(
                /* translators: %d: số thứ tự ảnh */
                __('Xem ảnh mộ phần thứ %d', 'laca'),
                tile.index + 1
              )}
              className='group relative aspect-square overflow-hidden rounded-md border border-line bg-fill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'>
              <img
                src={tile.item.url}
                alt={tile.item.alt || lightboxTitle}
                className='h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                loading='lazy'
              />
              {tile.extraCount > 0 && (
                <span
                  data-testid='grave-photo-extra'
                  className='absolute inset-0 flex items-center justify-center bg-scrim/60 text-sm font-bold text-snow'>
                  {`+${tile.extraCount}`}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={effectivePhotos}
          initialIndex={lightboxIndex}
          title={lightboxTitle}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  )
}
