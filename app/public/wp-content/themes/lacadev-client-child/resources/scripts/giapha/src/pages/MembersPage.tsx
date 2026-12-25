import { AlertTriangle } from 'lucide-react'
import { Suspense, useMemo } from 'react'

import MembersViews from '@/components/MembersViews'
import MemberDetailModal from '@/components/modal/MemberDetailModal'
import { useUser } from '@/components/UserProvider'
import ViewToggle from '@/components/ViewToggle'
import { AvatarUrlProvider } from '@/context/AvatarUrlContext'
import { MemberListProvider } from '@/context/MemberListContext'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { useSearchParams } from '@/shims/next/navigation'
import { NO_SIGNED_AVATAR_URLS } from '@/utils/avatar'
import { pickDefaultRootId } from '@/utils/treeRoot'
import { parseViewMode } from '@/utils/viewMode'

function MemberTableSkeleton() {
  return (
    <div
      className='mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8'
      aria-busy='true'>
      <div className='vui-card overflow-hidden'>
        <div className='bg-sunken px-4 py-3'>
          <div className='gp-skel h-4 w-40' />
        </div>
        <div className='divide-y divide-line'>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className='flex items-center gap-4 px-4 py-3'>
              <div className='gp-skel size-9 shrink-0 rounded-full' />
              <div className='grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4'>
                <div className='gp-skel h-4 w-32' />
                <div className='gp-skel h-4 w-24' />
                <div className='gp-skel hidden h-4 w-44 sm:block' />
                <div className='gp-skel hidden h-4 w-20 sm:block' />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function MembersPage() {
  const searchParams = useSearchParams()
  const { isEditor } = useUser()
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()
  const { t } = useI18n()

  const viewParam = searchParams.get('view')
  const rootIdParam = searchParams.get('rootId') ?? undefined
  const avatarParam = searchParams.get('avatar')

  const initialView = viewParam === null ? undefined : parseViewMode(viewParam)
  const initialShowAvatar = avatarParam !== 'hide'

  const finalRootId = useMemo(() => {
    if (rootIdParam && persons.some((p) => p.id === rootIdParam)) {
      return rootIdParam
    }
    return pickDefaultRootId(persons, relationships)
  }, [rootIdParam, persons, relationships])

  if (!loaded && loading) {
    return <MemberTableSkeleton />
  }

  if (!loaded && error) {
    return (
      <div className='mx-auto max-w-2xl px-4 py-12'>
        <div
          role='alert'
          className='flex flex-wrap items-start gap-3 rounded-xl border border-danger/25 bg-danger-soft p-4 text-danger'>
          <AlertTriangle
            className='mt-0.5 size-5 shrink-0'
            aria-hidden='true'
          />
          <div className='min-w-0 flex-1'>
            <h1 className='font-display text-base font-bold text-danger'>
              {t('loadFamilyErrorTitle')}
            </h1>
            <p className='mt-1 text-sm text-ink'>{t('loadFamilyErrorDesc')}</p>
          </div>
          <button
            type='button'
            onClick={() => void refresh()}
            className='vui-btn shrink-0'
            data-variant='secondary'
            data-size='sm'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <Suspense fallback={null}>
      <AvatarUrlProvider signedUrls={NO_SIGNED_AVATAR_URLS}>
        <MemberListProvider
          initialView={initialView}
          initialRootId={finalRootId}
          initialShowAvatar={initialShowAvatar}>
          <ViewToggle />
          <MembersViews
            persons={persons}
            relationships={relationships}
            canEdit={isEditor}
          />
          <MemberDetailModal />
        </MemberListProvider>
      </AvatarUrlProvider>
    </Suspense>
  )
}
