'use client'

import { __ } from '@wordpress/i18n'
import { RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { useMemberListView } from '@/context/useMemberListView'
import {
  createRelationship,
  deletePerson,
  deleteRelationship,
  reorderChildren,
  replaceRelationship,
  restorePerson,
  updatePerson,
  updateRelationship
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { executeQuickUndo } from '@/utils/quickEditHelpers'

export default function UndoToast() {
  const { undoToast, dismissUndoToast, showUndoToast } = useMemberListView()
  const { refresh } = useSnapshot()
  const [busy, setBusy] = useState(false)

  if (!undoToast || typeof document === 'undefined') return null

  const handleUndo = async () => {
    if (!undoToast.undo || busy) return
    setBusy(true)
    try {
      await executeQuickUndo(undoToast.undo, {
        deletePerson: (id) => deletePerson(id, false),
        updatePerson: (id, payload) => updatePerson(id, payload),
        restorePerson: (bundle) => restorePerson(bundle),
        createRelationship: (payload) => createRelationship(payload),
        updateRelationship: (id, payload) => updateRelationship(id, payload),
        deleteRelationship: (id) => deleteRelationship(id),
        replaceRelationship: (payload) => replaceRelationship(payload),
        reorderChildren: (payload) => reorderChildren(payload)
      })
      memberSearchCache.clear()
      await refresh()
      dismissUndoToast()
      showUndoToast(__('Đã hoàn tác thao tác vừa rồi.', 'laca'))
    } catch (err) {
      dismissUndoToast()
      showUndoToast(
        err instanceof Error
          ? err.message
          : __('Không thể hoàn tác. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div
      role='status'
      aria-live='polite'
      data-testid='quick-undo-toast'
      className='fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-70 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line-strong bg-raised px-4 py-3 text-sm text-ink shadow-xl md:inset-x-auto md:bottom-6 md:left-6 md:mx-0 md:w-96'>
      <span className='min-w-0 flex-1 font-medium'>{undoToast.message}</span>
      {undoToast.undo && (
        <button
          type='button'
          disabled={busy}
          onClick={() => void handleUndo()}
          className='vui-btn shrink-0'
          data-variant='primary'
          data-size='sm'>
          <RotateCcw className='size-3.5' aria-hidden='true' />
          <span>
            {busy ? __('Đang hoàn tác…', 'laca') : __('Hoàn tác', 'laca')}
          </span>
        </button>
      )}
      <button
        type='button'
        onClick={dismissUndoToast}
        aria-label={__('Đóng thông báo', 'laca')}
        className='vui-btn shrink-0'
        data-variant='quiet'
        data-size='sm'
        data-icon>
        <X className='size-4' aria-hidden='true' />
      </button>
    </div>,
    document.body
  )
}
