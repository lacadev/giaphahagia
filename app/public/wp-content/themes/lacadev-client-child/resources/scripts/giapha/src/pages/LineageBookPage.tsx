import { __ } from '@wordpress/i18n'
import { useMemo, useState } from 'react'

import LineageBookView from '@/components/lineage/LineageBookView'
import LoadingComponent from '@/components/LoadingComponent'
import PersonSelector from '@/components/PersonSelector'
import { useUser } from '@/components/UserProvider'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { vnToday } from '@/utils/dateHelpers'
import { getSubtreeMemberIds } from '@/utils/deepSearch'
import { buildLineageBook, type LineageBookPerson } from '@/utils/lineageBook'

export default function LineageBookPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()
  const [branchRootId, setBranchRootId] = useState<string | null>(null)

  const scopedData = useMemo(() => {
    if (!branchRootId) {
      return { scopedPersons: persons, scopedRels: relationships }
    }
    const ids = getSubtreeMemberIds(branchRootId, relationships)
    const scopedPersons = persons.filter((p) => ids.has(p.id))
    const scopedRels = relationships.filter(
      (r) => ids.has(r.person_a) && ids.has(r.person_b)
    )
    return { scopedPersons, scopedRels }
  }, [persons, relationships, branchRootId])

  const book = useMemo(
    () =>
      buildLineageBook(
        scopedData.scopedPersons as unknown as LineageBookPerson[],
        scopedData.scopedRels
      ),
    [scopedData]
  )

  const branchRootName = useMemo(
    () =>
      branchRootId
        ? persons.find((p) => p.id === branchRootId)?.full_name ?? null
        : null,
    [branchRootId, persons]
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
        t={t}
      />
    </>
  )
}
