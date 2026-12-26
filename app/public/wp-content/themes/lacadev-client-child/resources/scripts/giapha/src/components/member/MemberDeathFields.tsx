'use client'

import { __ } from '@wordpress/i18n'
import { AnimatePresence, m } from 'framer-motion'
import { LocateFixed, Trash2 } from 'lucide-react'

import { useI18n } from '@/lib/i18n/useI18n'
import { formatTimeWithCanChi } from '@/utils/canChiHour'
import { MAX_NOTE } from '@/utils/limits'
import { hasLeapMonth } from '@/utils/memberFormHelpers'

interface MemberDeathFieldsProps {
  isDeceased: boolean
  onDeceasedChange: (checked: boolean) => void
  deathDay: number | ''
  deathMonth: number | ''
  deathYear: number | ''
  deathTime?: string
  onDeathTimeChange?: (value: string) => void
  deathLunarDay: number | ''
  deathLunarMonth: number | ''
  deathLunarYear: number | ''
  deathLunarLeap: boolean
  onLunarLeapChange: (leap: boolean) => void
  onSolarChange: (field: 'day' | 'month' | 'year', value: string) => void
  onLunarChange: (field: 'day' | 'month' | 'year', value: string) => void
  burialPlace: string
  onBurialPlaceChange: (value: string) => void
  graveArea?: string
  onGraveAreaChange?: (value: string) => void
  graveRow?: string
  onGraveRowChange?: (value: string) => void
  graveNumber?: string
  onGraveNumberChange?: (value: string) => void
  graveLat?: string
  onGraveLatChange?: (value: string) => void
  graveLng?: string
  onGraveLngChange?: (value: string) => void
  gravePhotoPreview?: string | null
  onGravePhotoSelected?: (file: File) => void
  onGravePhotoRemove?: () => void
}

