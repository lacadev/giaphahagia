'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  ArrowUpCircle,
  ExternalLink,
  Flame,
  Heart,
  HeartHandshake,
  Link2,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { useMemberListView } from '@/context/useMemberListView'
import { deletePerson, updatePerson } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { buildContributeHref } from '@/utils/quickEditHelpers'
import type { AdjacencyLists } from '@/utils/treeHelpers'

interface QuickActionMenuProps {
  canEdit: boolean
  adj: AdjacencyLists
}

export default function QuickActionMenu({
  canEdit,
  adj
}: QuickActionMenuProps) {
  const {
    quickActionMenu,
    closeQuickActionMenu,
    openQuickAdd,
    openQuickDeceased,
    openQuickEdit,
    showUndoToast,
    highlightPerson
  } = useMemberListView()
  const {
    relationships,
    refresh,
    canEditPerson,
    canDeletePerson,
    isBranchFounder
  } = useSnapshot()
  const router = useRouter()

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const person = quickActionMenu?.person ?? null

  useEffect(() => {
    setConfirmDelete(false)
    setErrMsg(null)
  }, [person?.id])

  useEffect(() => {
    if (!person) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) closeQuickActionMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [person, busy, closeQuickActionMenu])

  const { parentsCount, relCount } = useMemo(() => {
    if (!person) return { parentsCount: 0, relCount: 0 }
    const pCount = (adj.parentsByPersonId.get(person.id) ?? []).length
    const rCount = relationships.filter(
      (r) => r.person_a === person.id || r.person_b === person.id
    ).length
    return { parentsCount: pCount, relCount: rCount }
  }, [person, adj, relationships])

  if (typeof document === 'undefined' || !quickActionMenu || !person) {
    return null
  }

  const effectiveCanEdit = canEdit || canEditPerson(person.id)
  const effectiveCanDelete = canDeletePerson(person.id)
  const canAddParent = canEdit || !isBranchFounder(person.id)

  const handleToggleAlive = async () => {
    if (busy) return
    if (!person.is_deceased) {
      openQuickDeceased(person)
      return
    }
    setBusy(true)
    setErrMsg(null)
    const previous = {
      is_deceased: Boolean(person.is_deceased),
      death_year: person.death_year ?? null,
      death_month: person.death_month ?? null,
      death_day: person.death_day ?? null,
      death_lunar_year: person.death_lunar_year ?? null,
      death_lunar_month: person.death_lunar_month ?? null,
      death_lunar_day: person.death_lunar_day ?? null,
      death_time: person.death_time ?? null
    }
    try {
      await updatePerson(person.id, { is_deceased: false })
      memberSearchCache.clear()
      await refresh()
      const pid = person.id
      const name = person.full_name
      closeQuickActionMenu()
      highlightPerson(pid)
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên */
          __('Đã đánh dấu "%s" còn sống.', 'laca'),
          name
        ),
        {
          type: 'restore_deceased',
          personId: pid,
          fullName: name,
          previous
        }
      )
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật trạng thái.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteConfirmed = async () => {
    if (busy) return
    setBusy(true)
    setErrMsg(null)
    try {
      const res = await deletePerson(person.id, false)
      memberSearchCache.clear()
      await refresh()
      const name = person.full_name
      closeQuickActionMenu()
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên đã xoá */
          __('Đã xoá "%s" khỏi gia phả.', 'laca'),
          name
        ),
        res.restore
          ? {
              type: 'restore_deleted_person',
              fullName: name,
              bundle: res.restore
            }
          : undefined
      )
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : __('Không thể xoá thành viên này.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const navigateContribute = (href: string) => {
    closeQuickActionMenu()
    router.push(href)
  }

  const menuTitle = effectiveCanEdit
    ? sprintf(
        /* translators: %s: họ tên thành viên */
        __('Sửa nhanh: %s', 'laca'),
        person.full_name
      )
    : sprintf(
        /* translators: %s: họ tên thành viên */
        __('Đề xuất cho: %s', 'laca'),
        person.full_name
      )

  // Desktop positioned dropdown (if anchorRect available & viewport >= 640px), mobile bottom sheet
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640
  const desktopStyle =
    isDesktop && quickActionMenu.anchorRect
      ? {
          top: `${Math.min(
            Math.max(12, quickActionMenu.anchorRect.bottom + 6),
            window.innerHeight - 380
          )}px`,
          left: `${Math.min(
            Math.max(12, quickActionMenu.anchorRect.left),
            window.innerWidth - 296
          )}px`
        }
      : undefined

  return createPortal(
    <div
      className={`fixed inset-0 z-55 ${
        desktopStyle
          ? 'bg-transparent'
          : 'flex items-end justify-center sm:items-center sm:p-4'
      }`}>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng bảng thao tác nhanh', 'laca')}
        disabled={busy}
        onClick={closeQuickActionMenu}
        className={`fixed inset-0 cursor-default border-0 ${
          desktopStyle ? 'bg-transparent' : 'bg-black/45'
        }`}
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-label={menuTitle}
        data-testid='quick-action-menu'
        style={desktopStyle}
        className={`vui-card relative z-10 border border-line-strong bg-raised shadow-2xl ${
          desktopStyle
            ? 'fixed w-72 rounded-xl p-2'
            : 'w-full max-w-md rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-xl'
        }`}>
        <div className='mb-1.5 flex items-center justify-between gap-2 border-b border-line px-2 py-1.5'>
          <p className='truncate font-display text-sm font-bold text-ink'>
            {person.full_name}
          </p>
          <button
            type='button'
            onClick={closeQuickActionMenu}
            disabled={busy}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>

        {errMsg && (
          <p
            role='alert'
            className='mx-2 my-1.5 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger'>
            {errMsg}
          </p>
        )}

        {confirmDelete ? (
          <div className='space-y-3 p-2'>
            <p className='text-sm leading-relaxed text-ink'>
              {sprintf(
                /* translators: 1: họ tên, 2: số mối quan hệ bị gỡ */
                __(
                  'Bạn chắc chắn muốn xoá "%1$s" và gỡ %2$d mối quan hệ liên quan? Bạn có thể bấm Hoàn tác trong 10 giây sau khi xoá.',
                  'laca'
                ),
                person.full_name,
                relCount
              )}
            </p>
            <div className='flex justify-end gap-2'>
              <button
                type='button'
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'>
                {__('Huỷ', 'laca')}
              </button>
              <button
                type='button'
                disabled={busy}
                data-testid='quick-delete-confirm-btn'
                onClick={() => void handleDeleteConfirmed()}
                className='vui-btn'
                data-variant='danger'
                data-size='sm'>
                {busy ? __('Đang xoá…', 'laca') : __('Xoá thành viên', 'laca')}
              </button>
            </div>
          </div>
        ) : effectiveCanEdit ? (
          <div className='flex flex-col gap-0.5'>
            <button
              type='button'
              data-testid='quick-menu-edit-info'
              onClick={() => openQuickEdit(person, 'info')}
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <Pencil
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Sửa thông tin nhanh', 'laca')}</span>
            </button>

            <button
              type='button'
              data-testid='quick-menu-edit-relations'
              onClick={() => openQuickEdit(person, 'relations')}
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <Link2
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Sửa quan hệ', 'laca')}</span>
            </button>

            <div className='my-1 h-px bg-line' aria-hidden='true' />

            <button
              type='button'
              onClick={() =>
                openQuickAdd(
                  'child',
                  person,
                  quickActionMenu.defaultSpouseId ?? null
                )
              }
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <UserPlus
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Thêm con', 'laca')}</span>
            </button>

            <button
              type='button'
              onClick={() => openQuickAdd('spouse', person)}
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <Heart
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Thêm vợ/chồng', 'laca')}</span>
            </button>

            {parentsCount < 2 && canAddParent && (
              <button
                type='button'
                onClick={() => openQuickAdd('parent', person)}
                className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
                <ArrowUpCircle
                  className='size-4 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span>{__('Thêm cha/mẹ', 'laca')}</span>
              </button>
            )}

            {parentsCount > 0 && (
              <button
                type='button'
                onClick={() => openQuickAdd('sibling', person)}
                className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
                <Users
                  className='size-4 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span>{__('Thêm anh/chị/em', 'laca')}</span>
              </button>
            )}

            <button
              type='button'
              disabled={busy}
              onClick={() => void handleToggleAlive()}
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              {person.is_deceased ? (
                <>
                  <HeartHandshake
                    className='size-4 shrink-0 text-emerald-700'
                    aria-hidden='true'
                  />
                  <span>{__('Đánh dấu còn sống', 'laca')}</span>
                </>
              ) : (
                <>
                  <Flame
                    className='size-4 shrink-0 text-amber-700'
                    aria-hidden='true'
                  />
                  <span>{__('Đánh dấu đã mất', 'laca')}</span>
                </>
              )}
            </button>

            <button
              type='button'
              onClick={() => {
                closeQuickActionMenu()
                router.push(`/dashboard/members/${person.id}/edit`)
              }}
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <ExternalLink
                className='size-4 shrink-0 text-ink-muted'
                aria-hidden='true'
              />
              <span>{__('Sửa đầy đủ', 'laca')}</span>
            </button>

            {effectiveCanDelete && (
              <>
                <div className='my-1 h-px bg-line' aria-hidden='true' />

                <button
                  type='button'
                  data-testid='quick-menu-delete-person'
                  onClick={() => setConfirmDelete(true)}
                  className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger-soft'>
                  <Trash2 className='size-4 shrink-0' aria-hidden='true' />
                  <span>{__('Xoá thành viên', 'laca')}</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className='flex flex-col gap-0.5'>
            <button
              type='button'
              onClick={() =>
                navigateContribute(
                  buildContributeHref({ relatedId: person.id, kind: 'child' })
                )
              }
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <UserPlus
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Đề xuất thêm con', 'laca')}</span>
            </button>

            <button
              type='button'
              onClick={() =>
                navigateContribute(
                  buildContributeHref({ relatedId: person.id, kind: 'spouse' })
                )
              }
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <Heart
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{__('Đề xuất thêm vợ/chồng', 'laca')}</span>
            </button>

            {parentsCount < 2 && (
              <button
                type='button'
                onClick={() =>
                  navigateContribute(
                    buildContributeHref({
                      relatedId: person.id,
                      kind: 'parent'
                    })
                  )
                }
                className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
                <ArrowUpCircle
                  className='size-4 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span>{__('Đề xuất thêm cha/mẹ', 'laca')}</span>
              </button>
            )}

            {parentsCount > 0 && (
              <button
                type='button'
                onClick={() =>
                  navigateContribute(
                    buildContributeHref({
                      relatedId: person.id,
                      kind: 'sibling'
                    })
                  )
                }
                className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
                <Users
                  className='size-4 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span>{__('Đề xuất thêm anh/chị/em', 'laca')}</span>
              </button>
            )}

            {!person.is_deceased && (
              <button
                type='button'
                onClick={() =>
                  navigateContribute(
                    buildContributeHref({ editId: person.id, deceased: true })
                  )
                }
                className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
                <Flame
                  className='size-4 shrink-0 text-amber-700'
                  aria-hidden='true'
                />
                <span>{__('Báo người này đã mất', 'laca')}</span>
              </button>
            )}

            <button
              type='button'
              onClick={() =>
                navigateContribute(buildContributeHref({ editId: person.id }))
              }
              className='flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-fill'>
              <ExternalLink
                className='size-4 shrink-0 text-ink-muted'
                aria-hidden='true'
              />
              <span>{__('Đề xuất sửa thông tin', 'laca')}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
