'use client'

import { __, sprintf } from '@wordpress/i18n'
import { forwardRef, useMemo, useState } from 'react'

import type { ChildKind, Person } from '@/types'
import {
  CO_PARENT_UNKNOWN,
  resolveCoParentRule,
  type CoParentSpouseInput,
  type ResolveCoParentResult
} from '@/utils/relationships/coParent'

export interface ChildCoParentFieldsProps {
  idPrefix: string
  anchor: Pick<Person, 'id' | 'full_name' | 'gender' | 'is_deceased'>
  spouses: ReadonlyArray<CoParentSpouseInput>
  allPersons?: ReadonlyArray<
    Pick<Person, 'id' | 'full_name' | 'gender' | 'birth_year'>
  >
  childKind: ChildKind
  selectedValue: string
  onChildKindChange: (kind: ChildKind, nextDefaultValue: string) => void
  onSelectedValueChange: (value: string) => void
  showError?: boolean
  disabled?: boolean
  singleSpouseCheckboxTestId?: string
}

const ChildCoParentFields = forwardRef<
  HTMLSelectElement | null,
  ChildCoParentFieldsProps
>(function ChildCoParentFields(
  {
    idPrefix,
    anchor,
    spouses,
    allPersons,
    childKind,
    selectedValue,
    onChildKindChange,
    onSelectedValueChange,
    showError = false,
    disabled = false,
    singleSpouseCheckboxTestId
  },
  selectRef
) {
  const [roiFilter, setRoiFilter] = useState('')

  const rule: ResolveCoParentResult = useMemo(
    () =>
      resolveCoParentRule({
        anchor,
        spouses,
        childKind,
        selectedValue,
        allPersons
      }),
    [anchor, spouses, childKind, selectedValue, allPersons]
  )

  const filteredRoiOptions = useMemo(() => {
    if (childKind !== 'roi') return rule.options
    const q = roiFilter.trim().toLowerCase()
    if (!q) return rule.options
    return rule.options.filter(
      (opt) =>
        opt.value === CO_PARENT_UNKNOWN ||
        opt.value === selectedValue ||
        opt.label.toLowerCase().includes(q)
    )
  }, [childKind, roiFilter, rule.options, selectedValue])

  const handleKindChange = (nextKind: ChildKind) => {
    const nextRule = resolveCoParentRule({
      anchor,
      spouses,
      childKind: nextKind,
      selectedValue: '',
      allPersons
    })
    setRoiFilter('')
    onChildKindChange(nextKind, nextRule.defaultValue)
  }

  const hasError = Boolean(showError && rule.mode === 'required' && rule.error)

  return (
    <div className='space-y-3'>
      {/* Ô chọn Loại con */}
      <div className='vui-field'>
        <label
          htmlFor={`${idPrefix}-child-kind`}
          className='mb-1 block text-sm font-medium text-ink'>
          {__('Loại con', 'laca')}
        </label>
        <div className='vui-select-wrap'>
          <select
            id={`${idPrefix}-child-kind`}
            data-testid={`${idPrefix}-child-kind`}
            disabled={disabled}
            value={childKind}
            onChange={(e) => handleKindChange(e.target.value as ChildKind)}
            className='vui-select w-full'>
            <option value='ruot'>{__('Con ruột', 'laca')}</option>
            <option value='nuoi'>{__('Con nuôi', 'laca')}</option>
            <option value='roi'>{__('Con rơi (ngoài giá thú)', 'laca')}</option>
          </select>
        </div>
      </div>

      {/* Chế độ AUTO: 1 vợ/chồng đang chung sống */}
      {rule.mode === 'auto' && rule.autoBanner && (
        <div
          data-testid={`${idPrefix}-coparent-auto`}
          className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-fill/40 px-3 py-2.5 text-sm'>
          <label className='vui-check min-h-9 text-sm font-medium text-ink'>
            <input
              type='checkbox'
              data-testid={
                singleSpouseCheckboxTestId ?? `${idPrefix}-single-spouse-check`
              }
              checked
              disabled={disabled}
              onChange={(e) => {
                if (!e.target.checked) {
                  handleKindChange('roi')
                }
              }}
              className='vui-checkbox size-5'
            />
            <span>{rule.autoBanner}</span>
          </label>
          {rule.notThisSpouseLabel && (
            <button
              type='button'
              disabled={disabled}
              data-testid={`${idPrefix}-not-this-spouse`}
              onClick={() => handleKindChange('roi')}
              className='vui-btn text-xs'
              data-variant='quiet'
              data-size='sm'>
              {rule.notThisSpouseLabel}
            </button>
          )}
        </div>
      )}

      {/* Chế độ REQUIRED: bắt chọn cha/mẹ còn lại */}
      {rule.mode === 'required' && (
        <div className='vui-field'>
          <label
            htmlFor={`${idPrefix}-coparent`}
            className='mb-1 block text-sm font-medium text-ink'>
            {childKind === 'nuoi'
              ? __('Người cùng nhận nuôi', 'laca')
              : sprintf(
                  /* translators: %s: Mẹ / Cha / Cha/mẹ còn lại */
                  __('%s của người con', 'laca'),
                  rule.coParentRoleLabel
                )}
            <span className='text-danger'> *</span>
          </label>

          {childKind === 'roi' && rule.options.length > 6 && (
            <input
              type='search'
              disabled={disabled}
              value={roiFilter}
              onChange={(e) => setRoiFilter(e.target.value)}
              placeholder={sprintf(
                /* translators: %s: Mẹ / Cha / Cha/mẹ còn lại */
                __('Tìm nhanh %s có sẵn trong gia phả…', 'laca'),
                rule.coParentRoleLabel.toLowerCase()
              )}
              aria-label={__('Lọc danh sách cha/mẹ có sẵn', 'laca')}
              className='vui-input mb-2 w-full text-sm'
            />
          )}

          <div className='vui-select-wrap'>
            <select
              ref={selectRef}
              id={`${idPrefix}-coparent`}
              data-testid={`${idPrefix}-coparent`}
              disabled={disabled}
              aria-invalid={hasError ? 'true' : undefined}
              aria-describedby={
                hasError ? `${idPrefix}-coparent-error` : undefined
              }
              value={selectedValue}
              onChange={(e) => onSelectedValueChange(e.target.value)}
              className={`vui-select w-full ${
                hasError
                  ? '!border-danger ring-2 ring-danger/30 focus:!border-danger'
                  : ''
              }`}>
              <option value=''>
                {childKind === 'nuoi'
                  ? __('— Chọn người cùng nhận nuôi —', 'laca')
                  : sprintf(
                      /* translators: %s: Mẹ / Cha / Cha/mẹ còn lại */
                      __('— Chọn %s của người con —', 'laca'),
                      rule.coParentRoleLabel.toLowerCase()
                    )}
              </option>
              {filteredRoiOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasError && rule.error && (
            <p
              id={`${idPrefix}-coparent-error`}
              data-testid={`${idPrefix}-coparent-error`}
              role='alert'
              className='mt-1.5 text-sm font-medium text-danger'>
              {rule.error}
            </p>
          )}
        </div>
      )}
    </div>
  )
})

export default ChildCoParentFields
