import { useMemo } from 'react'

import LineageBookView from '@/components/lineage/LineageBookView'
import LoadingComponent from '@/components/LoadingComponent'
import { useUser } from '@/components/UserProvider'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { vnToday } from '@/utils/dateHelpers'
import { buildLineageBook, type LineageBookPerson } from '@/utils/lineageBook'

export default function LineageBookPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()

  const book = useMemo(
    () =>
      buildLineageBook(
        persons as unknown as LineageBookPerson[],
        relationships
      ),
    [persons, relationships]
  )

  const printedOn = useMemo(() => {
    const today = vnToday()
    return t('lineageBookPrintedOn', {
      date: `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
    })
  }, [t])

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
    <LineageBookView
      book={book}
      introduction={settings.introduction}
      printedOn={printedOn}
      isAdmin={isAdmin}
      t={t}
    />
  )
}
