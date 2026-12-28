'use client'

import { __, sprintf } from '@wordpress/i18n'
import { UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useMemberListView } from '@/context/useMemberListView'
import { quickAddPerson, type QuickAddRelationKind } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Gender, Person } from '@/types'
import { formatBirthOrderHint } from '@/utils/kinship/householdRank'
import { memberSearchCache } from '@/utils/memberSearchCache'
import {
  buildQuickAddPayload,
  pickDefaultOtherParentId,
  suggestChildNamePrefix,
  suggestNextBirthOrder,
  suggestNextSpouseOrder
} from '@/utils/quickEditHelpers'
import { spouseRoleLabel } from '@/utils/spouseLabel'
import type { AdjacencyLists } from '@/utils/treeHelpers'

interface QuickAddModalProps {
  adj: AdjacencyLists
}

export default function QuickAddModal({ adj }: QuickAddModalProps) {
  const { quickAddModal, closeQuickAdd, showUndoToast, focusPersonOnCanvas } =
    useMemberListView()
  const { refresh } = useSnapshot()

  const anchor = quickAddModal?.anchor ?? null
  const kind: QuickAddRelationKind = quickAddModal?.kind ?? 'child'

  const spouses = useMemo(
    () => (anchor ? adj.spousesByPersonId.get(anchor.id) ?? [] : []),
    [anchor, adj]
  )

  const existingChildren = useMemo(() => {
    if (!anchor) return [] as Person[]
    if (kind === 'child') {
      return adj.childrenByPersonId.get(anchor.id) ?? []
    }
    if (kind === 'sibling') {
      const pars = adj.parentsByPersonId.get(anchor.id) ?? []
      if (pars.length === 0) return [anchor]
      return adj.childrenByPersonId.get(pars[0].id) ?? [anchor]
    }
    return []
  }, [anchor, kind, adj])

  const [fullName, setFullName] = useState('')
  const [gender, setGender] = useState<Gender>('male')
  const [birthOrder, setBirthOrder] = useState<number | ''>('')
  const [birthYear, setBirthYear] = useState<number | ''>('')
  const [isDeceased, setIsDeceased] = useState(false)
  const [isInLaw, setIsInLaw] = useState(true)
  const [otherParentId, setOtherParentId] = useState('')
  const [spouseOrder, setSpouseOrder] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [addedCount, setAddedCount] = useState(0)
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!quickAddModal || !anchor) return
    const defaultGender: Gender =
      kind === 'spouse'
        ? anchor.gender === 'male'
          ? 'female'
          : 'male'
        : 'male'
    const prefix =
      kind === 'child' || kind === 'sibling'
        ? suggestChildNamePrefix(anchor)
        : ''
    const nextOrder =
      kind === 'child' || kind === 'sibling'
        ? suggestNextBirthOrder(existingChildren)
        : ''
    const defaultSpouse =
      kind === 'child'
        ? pickDefaultOtherParentId(spouses, quickAddModal.defaultOtherParentId)
        : ''

    setFullName(prefix)
    setGender(defaultGender)
    setBirthOrder(nextOrder)
    setBirthYear('')
    setIsDeceased(false)
    setIsInLaw(kind === 'spouse')
    setOtherParentId(defaultSpouse)
    setSpouseOrder(
      kind === 'spouse'
        ? suggestNextSpouseOrder(spouses.length, defaultGender)
        : ''
    )
    setError(null)
    setAddedCount(0)

    const tmr = window.setTimeout(() => {
      nameInputRef.current?.focus()
      const len = prefix.length
      if (len > 0) {
        nameInputRef.current?.setSelectionRange(len, len)
      }
    }, 30)
    return () => window.clearTimeout(tmr)
    // Only reset when modal opens for a new anchor/kind
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickAddModal])

  useEffect(() => {
    if (!quickAddModal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) closeQuickAdd()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [quickAddModal, saving, closeQuickAdd])

  if (typeof document === 'undefined' || !quickAddModal || !anchor) {
    return null
  }

  const mustChooseOtherParent = kind === 'child' && spouses.length >= 2

  const modalHeading = (() => {
    if (kind === 'child') {
      /* translators: %s: họ tên cha/mẹ */
      return sprintf(__('Thêm con cho %s', 'laca'), anchor.full_name)
    }
    if (kind === 'spouse') {
      /* translators: %s: họ tên người được thêm vợ/chồng */
      return sprintf(__('Thêm vợ/chồng cho %s', 'laca'), anchor.full_name)
    }
    if (kind === 'parent') {
      /* translators: %s: họ tên người con */
      return sprintf(__('Thêm cha/mẹ cho %s', 'laca'), anchor.full_name)
    }
    return sprintf(
      /* translators: %s: họ tên người anh/chị/em */
      __('Thêm anh/chị/em cùng cha mẹ với %s', 'laca'),
      anchor.full_name
    )
  })()

  const handleSubmit = async (keepOpen: boolean) => {
    setError(null)
    const cleanName = fullName.trim()
    if (!cleanName || cleanName === 'Hà') {
      setError(__('Vui lòng nhập đầy đủ họ và tên.', 'laca'))
      nameInputRef.current?.focus()
      return
    }
    if (mustChooseOtherParent && otherParentId === '') {
      setError(
        __(
          'Vui lòng chọn mẹ/cha của người con (hoặc chọn "Chưa rõ mẹ/cha").',
          'laca'
        )
      )
      return
    }

    setSaving(true)
    try {
      const payload = buildQuickAddPayload(kind, anchor.id, {
        fullName: cleanName,
        gender,
        birthOrder,
        birthYear,
        isDeceased,
        isInLaw,
        otherParentId: otherParentId === '__none__' ? '' : otherParentId,
        spouseOrder
      })
      const created = await quickAddPerson(payload)
      memberSearchCache.clear()
      await refresh()

      const createdPerson = created.person
      focusPersonOnCanvas(createdPerson.id)
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên mới thêm */
          __('Đã thêm "%s" vào gia phả.', 'laca'),
          createdPerson.full_name
        ),
        {
          type: 'delete_created',
          personId: createdPerson.id,
          fullName: createdPerson.full_name
        }
      )

      if (keepOpen) {
        const prefix =
          kind === 'child' || kind === 'sibling'
            ? suggestChildNamePrefix(anchor)
            : ''
        setAddedCount((c) => c + 1)
        setFullName(prefix)
        setBirthOrder((prev) => (typeof prev === 'number' ? prev + 1 : prev))
        setBirthYear('')
        setIsDeceased(false)
        if (kind === 'spouse') {
          setSpouseOrder(
            suggestNextSpouseOrder(spouses.length + addedCount + 1, gender)
          )
        }
        window.setTimeout(() => {
          nameInputRef.current?.focus()
          if (prefix.length > 0) {
            nameInputRef.current?.setSelectionRange(
              prefix.length,
              prefix.length
            )
          }
        }, 30)
      } else {
        closeQuickAdd()
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể thêm thành viên. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setSaving(false)
    }
  }

  const orderHint = formatBirthOrderHint(birthOrder)

  return createPortal(
    <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng hộp thoại thêm nhanh', 'laca')}
        disabled={saving}
        onClick={closeQuickAdd}
        className='fixed inset-0 cursor-default border-0 bg-black/50'
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='quick-add-modal-title'
        data-testid='quick-add-modal'
        className='vui-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-raised p-5 shadow-2xl sm:rounded-xl'>
        <div className='mb-4 flex items-start justify-between gap-3'>
          <div>
            <h2
              id='quick-add-modal-title'
              className='flex items-center gap-2 font-display text-lg font-bold text-ink'>
              <UserPlus
                className='size-5 shrink-0 text-primary'
                aria-hidden='true'
              />
              <span>{modalHeading}</span>
            </h2>
            {addedCount > 0 && (
              <p className='mt-1 text-xs font-medium text-emerald-700'>
                {sprintf(
                  /* translators: %d: số thành viên vừa thêm trong phiên */
                  __('Đã thêm %d người — tiếp tục nhập người kế tiếp.', 'laca'),
                  addedCount
                )}
              </p>
            )}
          </div>
          <button
            type='button'
            onClick={closeQuickAdd}
            disabled={saving}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn shrink-0'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleSubmit(false)
          }}
          className='space-y-4'>
          {kind === 'child' && spouses.length === 1 && (
            <label className='vui-check min-h-11 rounded-lg border border-line bg-fill/40 px-3 py-2 text-sm'>
              <input
                type='checkbox'
                data-testid='qa-single-spouse-checkbox'
                checked={otherParentId === spouses[0].person.id}
                onChange={(e) =>
                  setOtherParentId(
                    e.target.checked ? spouses[0].person.id : '__none__'
                  )
                }
                className='vui-checkbox size-5'
              />
              <span>
                {spouses[0].person.gender === 'female'
                  ? sprintf(
                      /* translators: %s: tên người mẹ */
                      __('Là con của bà %s', 'laca'),
                      spouses[0].person.full_name
                    )
                  : spouses[0].person.gender === 'male'
                  ? sprintf(
                      /* translators: %s: tên người cha */
                      __('Là con của ông %s', 'laca'),
                      spouses[0].person.full_name
                    )
                  : sprintf(
                      /* translators: %s: tên vợ/chồng */
                      __('Cũng là con của %s', 'laca'),
                      spouses[0].person.full_name
                    )}
              </span>
            </label>
          )}

          {kind === 'child' && spouses.length >= 2 && (
            <div>
              <label
                htmlFor='qa-other-parent'
                className='mb-1 block text-sm font-medium text-ink'>
                {anchor.gender === 'female'
                  ? __('Cha của người con', 'laca')
                  : __('Mẹ của người con', 'laca')}
                <span className='text-danger'> *</span>
              </label>
              <select
                id='qa-other-parent'
                value={otherParentId}
                onChange={(e) => setOtherParentId(e.target.value)}
                className='vui-select w-full'>
                <option value=''>
                  {__('— Chọn mẹ/cha của người con —', 'laca')}
                </option>
                {spouses.map((s, idx) => {
                  const lbl = spouseRoleLabel({
                    note: s.note,
                    spouseGender: s.person.gender,
                    spouseCount: spouses.length,
                    orderIndex: idx
                  })
                  return (
                    <option key={s.person.id} value={s.person.id}>
                      {`${s.person.full_name} (${lbl})`}
                    </option>
                  )
                })}
                <option value='__none__'>
                  {__('Chưa rõ (chỉ gắn với người này)', 'laca')}
                </option>
              </select>
            </div>
          )}

          {kind === 'spouse' && (
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div>
                <label
                  htmlFor='qa-spouse-order'
                  className='mb-1 block text-sm font-medium text-ink'>
                  {__('Thứ bậc hôn nhân', 'laca')}
                </label>
                <select
                  id='qa-spouse-order'
                  value={spouseOrder}
                  onChange={(e) => setSpouseOrder(e.target.value)}
                  className='vui-select w-full'>
                  <option value=''>{__('— Không ghi —', 'laca')}</option>
                  <option value='Vợ cả'>{__('Vợ cả', 'laca')}</option>
                  <option value='Vợ hai'>{__('Vợ hai', 'laca')}</option>
                  <option value='Vợ ba'>{__('Vợ ba', 'laca')}</option>
                  <option value='Vợ kế'>{__('Vợ kế', 'laca')}</option>
                  <option value='Chồng'>{__('Chồng', 'laca')}</option>
                </select>
              </div>
              <div className='flex items-end pb-2'>
                <label className='vui-check text-sm'>
                  <input
                    type='checkbox'
                    checked={isInLaw}
                    onChange={(e) => setIsInLaw(e.target.checked)}
                    className='vui-checkbox'
                  />
                  <span>
                    {__('Là dâu/rể (không cùng huyết thống)', 'laca')}
                  </span>
                </label>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor='qa-fullname'
              className='mb-1 block text-sm font-medium text-ink'>
              {__('Họ và tên', 'laca')} <span className='text-danger'>*</span>
            </label>
            <input
              ref={nameInputRef}
              id='qa-fullname'
              type='text'
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={__('Ví dụ: Hà Văn Minh', 'laca')}
              className='vui-input w-full text-base'
            />
          </div>

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
            <div>
              <label
                htmlFor='qa-gender'
                className='mb-1 block text-sm font-medium text-ink'>
                {__('Giới tính', 'laca')}
              </label>
              <select
                id='qa-gender'
                value={gender}
                onChange={(e) => {
                  const next = e.target.value as Gender
                  setGender(next)
                  if (kind === 'spouse') {
                    setSpouseOrder(
                      suggestNextSpouseOrder(spouses.length + addedCount, next)
                    )
                  }
                }}
                className='vui-select w-full'>
                <option value='male'>{__('Nam', 'laca')}</option>
                <option value='female'>{__('Nữ', 'laca')}</option>
                <option value='other'>{__('Khác', 'laca')}</option>
              </select>
            </div>

            {(kind === 'child' || kind === 'sibling') && (
              <div>
                <label
                  htmlFor='qa-birth-order'
                  className='mb-1 block text-sm font-medium text-ink'>
                  {__('Thứ tự con', 'laca')}
                </label>
                <input
                  id='qa-birth-order'
                  type='number'
                  min={1}
                  max={50}
                  value={birthOrder}
                  onChange={(e) =>
                    setBirthOrder(e.target.value ? Number(e.target.value) : '')
                  }
                  className='vui-input w-full'
                />
                {orderHint && (
                  <p className='mt-1 text-xs text-ink-muted'>{orderHint}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor='qa-birth-year'
                className='mb-1 block text-sm font-medium text-ink'>
                {__('Năm sinh (tuỳ chọn)', 'laca')}
              </label>
              <input
                id='qa-birth-year'
                type='number'
                min={1000}
                max={2100}
                placeholder='YYYY'
                value={birthYear}
                onChange={(e) =>
                  setBirthYear(e.target.value ? Number(e.target.value) : '')
                }
                className='vui-input w-full'
              />
            </div>
          </div>

          <label className='vui-check text-sm'>
            <input
              type='checkbox'
              checked={isDeceased}
              onChange={(e) => setIsDeceased(e.target.checked)}
              className='vui-checkbox'
            />
            <span>{__('Đã mất', 'laca')}</span>
          </label>

          {error && (
            <p
              role='alert'
              className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
              {error}
            </p>
          )}

          <div className='flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4'>
            <button
              type='button'
              disabled={saving}
              onClick={closeQuickAdd}
              className='vui-btn'
              data-variant='secondary'>
              {__('Đóng', 'laca')}
            </button>
            <button
              type='button'
              disabled={saving}
              onClick={() => void handleSubmit(true)}
              className='vui-btn'
              data-variant='secondary'>
              {__('Lưu & thêm người nữa', 'laca')}
            </button>
            <button
              type='submit'
              disabled={saving}
              className='vui-btn'
              data-variant='primary'>
              {saving ? __('Đang lưu…', 'laca') : __('Lưu', 'laca')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
