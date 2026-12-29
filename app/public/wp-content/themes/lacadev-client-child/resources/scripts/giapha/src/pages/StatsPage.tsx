import { useMemo } from 'react'

import FamilyStats from '@/components/FamilyStats'
import LoadingComponent from '@/components/LoadingComponent'
import ViewStatsSection from '@/components/ViewStatsSection'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { computeFamilyStats } from '@/utils/familyStats'

export default function StatsPage() {
  const { t } = useI18n()
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()

  const stats = useMemo(() => {
    const marriages = relationships.filter((r) => r.type === 'marriage')
    return computeFamilyStats(persons, marriages)
  }, [persons, relationships])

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
      <div className='relative z-20 mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8'>
        <h1 className='font-display text-title font-semibold text-ink'>
          {t('statsPageTitle')}
        </h1>
        <p className='mt-1 text-sm text-ink-muted'>
          {t('statsPageDescription')}
        </p>
      </div>

      <main className='mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 lg:px-8'>
        <FamilyStats stats={stats} />
        <ViewStatsSection />
      </main>
    </div>
  )
}
