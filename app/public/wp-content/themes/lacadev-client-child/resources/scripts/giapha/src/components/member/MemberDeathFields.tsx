'use client'

import { __, sprintf } from '@wordpress/i18n'
import { AnimatePresence, m } from 'framer-motion'
import { LocateFixed, MapPin } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { parseCoordinateInput } from '@/components/map/geo'
import GravePhotoManager, {
  type QueuedGravePhoto
} from '@/components/media/GravePhotoManager'
import { useI18n } from '@/lib/i18n/useI18n'
import { formatTimeWithCanChi } from '@/utils/canChiHour'
import { MAX_NOTE } from '@/utils/limits'
import { hasLeapMonth } from '@/utils/memberFormHelpers'

const MapPickerModal = lazy(() => import('@/components/map/MapPickerModal'))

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
  personId?: string
  personName?: string
  queuedGravePhotos?: QueuedGravePhoto[]
  onQueuedGravePhotosChange?: (next: QueuedGravePhoto[]) => void
  onGravePhotosChanged?: (updatedAt?: string | null) => void
  canManageGravePhotos?: boolean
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
  personId,
  personName = '',
  queuedGravePhotos = [],
  onQueuedGravePhotosChange,
  onGravePhotosChanged,
  canManageGravePhotos = true
}: MemberDeathFieldsProps) {
  const { t } = useI18n()
  const deathCanChi = formatTimeWithCanChi(deathTime)

  const [locating, setLocating] = useState(false)
  const [geoStatus, setGeoStatus] = useState<{
    kind: 'info' | 'warning' | 'error'
    text: string
  } | null>(null)
  const [pasteInput, setPasteInput] = useState('')
  const [pasteError, setPasteError] = useState<string | null>(null)
  const [pasteSuccess, setPasteSuccess] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const handleUseCurrentLocation = () => {
    setGeoStatus(null)
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setGeoStatus({
        kind: 'error',
        text: __(
          'Định vị GPS chỉ hoạt động trên trang bảo mật HTTPS (hoặc localhost).',
          'laca'
        )
      })
      return
    }
    if (!navigator.geolocation) {
      setGeoStatus({
        kind: 'error',
        text: __('Trình duyệt không hỗ trợ định vị GPS.', 'laca')
      })
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        onGraveLatChange?.(pos.coords.latitude.toFixed(6))
        onGraveLngChange?.(pos.coords.longitude.toFixed(6))
        const acc = Math.round(pos.coords.accuracy)
        if (acc > 50) {
          setGeoStatus({
            kind: 'warning',
            text: sprintf(
              /* translators: %d: sai số định vị GPS tính bằng mét */
              __('Sai số khoảng %d m. Nên ra đứng sát mộ rồi lấy lại.', 'laca'),
              acc
            )
          })
        } else {
          setGeoStatus({
            kind: 'info',
            text: sprintf(
              /* translators: %d: sai số định vị GPS tính bằng mét */
              __('Sai số khoảng %d m', 'laca'),
              acc
            )
          })
        }
      },
      (err) => {
        setLocating(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus({
            kind: 'error',
            text: __(
              'Bạn đã từ chối quyền truy cập vị trí. Hãy bật lại trong cài đặt trình duyệt.',
              'laca'
            )
          })
        } else {
          setGeoStatus({
            kind: 'error',
            text: __(
              'Không lấy được vị trí hiện tại. Vui lòng thử lại hoặc dán link Google Maps.',
              'laca'
            )
          })
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const applyPastedCoordinate = (rawValue: string) => {
    const trimmed = rawValue.trim()
    if (!trimmed) {
      setPasteError(null)
      setPasteSuccess(false)
      return
    }
    const parsed = parseCoordinateInput(trimmed)
    if (!parsed) {
      setPasteSuccess(false)
      setPasteError(
        __(
          'Không đọc được toạ độ. Trên Google Maps: giữ tay vào vị trí mộ → chạm vào dòng số toạ độ để sao chép rồi dán vào đây.',
          'laca'
        )
      )
      return
    }
    onGraveLatChange?.(String(parsed.lat))
    onGraveLngChange?.(String(parsed.lng))
    setPasteError(null)
    setPasteSuccess(true)
  }

  const parsedCurrentLat =
    graveLat.trim() !== '' && Number.isFinite(Number(graveLat))
      ? Number(graveLat)
      : null
  const parsedCurrentLng =
    graveLng.trim() !== '' && Number.isFinite(Number(graveLng))
      ? Number(graveLng)
      : null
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
                <div className='space-y-2.5'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <span className='vui-label'>
                      {__('Tọa độ GPS mộ phần (tùy chọn)', 'laca')}
                    </span>
                    <div className='flex flex-wrap items-center gap-2'>
                      <button
                        type='button'
                        disabled={locating}
                        onClick={handleUseCurrentLocation}
                        className='vui-btn'
                        data-variant='secondary'
                        data-size='sm'>
                        <LocateFixed className='size-4' aria-hidden='true' />
                        {locating
                          ? __('Đang lấy vị trí…', 'laca')
                          : __('Lấy vị trí hiện tại', 'laca')}
                      </button>
                      <button
                        type='button'
                        data-testid='gp-open-map-picker'
                        onClick={() => setPickerOpen(true)}
                        className='vui-btn'
                        data-variant='outline'
                        data-size='sm'>
                        <MapPin className='size-4' aria-hidden='true' />
                        {__('Chọn trên bản đồ', 'laca')}
                      </button>
                    </div>
                  </div>

                  {geoStatus && (
                    <p
                      role='status'
                      className={`m-0 text-xs ${
                        geoStatus.kind === 'error'
                          ? 'text-danger'
                          : geoStatus.kind === 'warning'
                          ? 'text-amber-700'
                          : 'text-ink-muted'
                      }`}>
                      {geoStatus.text}
                    </p>
                  )}

                  <div className='vui-field'>
                    <label
                      htmlFor='member-grave-paste-coords'
                      className='vui-label text-xs'>
                      {__('Dán link Google Maps hoặc toạ độ', 'laca')}
                    </label>
                    <input
                      id='member-grave-paste-coords'
                      data-testid='gp-paste-coords-input'
                      type='text'
                      value={pasteInput}
                      placeholder={__(
                        'VD: 16.0544, 108.2022 hoặc link Google Maps dạng dài',
                        'laca'
                      )}
                      onChange={(e) => {
                        setPasteInput(e.target.value)
                        if (pasteError) setPasteError(null)
                        if (pasteSuccess) setPasteSuccess(false)
                      }}
                      onPaste={(e) => {
                        const text = e.clipboardData?.getData('text') || ''
                        if (text) {
                          window.setTimeout(() => {
                            applyPastedCoordinate(text)
                          }, 0)
                        }
                      }}
                      onBlur={(e) => applyPastedCoordinate(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          applyPastedCoordinate(pasteInput)
                        }
                      }}
                      className='vui-input w-full'
                    />
                    {pasteError && (
                      <p
                        role='alert'
                        data-testid='gp-paste-coords-error'
                        className='m-0 mt-1 text-xs text-danger'>
                        {pasteError}
                      </p>
                    )}
                    {pasteSuccess && !pasteError && (
                      <p
                        role='status'
                        className='m-0 mt-1 text-xs text-emerald-700'>
                        {__('Đã điền toạ độ từ dữ liệu dán.', 'laca')}
                      </p>
                    )}
                  </div>

                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <input
                      type='text'
                      inputMode='decimal'
                      data-testid='gp-grave-lat-input'
                      aria-label={__('Vĩ độ', 'laca')}
                      placeholder={__('Vĩ độ (VD: 20.992100)', 'laca')}
                      value={graveLat}
                      onChange={(e) => onGraveLatChange(e.target.value)}
                      className='vui-input w-full'
                    />
                    <input
                      type='text'
                      inputMode='decimal'
                      data-testid='gp-grave-lng-input'
                      aria-label={__('Kinh độ', 'laca')}
                      placeholder={__('Kinh độ (VD: 105.845200)', 'laca')}
                      value={graveLng}
                      onChange={(e) => onGraveLngChange(e.target.value)}
                      className='vui-input w-full'
                    />
                  </div>

                  {pickerOpen && (
                    <Suspense fallback={null}>
                      <MapPickerModal
                        initialLat={parsedCurrentLat}
                        initialLng={parsedCurrentLng}
                        onConfirm={(lat, lng) => {
                          onGraveLatChange(lat.toFixed(6))
                          onGraveLngChange(lng.toFixed(6))
                          setPasteError(null)
                          setPickerOpen(false)
                        }}
                        onClose={() => setPickerOpen(false)}
                      />
                    </Suspense>
                  )}
                </div>
              )}

              {canManageGravePhotos &&
                (personId || onQueuedGravePhotosChange) && (
                  <GravePhotoManager
                    personId={personId}
                    personName={personName}
                    queuedPhotos={queuedGravePhotos}
                    onQueuedPhotosChange={onQueuedGravePhotosChange}
                    onChanged={onGravePhotosChanged}
                  />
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
