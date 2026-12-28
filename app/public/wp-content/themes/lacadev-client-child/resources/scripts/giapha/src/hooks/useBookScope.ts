import { useMemo, useState } from 'react'

import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { getSubtreeMemberIds } from '@/utils/deepSearch'
import {
  buildLineageBook,
  type BuildLineageBookOptions,
  type LineageBookPerson
} from '@/utils/lineageBook'

export interface UseBookScopeOptions extends BuildLineageBookOptions {
  initialBranchRootId?: string | null
}

/**
 * Dùng chung cho cả trang Phả ký (`LineageBookPage`) và trang In gia phả
 * (`LineagePrintPage`): quản lý phạm vi cả dòng họ / một chi nhánh và dựng `LineageBook`.
 */
export function useBookScope(options: UseBookScopeOptions = {}) {
  const { initialBranchRootId = null, excludeInLawsAsEntries = false } = options
  const { persons, relationships, loading, loaded, error, refresh } =
    useSnapshot()
  const [branchRootId, setBranchRootId] = useState<string | null>(
    initialBranchRootId
  )

  const validBranchRootId = useMemo(() => {
    if (!branchRootId) return null
    return persons.some((p) => p.id === branchRootId) ? branchRootId : null
  }, [branchRootId, persons])

  const scopedData = useMemo(() => {
    if (!validBranchRootId) {
      return { scopedPersons: persons, scopedRels: relationships }
    }
    const ids = getSubtreeMemberIds(validBranchRootId, relationships)
    const scopedPersons = persons.filter((p) => ids.has(p.id))
    const scopedRels = relationships.filter(
      (r) => ids.has(r.person_a) && ids.has(r.person_b)
    )
    return { scopedPersons, scopedRels }
  }, [persons, relationships, validBranchRootId])

  const book = useMemo(
    () =>
      buildLineageBook(
        scopedData.scopedPersons as unknown as LineageBookPerson[],
        scopedData.scopedRels,
        { excludeInLawsAsEntries }
      ),
    [scopedData, excludeInLawsAsEntries]
  )

  const branchRoot = useMemo(
    () =>
      validBranchRootId
        ? persons.find((p) => p.id === validBranchRootId) ?? null
        : null,
    [validBranchRootId, persons]
  )

  return {
    persons,
    relationships,
    loading,
    loaded,
    error,
    refresh,
    branchRootId: validBranchRootId,
    rawBranchRootId: branchRootId,
    setBranchRootId,
    branchRoot,
    branchRootName: branchRoot?.full_name ?? null,
    scopedPersons: scopedData.scopedPersons,
    scopedRels: scopedData.scopedRels,
    book
  }
}
