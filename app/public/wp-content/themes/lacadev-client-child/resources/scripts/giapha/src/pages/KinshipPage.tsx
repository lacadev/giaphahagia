import { Suspense } from 'react'

import KinshipTermsEditor from '@/components/kinship/KinshipTermsEditor'
import KinshipFinder from '@/components/KinshipFinder'
import LoadingComponent from '@/components/LoadingComponent'
import { useUser } from '@/components/UserProvider'
import { AvatarUrlProvider } from '@/context/AvatarUrlContext'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { NO_SIGNED_AVATAR_URLS } from '@/utils/avatar'

export default function KinshipPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()

  if (!loaded && loading) {
    return <LoadingComponent />
  }

  if (!loaded && error) {
    return (
      <div className='mx-auto max-w-md px-4 py-12 text-center'>
        <div className='vui-card p-6'>
          <h1 className='font-display text-lg font-semibold text-ink'>
            {t('pageErrorTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>{error}</p>
          <button
            type='button'
            onClick={() => void refresh()}
            className='vui-btn mt-4'
            data-variant='primary'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className='relative flex w-full flex-1 flex-col pb-12'>
      <div className='relative z-20 mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8'>
        <h1 className='font-display text-title font-semibold text-ink'>
          {t('kinshipPageTitle')}
        </h1>
        <p className='mt-1 text-sm text-ink-muted'>
          {t('kinshipPageDescription')}
        </p>
      </div>

      <main className='mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 lg:px-8'>
        <Suspense fallback={null}>
          <AvatarUrlProvider signedUrls={NO_SIGNED_AVATAR_URLS}>
            <KinshipFinder
              persons={persons}
              relationships={relationships}
              customTerms={settings.kinship_terms}
            />
          </AvatarUrlProvider>
        </Suspense>
        {isAdmin && (
          <div className='mt-6'>
            <KinshipTermsEditor terms={settings.kinship_terms} />
          </div>
        )}
      </main>
    </div>
  )
}
