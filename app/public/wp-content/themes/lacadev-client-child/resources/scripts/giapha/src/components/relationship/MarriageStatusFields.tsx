'use client'

import { __ } from '@wordpress/i18n'

import type { MarriageStatus } from '@/types'

interface MarriageStatusFieldsProps {
  idPrefix: string
  status: MarriageStatus
  endedYear: string
  onStatusChange: (status: MarriageStatus) => void
  onEndedYearChange: (year: string) => void
  disabled?: boolean
  compact?: boolean
}

export default function MarriageStatusFields({
  idPrefix,
  status,
  endedYear,
  onStatusChange,
  onEndedYearChange,
  disabled = false,
  compact = false
}: MarriageStatusFieldsProps) {
  const currentYear = new Date().getFullYear()
  const normalizedStatus: MarriageStatus =
    status === 'widowed' || status === 'divorced' ? status : 'active'

  return (
    <div
      className={
        compact
          ? 'flex flex-wrap items-center gap-2'
          : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
      }>
      <div className={compact ? 'min-w-[150px]' : 'vui-field'}>
        <label
          htmlFor={`${idPrefix}-status`}
          className={
            compact ? 'sr-only' : 'mb-1 block text-sm font-medium text-ink'
          }>
          {__('Tình trạng hôn nhân', 'laca')}
        </label>
        <select
          id={`${idPrefix}-status`}
          data-testid={`${idPrefix}-status`}
          disabled={disabled}
          value={normalizedStatus}
          onChange={(e) => {
            const next = e.target.value as MarriageStatus
            onStatusChange(next)
            if (next === 'active') {
              onEndedYearChange('')
            }
          }}
          className={
            compact ? 'vui-select min-h-11 text-xs' : 'vui-select w-full'
          }>
          <option value='active'>{__('Đang chung sống', 'laca')}</option>
          <option value='widowed'>{__('Goá', 'laca')}</option>
          <option value='divorced'>{__('Đã ly hôn', 'laca')}</option>
        </select>
      </div>

      {normalizedStatus !== 'active' && (
        <div className={compact ? 'w-28' : 'vui-field'}>
          <label
            htmlFor={`${idPrefix}-ended-year`}
            className={
              compact ? 'sr-only' : 'mb-1 block text-sm font-medium text-ink'
            }>
            {normalizedStatus === 'divorced'
              ? __('Năm ly hôn (tuỳ chọn)', 'laca')
              : __('Năm (tuỳ chọn)', 'laca')}
          </label>
          <input
            id={`${idPrefix}-ended-year`}
            data-testid={`${idPrefix}-ended-year`}
            type='number'
            min={1000}
            max={currentYear}
            disabled={disabled}
            placeholder={__('Năm', 'laca')}
            value={endedYear}
            onChange={(e) => onEndedYearChange(e.target.value)}
            className={
              compact ? 'vui-input min-h-11 w-full text-xs' : 'vui-input w-full'
            }
          />
        </div>
      )}
    </div>
  )
}
