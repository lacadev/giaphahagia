import { Baby, HeartHandshake, Network } from 'lucide-react'
import Link from 'next/link'

import LineageManager from '@/components/LineageManager'
import LoadingComponent from '@/components/LoadingComponent'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'

export default function LineagePage() {
  const { t } = useI18n()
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
    <main className='flex w-full flex-1 flex-col overflow-auto pt-8'>
      <div className='mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8'>
        <div className='mb-8'>
          <h1 className='font-display text-title font-semibold text-ink'>
            {t('lineagePageTitle')}
          </h1>
          <p className='mt-2 max-w-2xl text-sm text-ink-muted'>
            {t('lineagePageDescription')}
          </p>
          <p className='mt-3 text-sm print:hidden'>
            <Link
              href='/dashboard/lineage/book'
              className='vui-link font-medium'>
              {t('lineageBookOpen')} →
            </Link>
          </p>
        </div>

        <div className='mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2'>
          <div className='vui-card p-5'>
            <div className='flex items-start gap-3'>
              <Network
                className='mt-0.5 size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <div>
                <h2 className='mb-1 text-base font-semibold text-ink'>
                  {t('lineageGenerationCardTitle')}
                </h2>
                <p className='text-sm leading-relaxed text-ink-muted'>
                  {t('lineageGenerationCardText')}
                </p>
              </div>
            </div>
          </div>
          <div className='vui-card flex flex-col gap-4 p-5'>
            <div className='flex items-start gap-3'>
              <Baby
                className='mt-0.5 size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <div>
                <h2 className='mb-1 text-base font-semibold text-ink'>
                  {t('lineageBirthOrderCardTitle')}
                </h2>
                <p className='text-sm leading-relaxed text-ink-muted'>
                  {t('lineageBirthOrderCardText')}
                </p>
              </div>
            </div>
            <div className='flex items-start gap-3'>
              <HeartHandshake
                className='mt-0.5 size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <div>
                <h2 className='mb-1 text-base font-semibold text-ink'>
                  {t('lineageInLawCardTitle')}
                </h2>
                <p className='text-sm leading-relaxed text-ink-muted'>
                  {t('lineageInLawCardText')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className='vui-card p-5 sm:p-8'>
          <LineageManager persons={persons} relationships={relationships} />
        </div>
      </div>
    </main>
  )
}