export default function MemberDeathFields({
  isDeceased,
  onDeceasedChange,
  deathDay,
  deathMonth,
  deathYear,
  deathTime = '',
  onDeathTimeChange,
  deathLunarDay,
  deathLunarMonth,
  deathLunarYear,
  deathLunarLeap,
  onLunarLeapChange,
  onSolarChange,
  onLunarChange,
  burialPlace,
  onBurialPlaceChange,
  graveArea = '',
  onGraveAreaChange,
  graveRow = '',
  onGraveRowChange,
  graveNumber = '',
  onGraveNumberChange,
  graveLat = '',
  onGraveLatChange,
  graveLng = '',
  onGraveLngChange,
  gravePhotoPreview = null,
  onGravePhotoSelected,
  onGravePhotoRemove
}: MemberDeathFieldsProps) {
  const { t } = useI18n()
  const deathCanChi = formatTimeWithCanChi(deathTime)

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onGraveLatChange?.(pos.coords.latitude.toFixed(6))
        onGraveLngChange?.(pos.coords.longitude.toFixed(6))
      },
      () => {
        // Không thể lấy vị trí (người dùng từ chối hoặc trình duyệt không cấp quyền).
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }
  return (
    <div className='rounded-lg border border-line bg-fill p-5 md:col-span-2'>
      <div className='flex flex-col gap-4'>
        <label
          htmlFor='member-is-deceased'
          className='vui-check text-sm font-medium'>
          <input
            id='member-is-deceased'
            type='checkbox'
            checked={isDeceased}
            onChange={(e) => onDeceasedChange(e.target.checked)}
            className='vui-checkbox'
          />
          {t('deceasedStatus')}
        </label>
      </div>

      <AnimatePresence>
        {isDeceased && (
          <m.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className='mt-5 overflow-hidden'>
            <p className='vui-hint mb-4'>{t('dateHint')}</p>

            <div className='flex flex-col gap-5'>
              {/* Lunar Date */}
              <div className='vui-field'>
                <label
                  id='member-lunar-death-date-label'
                  htmlFor='member-lunar-death-day'
                  className='vui-label'>
                  {t('lunarDeathDate')}
                </label>
                <div
                  role='group'
                  aria-labelledby='member-lunar-death-date-label'
                  className='grid grid-cols-3 gap-3'>
                  <input
                    id='member-lunar-death-day'
                    type='number'
                    step='1'
                    aria-label={t('day')}
                    placeholder={t('day')}
                    min='1'
                    max='30'
                    value={deathLunarDay}
                    onChange={(e) => onLunarChange('day', e.target.value)}
                    className='vui-input w-full'
                  />
                  <input
                    type='number'
                    step='1'
                    aria-label={t('month')}
                    placeholder={t('month')}
                    min='1'
                    max='12'
                    value={deathLunarMonth}
                    onChange={(e) => onLunarChange('month', e.target.value)}
                    className='vui-input w-full'
                  />
                  <input
                    type='number'
                    step='1'
                    aria-label={t('year')}
                    min='1000'
                    max='9999'
                    placeholder={t('year')}
                    value={deathLunarYear}
                    onChange={(e) => onLunarChange('year', e.target.value)}
                    className='vui-input w-full'
                  />
                </div>
                {hasLeapMonth(deathLunarMonth, deathLunarYear) && (
                  <label
                    htmlFor='member-death-lunar-leap'
                    className='vui-check mt-1 text-sm'>
                    <input
                      id='member-death-lunar-leap'
                      type='checkbox'
                      checked={deathLunarLeap}
                      onChange={(e) => onLunarLeapChange(e.target.checked)}
                      className='vui-checkbox'
                    />
                    {t('lunarLeapMonth')}
                  </label>
                )}
              </div>

              {/* Solar Date */}
              <div className='vui-field'>
                <label
                  id='member-death-date-label'
                  htmlFor='member-death-day'
                  className='vui-label'>
                  {t('solarDeathDate')}
                </label>
                <div
                  role='group'
                  aria-labelledby='member-death-date-label'
                  className='grid grid-cols-3 gap-3'>
                  <input
                    id='member-death-day'
                    type='number'
                    step='1'
                    aria-label={t('day')}
                    placeholder={t('day')}
                    min='1'
                    max='31'
                    value={deathDay}
                    onChange={(e) => onSolarChange('day', e.target.value)}
                    className='vui-input w-full'
                  />
                  <input
                    type='number'
                    step='1'
                    aria-label={t('month')}
                    placeholder={t('month')}
                    min='1'
                    max='12'
                    value={deathMonth}
                    onChange={(e) => onSolarChange('month', e.target.value)}
                    className='vui-input w-full'
                  />
                  <input
                    type='number'
                    step='1'
                    aria-label={t('year')}
                    min='1000'
                    max='9999'
                    placeholder={t('year')}
                    value={deathYear}
                    onChange={(e) => onSolarChange('year', e.target.value)}
                    className='vui-input w-full'
                  />
                </div>
              </div>

              {/* Burial place + Grave details */}
              {onDeathTimeChange && (
                <div className='vui-field'>
                  <label htmlFor='member-death-time' className='vui-label'>
                    {__('Giờ mất (tùy chọn)', 'laca')}
                  </label>
                  <div className='flex flex-wrap items-center gap-3'>
                    <input
                      id='member-death-time'
                      type='time'
                      value={deathTime}
                      onChange={(e) => onDeathTimeChange(e.target.value)}
                      className='vui-input w-36'
                    />
                    {deathCanChi && (
                      <span className='gp-badge gp-badge--gen'>
                        {deathCanChi}
                      </span>
                    )}
                  </div>
                  <p className='vui-hint'>
                    {__(
                      'Giờ mất chỉ lưu hiển thị tham khảo, không làm thay đổi ngày giỗ âm lịch.',
                      'laca'
                    )}
                  </p>
                </div>
              )}

              <div className='vui-field'>
                <label htmlFor='member-burial-place' className='vui-label'>
                  {t('burialPlace')}
                </label>
                <input
                  id='member-burial-place'
                  type='text'
                  placeholder={t('burialPlacePlaceholder')}
                  maxLength={MAX_NOTE}
                  value={burialPlace}
                  onChange={(e) => onBurialPlaceChange(e.target.value)}
                  className='vui-input w-full'
                />
              </div>

              {onGraveAreaChange && (
                <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                  <div className='vui-field'>
                    <label htmlFor='member-grave-area' className='vui-label'>
                      {__('Khu mộ', 'laca')}
                    </label>
                    <input
                      id='member-grave-area'
                      type='text'
                      maxLength={100}
                      value={graveArea}
                      onChange={(e) => onGraveAreaChange(e.target.value)}
                      placeholder={__('VD: Khu A', 'laca')}
                      className='vui-input w-full'
                    />
                  </div>
                  <div className='vui-field'>
                    <label htmlFor='member-grave-row' className='vui-label'>
                      {__('Hàng', 'laca')}
                    </label>
                    <input
                      id='member-grave-row'
                      type='text'
                      maxLength={50}
                      value={graveRow}
                      onChange={(e) => onGraveRowChange?.(e.target.value)}
                      placeholder={__('VD: Hàng 2', 'laca')}
                      className='vui-input w-full'
                    />
                  </div>
                  <div className='vui-field'>
                    <label htmlFor='member-grave-number' className='vui-label'>
                      {__('Số mộ', 'laca')}
                    </label>
                    <input
                      id='member-grave-number'
                      type='text'
                      maxLength={50}
                      value={graveNumber}
                      onChange={(e) => onGraveNumberChange?.(e.target.value)}
                      placeholder={__('VD: 05', 'laca')}
                      className='vui-input w-full'
                    />
                  </div>
                </div>
              )}

              {onGraveLatChange && onGraveLngChange && (
                <div className='space-y-2'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <span className='vui-label'>
                      {__('Tọa độ GPS mộ phần (tùy chọn)', 'laca')}
                    </span>
                    <button
                      type='button'
                      onClick={handleUseCurrentLocation}
                      className='vui-btn'
                      data-variant='secondary'
                      data-size='sm'>
                      <LocateFixed className='size-4' aria-hidden='true' />
                      {__('Lấy vị trí hiện tại', 'laca')}
                    </button>
                  </div>
                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <input
                      type='text'
                      inputMode='decimal'
                      aria-label={__('Vĩ độ', 'laca')}
                      placeholder={__('Vĩ độ (VD: 20.992100)', 'laca')}
                      value={graveLat}
                      onChange={(e) => onGraveLatChange(e.target.value)}
                      className='vui-input w-full'
                    />
                    <input
                      type='text'
                      inputMode='decimal'
                      aria-label={__('Kinh độ', 'laca')}
                      placeholder={__('Kinh độ (VD: 105.845200)', 'laca')}
                      value={graveLng}
                      onChange={(e) => onGraveLngChange(e.target.value)}
                      className='vui-input w-full'
                    />
                  </div>
                </div>
              )}

              {onGravePhotoSelected && (
                <div className='vui-field'>
                  <label htmlFor='member-grave-photo' className='vui-label'>
                    {__('Ảnh phần mộ (tùy chọn)', 'laca')}
                  </label>
                  <input
                    id='member-grave-photo'
                    type='file'
                    accept='image/jpeg,image/png,image/webp'
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) onGravePhotoSelected(f)
                    }}
                    className='vui-input w-full py-2 text-sm'
                  />
                  {gravePhotoPreview && (
                    <div className='mt-2 flex items-center gap-3'>
                      <img
                        src={gravePhotoPreview}
                        alt={__('Ảnh phần mộ xem trước', 'laca')}
                        className='h-20 w-28 rounded-lg border border-line object-cover'
                      />
                      {onGravePhotoRemove && (
                        <button
                          type='button'
                          onClick={onGravePhotoRemove}
                          className='vui-btn'
                          data-variant='quiet'
                          data-size='sm'>
                          <Trash2 className='size-4' aria-hidden='true' />
                          {__('Gỡ ảnh mộ', 'laca')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function DeceasedPhoneWarning() {
  const { t } = useI18n()
  return (
    <p id='member-phone-hint' className='vui-hint'>
      {t('deceasedPhone')}
    </p>
  )
}
