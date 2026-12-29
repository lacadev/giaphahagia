import { ArrowLeft, Eye } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import DeleteMemberButton from '@/components/DeleteMemberButton'
import LoadingComponent from '@/components/LoadingComponent'
import MemberPhotoStrip from '@/components/MemberPhotoStrip'
import PrintButton from '@/components/PrintButton'
import { buttonProps } from '@/components/ui/vui'
import { useUser } from '@/components/UserProvider'
import { AvatarUrlProvider } from '@/context/AvatarUrlContext'
import MemberDetailContent from '@/context/MemberDetailContent'
import { ApiError } from '@/lib/api/client'
import { fetchGallery, fetchPerson } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import NotFoundPage from '@/pages/NotFoundPage'
import type { GalleryItem, Person } from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'
import { memberPrintTitle } from '@/utils/memberPrint'
import { isUuid } from '@/utils/uuid'
import { formatViewCount, trackView } from '@/utils/viewTracking'

interface MemberDetailPageProps {
  id: string
}

export default function MemberDetailPage({ id }: MemberDetailPageProps) {
  const { t } = useI18n()
  const { isAdmin } = useUser()
  const { version, canEditPerson, canDeletePerson } = useSnapshot()
  const canEditThisPerson = canEditPerson(id)
  const canDeleteThisPerson = canDeletePerson(id)
  const [person, setPerson] = useState<Person | null>(null)
  const [photos, setPhotos] = useState<{ items: GalleryItem[]; total: number }>(
    { items: [], total: 0 }
  )
  const [loading, setLoading] = useState(true)
  const [notFoundState, setNotFoundState] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viewCount, setViewCount] = useState<number | null>(null)
  const latestRef = useRef(createLatestGuard())

  const validId = isUuid(id)

  const load = useCallback(async () => {
    if (!validId) return
    const token = latestRef.current.begin()
    setLoading(true)
    setError(null)
    setNotFoundState(false)
    try {
      const [data, galleryRes] = await Promise.all([
        fetchPerson(id),
        fetchGallery({ member: id, perPage: 6 }).catch(() => null)
      ])
      if (!latestRef.current.isCurrent(token)) return
      setPerson(data)
      if (galleryRes) {
        const flatPhotos = galleryRes.items.flatMap(
          (album) => album.images || []
        ) as GalleryItem[]
        setPhotos({
          items: flatPhotos,
          total: flatPhotos.length
        })
      }
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      if (err instanceof ApiError && err.status === 404) {
        setNotFoundState(true)
      } else {
        setError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setLoading(false)
      }
    }
  }, [id, validId])

  useEffect(() => {
    void load()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [load, version])

  useEffect(() => {
    if (!validId) {
      setViewCount(null)
      return
    }
    let cancelled = false
    void trackView('person', id).then((res) => {
      if (!cancelled && res) {
        setViewCount(res.total)
      }
    })
    return () => {
      cancelled = true
    }
  }, [id, validId])

  const privateData = useMemo<Record<string, unknown> | null>(() => {
    if (!isAdmin || !person) return null
    return {
      phone_number: person.phone_number ?? null,
      occupation: person.occupation ?? null,
      current_residence: person.current_residence ?? null
    }
  }, [isAdmin, person])

  if (!validId || notFoundState) {
    return <NotFoundPage />
  }

  if (loading && !person) {
    return <LoadingComponent />
  }

  if (error && !person) {
    return (
      <div className='mx-auto max-w-md px-4 py-12 text-center'>
        <div className='vui-card p-6'>
          <h1 className='font-display text-lg font-semibold text-ink'>
            {t('pageErrorTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>{error}</p>
          <button
            type='button'
            onClick={() => void load()}
            className='vui-btn mt-4'
            data-variant='primary'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  if (!person) {
    return <NotFoundPage />
  }

  return (
    <AvatarUrlProvider>
      <div className='flex w-full flex-1 flex-col pb-8'>
        <div className='mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 print:hidden'>
          <div className='flex items-center gap-3'>
            <Link
              href='/dashboard/members'
              {...buttonProps({ variant: 'quiet', iconOnly: true })}
              className='vui-btn -ml-2'
              title={t('backToMembers')}
              aria-label={t('backToMembers')}>
              <ArrowLeft className='size-5' aria-hidden='true' />
            </Link>
            <div className='min-w-0'>
              <h1 className='font-display text-title font-semibold text-ink'>
                {t('memberDetails')}
              </h1>
              {viewCount !== null && (
                <p
                  data-testid='member-detail-views'
                  className='mt-0.5 inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums'>
                  <Eye className='size-3.5 shrink-0' aria-hidden='true' />
                  <span>{formatViewCount(viewCount)}</span>
                </p>
              )}
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2 sm:flex-nowrap'>
            <PrintButton title={memberPrintTitle(person)} />
            {canEditThisPerson && (
              <Link
                href={`/dashboard/members/${id}/edit`}
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'>
                {t('editMember')}
              </Link>
            )}
            {canDeleteThisPerson && <DeleteMemberButton memberId={id} />}
          </div>
        </div>

        <main className='mx-auto w-full max-w-5xl flex-1 px-0 py-2 sm:px-2 sm:py-4 print:max-w-none print:p-0'>
          <MemberDetailContent
            person={person}
            privateData={privateData}
            isAdmin={isAdmin}
            canEdit={canEditThisPerson}
          />
          <div className='px-4 sm:px-6'>
            <MemberPhotoStrip
              personId={id}
              items={photos.items}
              total={photos.total}
            />
          </div>
        </main>
      </div>
    </AvatarUrlProvider>
  )
}
