'use client'

import { __ } from '@wordpress/i18n'
import { Pencil, UserPlus } from 'lucide-react'

import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'

export default function QuickEditToggle({
  canEdit,
  compact = false
}: {
  canEdit: boolean
  compact?: boolean
}) {
  const { isGuest, isBranchManager } = useUser()
  const { quickEditMode, setQuickEditMode } = useMemberListView()
  // GP-11 R5: khách chưa đăng nhập không hiện công tắc "Đóng góp nhanh" bên ngoài.
  if (isGuest) {
    return null
  }
  const canQuickEdit = canEdit || isBranchManager
  const fullLabel = canQuickEdit
    ? __('Chỉnh sửa nhanh', 'laca')
    : __('Đóng góp nhanh', 'laca')
  const shortLabel = canQuickEdit
    ? __('Sửa nhanh', 'laca')
    : __('Đóng góp', 'laca')

  return (
    <button
      type='button'
      onClick={() => setQuickEditMode(!quickEditMode)}
      aria-pressed={quickEditMode}
      aria-label={fullLabel}
      data-testid='quick-edit-toggle'
      className={
        compact
          ? 'vui-btn min-h-11 shrink-0 px-2.5 text-xs whitespace-nowrap'
          : 'vui-btn min-h-10 shrink-0 whitespace-nowrap'
      }
      data-variant={quickEditMode ? 'primary' : 'secondary'}>
      {canQuickEdit ? (
        <Pencil className='size-4 shrink-0' aria-hidden='true' />
      ) : (
        <UserPlus className='size-4 shrink-0' aria-hidden='true' />
      )}
      <span>{compact ? shortLabel : fullLabel}</span>
    </button>
  )
}
