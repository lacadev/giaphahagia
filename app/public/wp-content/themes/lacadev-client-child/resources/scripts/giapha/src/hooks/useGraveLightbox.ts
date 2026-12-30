import { __, sprintf } from '@wordpress/i18n'
import { useCallback, useState } from 'react'

import type { LightboxPhoto } from '@/components/media/PhotoLightbox'
import { fetchPersonGravePhotos } from '@/lib/api/endpoints'
import type { Person } from '@/types'

export interface GraveLightboxState {
  title: string
  photos: LightboxPhoto[]
}

export function useGraveLightbox() {
  const [lightboxState, setLightboxState] = useState<GraveLightboxState | null>(
    null
  )

  const openGraveLightbox = useCallback(async (person: Person) => {
    if (!person.grave_photo_url && (person.grave_photo_count ?? 0) === 0) return
    const title = sprintf(
      /* translators: %s: họ tên thành viên */
      __('%s — Mộ phần', 'laca'),
      person.full_name
    )
    if (person.grave_photo_url) {
      setLightboxState({
        title,
        photos: [
          {
            id: `${person.id}-cover`,
            url: person.grave_photo_url,
            alt: title
          }
        ]
      })
    }
    try {
      const res = await fetchPersonGravePhotos(person.id)
      const list = (res.photos || [])
        .filter((item): item is typeof item & { url: string } =>
          Boolean(item.url)
        )
        .map((item, idx) => ({
          id: item.id,
          url: item.url,
          alt: sprintf(
            /* translators: 1: họ tên thành viên, 2: số thứ tự ảnh mộ */
            __('Ảnh phần mộ %1$s (%2$d)', 'laca'),
            person.full_name,
            idx + 1
          )
        }))
      if (list.length > 0) {
        setLightboxState((prev) =>
          prev ? { ...prev, photos: list } : { title, photos: list }
        )
      }
    } catch {
      // Giữ ảnh bìa đã mở nếu lỗi mạng
    }
  }, [])

  const closeGraveLightbox = useCallback(() => {
    setLightboxState(null)
  }, [])

  return { lightboxState, openGraveLightbox, closeGraveLightbox }
}
