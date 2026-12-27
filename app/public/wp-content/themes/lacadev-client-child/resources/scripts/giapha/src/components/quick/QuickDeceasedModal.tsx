'use client'

import { __, sprintf } from '@wordpress/i18n'
import { Flame, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { useMemberListView } from '@/context/useMemberListView'
import { updatePerson } from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { formatTimeWithCanChi } from '@/utils/canChiHour'
import { solarToLunar } from '@/utils/lunarCalendar'
import { memberSearchCache } from '@/utils/memberSearchCache'

export default function QuickDeceasedModal() {
  const {
    quickDeceasedPerson,
    closeQuickDeceased,
    showUndoToast,
    highlightPerson
  } = useMemberListView()
  const { refresh } = useSnapshot()

  const [day, setDay] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [time, setTime] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!quickDeceasedPerson) return
    setDay(
      quickDeceasedPerson.death_day ? String(quickDeceasedPerson.death_day) : ''
    )
    setMonth(
      quickDeceasedPerson.death_month
        ? String(quickDeceasedPerson.death_month)
        : ''
    )
    setYear(
      quickDeceasedPerson.death_year
        ? String(quickDeceasedPerson.death_year)
        : ''
    )
    setTime(quickDeceasedPerson.death_time || '')
    setError(null)
  }, [quickDeceasedPerson])

  useEffect(() => {
    if (!quickDeceasedPerson) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) closeQuickDeceased()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [quickDeceasedPerson, saving, closeQuickDeceased])

  if (typeof document === 'undefined' || !quickDeceasedPerson) return null

  const yNum = year ? Number(year) : null
  const mNum = month ? Number(month) : null
  const dNum = day ? Number(day) : null
  const lunarPreview =
    yNum && mNum && dNum ? solarToLunar(yNum, mNum, dNum) : null
  const canChiTime = formatTimeWithCanChi(time)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)

    const previous = {
      is_deceased: Boolean(quickDeceasedPerson.is_deceased),
      death_year: quickDeceasedPerson.death_year ?? null,
      death_month: quickDeceasedPerson.death_month ?? null,
      death_day: quickDeceasedPerson.death_day ?? null,
      death_lunar_year: quickDeceasedPerson.death_lunar_year ?? null,
      death_lunar_month: quickDeceasedPerson.death_lunar_month ?? null,
      death_lunar_day: quickDeceasedPerson.death_lunar_day ?? null,
      death_time: quickDeceasedPerson.death_time ?? null
    }

    const payload: Record<string, unknown> = {
      is_deceased: true,
      death_year: yNum,
      death_month: mNum,
      death_day: dNum,
      death_time: time.trim() || null
    }
    if (lunarPreview) {
      payload.death_lunar_year = lunarPreview.year
      payload.death_lunar_month = lunarPreview.month
      payload.death_lunar_day = lunarPreview.day
    }

    try {
      await updatePerson(quickDeceasedPerson.id, payload)
      memberSearchCache.clear()
      await refresh()
      const personId = quickDeceasedPerson.id
      const personName = quickDeceasedPerson.full_name
      closeQuickDeceased()
      highlightPerson(personId)
      showUndoToast(
        sprintf(
          /* translators: %s: họ tên thành viên */
          __('Đã đánh dấu "%s" đã mất.', 'laca'),
          personName
        ),
        {
          type: 'restore_deceased',
          personId,
          fullName: personName,
          previous
        }
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật ngày mất. Vui lòng kiểm tra lại.', 'laca')
      )
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng hộp thoại đánh dấu đã mất', 'laca')}
        disabled={saving}
        onClick={closeQuickDeceased}
        className='fixed inset-0 cursor-default border-0 bg-black/50'
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='quick-deceased-title'
        className='vui-card relative z-10 w-full max-w-md rounded-t-2xl bg-raised p-5 shadow-2xl sm:rounded-xl'>
        <div className='mb-3 flex items-center justify-between gap-2'>
          <h2
            id='quick-deceased-title'
            className='flex items-center gap-2 font-display text-lg font-bold text-ink'>
            <Flame className='size-5 text-primary' aria-hidden='true' />
            <span>
              {sprintf(
                /* translators: %s: họ tên thành viên */
                __('Đánh dấu đã mất: %s', 'laca'),
                quickDeceasedPerson.full_name
              )}
            </span>
          </h2>
          <button
            type='button'
            onClick={closeQuickDeceased}
            disabled={saving}
            aria-label={__('Đóng', 'laca')}
            className='vui-btn'
            data-variant='quiet'
            data-size='sm'
            data-icon>
            <X className='size-4' aria-hidden='true' />
          </button>
        </div>

        <p className='mb-4 text-sm text-ink-muted'>
          {__(
            'Có thể bỏ trống ngày mất và bấm Lưu ngay; nếu nhập ngày dương lịch, hệ thống tự quy đổi sang ngày giỗ âm lịch.',
            'laca'
          )}
        </p>

        <form onSubmit={(e) => void handleSave(e)} className='space-y-4'>
          <div className='grid grid-cols-3 gap-2.5'>
            <div>
              <label
                htmlFor='qd-day'
                className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Ngày mất (DL)', 'laca')}
              </label>
              <input
                id='qd-day'
                type='number'
                min={1}
                max={31}
                placeholder='DD'
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className='vui-input w-full'
              />
            </div>
            <div>
              <label
                htmlFor='qd-month'
                className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Tháng mất (DL)', 'laca')}
              </label>
              <input
                id='qd-month'
                type='number'
                min={1}
                max={12}
                placeholder='MM'
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className='vui-input w-full'
              />
            </div>
            <div>
              <label
                htmlFor='qd-year'
                className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Năm mất (DL)', 'laca')}
              </label>
              <input
                id='qd-year'
                type='number'
                min={1000}
                max={2100}
                placeholder='YYYY'
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className='vui-input w-full'
              />
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-3'>
            <div>
              <label
                htmlFor='qd-time'
                className='mb-1 block text-xs font-medium text-ink-muted'>
                {__('Giờ mất (tuỳ chọn)', 'laca')}
              </label>
              <input
                id='qd-time'
                type='time'
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className='vui-input w-36'
              />
            </div>
            {canChiTime && (
              <span className='gp-badge gp-badge--gen mt-5'>{canChiTime}</span>
            )}
          </div>

          {lunarPreview && (
            <p className='rounded-lg bg-fill px-3 py-2 text-sm text-ink'>
              {sprintf(
                /* translators: 1: ngày âm, 2: tháng âm, 3: năm âm */
                __('Âm lịch tương ứng: %1$d/%2$d/%3$d', 'laca'),
                lunarPreview.day,
                lunarPreview.month,
                lunarPreview.year
              )}
            </p>
          )}

          {error && (
            <p
              role='alert'
              className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
              {error}
            </p>
          )}

          <div className='flex justify-end gap-2 pt-2'>
            <button
              type='button'
              disabled={saving}
              onClick={closeQuickDeceased}
              className='vui-btn'
              data-variant='secondary'>
              {__('Huỷ', 'laca')}
            </button>
            <button
              type='submit'
              disabled={saving}
              className='vui-btn'
              data-variant='primary'>
              {saving ? __('Đang lưu…', 'laca') : __('Lưu đã mất', 'laca')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
