import { Suspense, useCallback, useEffect, useRef, useState } from 'react'

import EventsList from '@/components/EventsList'
import LoadingComponent from '@/components/LoadingComponent'
import MemberDetailModal from '@/components/modal/MemberDetailModal'
import { useUser } from '@/components/UserProvider'
import { AvatarUrlProvider } from '@/context/AvatarUrlContext'
import { MemberListProvider } from '@/context/MemberListContext'
import { fetchEvents } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { registerRefreshHandler } from '@/router/history'
import type { CustomEventRecord } from '@/utils/eventHelpers'
import { createLatestGuard } from '@/utils/latestOnly'

export default function EventsPage() {
  const { t } = useI18n()
  const { user, isActive, isAdmin } = useUser()
  const {
    persons,
    loading: snapLoading,
    loaded: snapLoaded,
    error: snapError,
    refresh: refreshSnap
  } = useSnapshot()
  const [customEvents, setCustomEvents] = useState<CustomEventRecord[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventsLoaded, setEventsLoaded] = useState(false)
  const [eventsError, setEventsError] = useState<string | null>(null)
  const latestRef = useRef(createLatestGuard())

  const loadEvents = useCallback(async () => {
    const token = latestRef.current.begin()
    setEventsLoading(true)
    setEventsError(null)
    try {
      const res = await fetchEvents()
      if (!latestRef.current.isCurrent(token)) return
      setCustomEvents(res.events || [])
      setEventsLoaded(true)
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      setEventsError(err instanceof Error ? err.message : String(err))
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setEventsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadEvents()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [loadEvents])

  useEffect(() => registerRefreshHandler(loadEvents), [loadEvents])

  if ((!snapLoaded && snapLoading) || (!eventsLoaded && eventsLoading)) {
    return <LoadingComponent />
  }

  const errMsg = snapError || eventsError
  if ((!snapLoaded || !eventsLoaded) && errMsg) {
    return (
      <div className='mx-auto max-w-md px-4 py-12 text-center'>
        <div className='vui-card p-6'>
          <h1 className='font-display text-lg font-semibold text-ink'>
            {t('pageErrorTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>{errMsg}</p>
          <button
            type='button'
            onClick={() => {
              void refreshSnap()
              void loadEvents()
            }}
            className='vui-btn mt-4'
            data-variant='primary'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <Suspense fallback={null}>
      <AvatarUrlProvider>
        <MemberListProvider>
          <div className='relative flex w-full flex-1 flex-col pb-12'>
            <div className='relative z-20 mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8'>
              <h1 className='font-display text-title font-semibold text-ink'>
                {t('eventsTitle')}
              </h1>
              <p className='mt-1 text-sm text-ink-muted'>
                {t('eventsDescription')}
              </p>
            </div>

            <main className='mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 lg:px-8'>
              <EventsList
                persons={persons}
                customEvents={customEvents}
                currentUserId={isActive ? user?.id ?? null : null}
                isAdmin={isAdmin}
                canCreate={isActive}
              />
            </main>
          </div>

          <MemberDetailModal />
        </MemberListProvider>
      </AvatarUrlProvider>
    </Suspense>
  )
}
