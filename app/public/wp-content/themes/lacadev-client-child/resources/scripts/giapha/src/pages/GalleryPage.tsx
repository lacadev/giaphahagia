import { useCallback, useEffect, useRef, useState } from 'react'

import GalleryClient from '@/components/GalleryClient'
import LoadingComponent from '@/components/LoadingComponent'
import { useUser } from '@/components/UserProvider'
import {
  fetchGallery,
  type GalleryAlbumApiItem,
  type GalleryPageResponse
} from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { registerRefreshHandler } from '@/router/history'
import { useSearchParams } from '@/shims/next/navigation'
import { parseGalleryPage } from '@/utils/gallery'
import { parseGalleryMember, parseGalleryPhoto } from '@/utils/galleryTags'
import { createLatestGuard } from '@/utils/latestOnly'

export default function GalleryPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()
  const { persons } = useSnapshot()
  const searchParams = useSearchParams()

  const pageParam = parseGalleryPage(searchParams.get('page') ?? undefined)
  const memberId = parseGalleryMember(searchParams.get('member') ?? undefined)
  const photoId = parseGalleryPhoto(searchParams.get('photo') ?? undefined)
  const category = searchParams.get('category') || ''
  const year = searchParams.get('year')
    ? Number(searchParams.get('year'))
    : null
  const month = searchParams.get('month')
    ? Number(searchParams.get('month'))
    : null

  const [gallery, setGallery] = useState<GalleryPageResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const latestRef = useRef(createLatestGuard())

  const load = useCallback(async () => {
    const token = latestRef.current.begin()
    setLoading(true)
    setError(null)
    try {
      const res = await fetchGallery({
        page: pageParam,
        member: memberId,
        category: category || null,
        year,
        month
      })
      if (!latestRef.current.isCurrent(token)) return
      setGallery(res)
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setLoading(false)
      }
    }
  }, [pageParam, memberId, category, year, month])

  useEffect(() => {
    void load()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [load])

  useEffect(() => registerRefreshHandler(load), [load])

  if (loading && !gallery) {
    return <LoadingComponent />
  }

  if (error && !gallery) {
    return (
      <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-8'>
        <div role='alert' className='vui-alert' data-tone='danger'>
          <h1 className='vui-alert-title'>{t('galleryLoadErrorTitle')}</h1>
          <p className='vui-alert-text'>{t('galleryLoadErrorDescription')}</p>
        </div>
      </main>
    )
  }

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 sm:p-8'>
      <GalleryClient
        items={(gallery?.items ?? []) as GalleryAlbumApiItem[]}
        page={gallery?.page ?? 1}
        pageCount={gallery?.pageCount ?? 1}
        total={gallery?.total ?? 0}
        isAdmin={isAdmin}
        persons={persons}
        memberId={memberId}
        photoId={photoId}
        categories={gallery?.categories ?? settings.gallery_categories ?? []}
        years={gallery?.years ?? []}
        activeCategory={category}
        activeYear={year}
        activeMonth={month}
      />
    </main>
  )
}
