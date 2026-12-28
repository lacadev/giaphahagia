import { __ } from '@wordpress/i18n'
import { useMemo } from 'react'

import LineageBookView from '@/components/lineage/LineageBookView'
import LoadingComponent from '@/components/LoadingComponent'
import PersonSelector from '@/components/PersonSelector'
import { useUser } from '@/components/UserProvider'
import { useBookScope } from '@/hooks/useBookScope'
import { useI18n } from '@/lib/i18n/useI18n'
import { vnToday } from '@/utils/dateHelpers'

export default function LineageBookPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()
  const {
    persons,
    loading,
    loaded,
    error,
    refresh,
    branchRootId,
    setBranchRootId,
    branchRootName,
    book
  } = useBookScope()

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
    <>
      {persons.length > 0 && (
        <div className='mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 print:hidden'>
          <div className='vui-card flex flex-wrap items-end justify-between gap-4 p-4'>
            <div className='min-w-0 flex-1'>
              <p className='text-sm font-semibold text-ink'>
                {__('Phạm vi in sách gia phả', 'laca')}
              </p>
              <p className='mt-0.5 text-xs text-ink-muted'>
                {__(
                  'Chọn in toàn bộ dòng họ hoặc chỉ in một chi nhánh kể từ một cụ/ông bất kỳ.',
                  'laca'
                )}
              </p>
            </div>
            <PersonSelector
              persons={persons}
              selectedId={branchRootId}
              onSelect={setBranchRootId}
              showAllOption
              label={__('Phạm vi chi nhánh', 'laca')}
              allOptionLabel={__('Cả dòng họ', 'laca')}
              className='w-full sm:w-72'
            />
          </div>
        </div>
      )}
      <LineageBookView
        book={book}
        introduction={settings.introduction}
        printedOn={printedOn}
        isAdmin={isAdmin}
        branchRootName={branchRootName}
        branchRootId={branchRootId}
        t={t}
      />
    </>
  )
}
