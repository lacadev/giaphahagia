'use client'

import { __ } from '@wordpress/i18n'
import { AlertCircle, ExternalLink, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import PersonSelector from '@/components/PersonSelector'
import { useMemberListView } from '@/context/useMemberListView'
import type { QuickAddRelationKind } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { useRouter } from '@/shims/next/navigation'
import type { Person } from '@/types'

interface QuickAddMemberLauncherProps {
  isOpen: boolean
  onClose: () => void
  persons: Person[]
  canGlobalEdit: boolean
}

export default function QuickAddMemberLauncher({
  isOpen,
  onClose,
  persons,
  canGlobalEdit
}: QuickAddMemberLauncherProps) {
  const router = useRouter()
  const { openQuickAdd } = useMemberListView()
  const { canEditPerson, isBranchFounder } = useSnapshot()

  const [kind, setKind] = useState<QuickAddRelationKind>('child')
  const [anchorId, setAnchorId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setKind('child')
    setAnchorId(null)
    setError(null)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  // Trưởng chi: ưu tiên đưa người trong chi mình lên đầu danh sách chọn.
  const orderedPersons = useMemo(() => {
    if (canGlobalEdit) return persons
    return [...persons].sort((a, b) => {
      const aEditable = canEditPerson(a.id) ? 0 : 1
      const bEditable = canEditPerson(b.id) ? 0 : 1
      return aEditable - bEditable
    })
  }, [persons, canGlobalEdit, canEditPerson])

  const selectedAnchor = useMemo(
    () => (anchorId ? persons.find((p) => p.id === anchorId) ?? null : null),
    [anchorId, persons]
  )

  const mustProposeForSelection = useMemo(() => {
    if (canGlobalEdit || !selectedAnchor) return false
    if (!canEditPerson(selectedAnchor.id)) return true
    if (kind === 'parent' && isBranchFounder(selectedAnchor.id)) return true
    return false
  }, [canGlobalEdit, selectedAnchor, canEditPerson, kind, isBranchFounder])

  if (typeof document === 'undefined' || !isOpen) {
    return null
  }

  const relationOptions: { id: QuickAddRelationKind; label: string }[] = [
    { id: 'child', label: __('Con', 'laca') },
    { id: 'spouse', label: __('Vợ / chồng', 'laca') },
    { id: 'parent', label: __('Cha / mẹ', 'laca') },
    { id: 'sibling', label: __('Anh / chị / em', 'laca') }
  ]

  const handleContinue = () => {
    if (!selectedAnchor) {
      setError(
        __('Vui lòng chọn thành viên liên quan trước khi tiếp tục.', 'laca')
      )
      return
    }
    setError(null)
    if (mustProposeForSelection) {
      onClose()
      router.push(
        `/dashboard/dong-gop?related=${encodeURIComponent(
          selectedAnchor.id
        )}&kind=${encodeURIComponent(kind)}`
      )
      return
    }
    onClose()
    openQuickAdd(kind, selectedAnchor)
  }

  const handleOpenFullForm = () => {
    onClose()
    if (canGlobalEdit) {
      router.push('/dashboard/members/new')
    } else {
      router.push('/dashboard/dong-gop')
    }
  }

  return createPortal(
    <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng hộp thoại chọn quan hệ', 'laca')}
        onClick={onClose}
        className='fixed inset-0 cursor-default border-0 bg-black/50'
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='quick-add-launcher-title'
        data-testid='quick-add-launcher-modal'
        className='vui-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-visible rounded-t-2xl bg-raised p-5 shadow-2xl sm:rounded-xl'>
        <div className='mb-4 flex items-start justify-between gap-3'>
          <div>
            <h2
              id='quick-add-launcher-title'
              className='flex items-center gap-2 font-display text-lg font-bold text-ink'>
              <UserPlus
                className='size-5 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Thêm thành viên mới', 'laca')}</span>
            </h2>
            <p className='mt-1 text-sm text-ink-muted'>
              {__('Thêm người này là … của …', 'laca')}
            </p>
          </div>
          <button
            type='button'
            onClick={onClose}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn shrink-0'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>

        <div className='space-y-4'>
          <div>
            <p className='mb-2 text-sm font-medium text-ink'>
              {__('1. Người mới là gì?', 'laca')}
            </p>
            <div
              className='grid grid-cols-2 gap-2'
              role='group'
              aria-label={__('Chọn quan hệ gia đình', 'laca')}>
              {relationOptions.map((opt) => {
                const active = kind === opt.id
                return (
                  <button
                    key={opt.id}
                    type='button'
                    data-testid={`quick-add-kind-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => setKind(opt.id)}
                    className='vui-btn min-h-11 justify-center'
                    data-variant={active ? 'primary' : 'secondary'}>
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <p className='mb-2 text-sm font-medium text-ink'>
              {__('2. Của thành viên nào?', 'laca')}
            </p>
            <PersonSelector
              persons={orderedPersons}
              selectedId={anchorId}
              onSelect={(id) => {
                setAnchorId(id)
                setError(null)
              }}
              placeholder={__('Chọn thành viên liên quan…', 'laca')}
              label={__('Thành viên liên quan', 'laca')}
              className='w-full'
            />
          </div>

          {mustProposeForSelection && (
            <div
              role='status'
              data-testid='quick-add-branch-proposal-notice'
              className='flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900'>
              <AlertCircle
                className='mt-0.5 size-4 shrink-0'
                aria-hidden='true'
              />
              <span>
                {__(
                  'Người này ở ngoài chi bạn quản lý (hoặc đang thêm cha/mẹ cho người khởi chi). Tiếp tục sẽ mở biểu mẫu đề xuất để quản trị duyệt.',
                  'laca'
                )}
              </span>
            </div>
          )}

          {error && (
            <p
              role='alert'
              className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
              {error}
            </p>
          )}

          <div className='flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between'>
            <button
              type='button'
              data-testid='quick-add-launcher-full-form'
              onClick={handleOpenFullForm}
              className='vui-btn min-h-11 justify-center'
              data-variant='quiet'
              data-size='sm'>
              <ExternalLink className='size-4 shrink-0' aria-hidden='true' />
              <span>{__('Chưa rõ quan hệ — mở form đầy đủ', 'laca')}</span>
            </button>

            <div className='flex items-center justify-end gap-2'>
              <button
                type='button'
                onClick={onClose}
                className='vui-btn min-h-11'
                data-variant='secondary'>
                {__('Đóng', 'laca')}
              </button>
              <button
                type='button'
                data-testid='quick-add-launcher-continue'
                disabled={!selectedAnchor}
                onClick={handleContinue}
                className='vui-btn min-h-11'
                data-variant='primary'>
                <Users className='size-4 shrink-0' aria-hidden='true' />
                <span>
                  {mustProposeForSelection
                    ? __('Chuyển sang đề xuất', 'laca')
                    : __('Tiếp tục', 'laca')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
