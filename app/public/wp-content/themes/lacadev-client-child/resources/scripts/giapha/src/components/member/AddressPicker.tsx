'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Edit3,
  Info,
  MapPin,
  Search,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  fetchDvhcIndex,
  fetchDvhcNewProvince,
  fetchDvhcOldProvince,
  resolveDvhcCodes
} from '@/lib/api/endpoints'
import type {
  DvhcNewWardResolved,
  DvhcOldDistrict,
  DvhcOldWardResolved,
  DvhcUnit
} from '@/types'
import {
  composeResidenceText,
  filterDvhcUnits,
  resolveOldWardTargets
} from '@/utils/dvhcHelpers'
import { MAX_PRIVATE } from '@/utils/limits'

// Cache trong phiên làm việc để không gọi lặp REST cho cùng tỉnh
const cache: {
  index: { newProvinces: DvhcUnit[]; oldProvinces: DvhcUnit[] } | null
  newProv: Map<
    string,
    {
      wards: DvhcUnit[]
      legacyByNewWard: Record<string, DvhcOldWardResolved[]>
    }
  >
  oldProv: Map<
    string,
    {
      districts: DvhcOldDistrict[]
      targetsByOldWard: Record<string, DvhcNewWardResolved[]>
    }
  >
} = {
  index: null,
  newProv: new Map(),
  oldProv: new Map()
}

interface SearchableUnitSelectProps {
  id: string
  label: string
  placeholder: string
  items: DvhcUnit[]
  selectedCode: string
  disabled?: boolean
  loading?: boolean
  testId?: string
  onSelect: (unit: DvhcUnit | null) => void
}

/**
 * Ô chọn có gõ tìm tiếng Việt có dấu/không dấu, vùng bấm >= 44px;
 * trên điện thoại (< 640px) mở bảng trượt từ dưới lên.
 */
function SearchableUnitSelect({
  id,
  label,
  placeholder,
  items,
  selectedCode,
  disabled = false,
  loading = false,
  testId,
  onSelect
}: SearchableUnitSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selected = useMemo(
    () => items.find((i) => i.c === selectedCode) ?? null,
    [items, selectedCode]
  )

  const filtered = useMemo(() => filterDvhcUnits(items, query), [items, query])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      searchRef.current?.focus()
    }, 40)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    const onClickOutside = (e: MouseEvent) => {
      if (
        window.innerWidth >= 640 &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
        setQuery('')
      }
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [open])

  const handleChoose = (unit: DvhcUnit | null) => {
    onSelect(unit)
    setOpen(false)
    setQuery('')
  }

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640

  const renderPanelContent = () => (
    <>
      <div className='flex items-center justify-between gap-2 border-b border-line p-3 sm:hidden'>
        <span className='font-display text-base font-bold text-ink'>
          {label}
        </span>
        <button
          type='button'
          onClick={() => {
            setOpen(false)
            setQuery('')
          }}
          aria-label={__('Đóng', 'laca')}
          className='vui-btn min-h-11 min-w-11'
          data-variant='quiet'
          data-icon>
          <X className='size-5' aria-hidden='true' />
        </button>
      </div>
      <div className='border-b border-line p-2.5'>
        <div className='relative'>
          <Search
            className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted'
            aria-hidden='true'
          />
          <input
            ref={searchRef}
            type='text'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={__('Gõ tìm (có dấu hoặc không dấu)…', 'laca')}
            data-testid={testId ? `${testId}-search` : undefined}
            className='vui-input min-h-11 w-full pl-9 text-[15px]'
          />
        </div>
      </div>
      <ul
        role='listbox'
        aria-label={label}
        className='max-h-64 overflow-y-auto p-1.5 sm:max-h-60'>
        {selectedCode && (
          <li>
            <button
              type='button'
              onClick={() => handleChoose(null)}
              className='flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink-muted hover:bg-fill'>
              <X className='size-4' aria-hidden='true' />
              <span>{__('Bỏ chọn', 'laca')}</span>
            </button>
          </li>
        )}
        {filtered.length === 0 ? (
          <li className='px-3 py-4 text-center text-sm text-ink-muted'>
            {__('Không tìm thấy đơn vị phù hợp.', 'laca')}
          </li>
        ) : (
          filtered.map((item) => {
            const active = item.c === selectedCode
            return (
              <li key={item.c}>
                <button
                  type='button'
                  role='option'
                  aria-selected={active}
                  data-testid={testId ? `${testId}-opt-${item.c}` : undefined}
                  onClick={() => handleChoose(item)}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[15px] transition-colors ${
                    active
                      ? 'bg-primary-soft font-semibold text-primary'
                      : 'text-ink hover:bg-fill'
                  }`}>
                  <span className='truncate'>{item.n}</span>
                  {active && (
                    <Check className='size-4 shrink-0' aria-hidden='true' />
                  )}
                </button>
              </li>
            )
          })
        )}
      </ul>
    </>
  )

  return (
    <div className='relative' ref={containerRef}>
      <label
        htmlFor={id}
        className='mb-1 block text-xs font-medium text-ink-muted'>
        {label}
      </label>
      <button
        id={id}
        type='button'
        disabled={disabled || loading}
        data-testid={testId}
        aria-expanded={open}
        aria-haspopup='listbox'
        onClick={() => setOpen((prev) => !prev)}
        className='vui-input flex min-h-11 w-full items-center justify-between gap-2 text-left text-[15px] disabled:opacity-50'>
        <span
          className={
            selected ? 'truncate text-ink' : 'truncate text-ink-muted'
          }>
          {loading
            ? __('Đang tải…', 'laca')
            : selected
            ? selected.n
            : placeholder}
        </span>
        <ChevronDown
          className='size-4 shrink-0 text-ink-muted'
          aria-hidden='true'
        />
      </button>

      {open &&
        (isMobile && typeof document !== 'undefined' ? (
          createPortal(
            <div className='fixed inset-0 z-60 flex items-end bg-ink/50'>
              <button
                type='button'
                tabIndex={-1}
                aria-label={__('Đóng bảng chọn', 'laca')}
                onClick={() => {
                  setOpen(false)
                  setQuery('')
                }}
                className='fixed inset-0 cursor-default border-0 bg-transparent'
              />
              <div
                role='dialog'
                aria-modal='true'
                aria-label={label}
                className='relative z-10 flex max-h-[80vh] w-full flex-col rounded-t-2xl border-t border-line-strong bg-raised pb-[env(safe-area-inset-bottom)] shadow-2xl'>
                {renderPanelContent()}
              </div>
            </div>,
            document.body
          )
        ) : (
          <div className='vui-card absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden border border-line-strong bg-raised shadow-xl'>
            {renderPanelContent()}
          </div>
        ))}
    </div>
  )
}

export interface AddressPickerValue {
  currentResidence: string
  residenceStreet: string
  residenceOldWardCode: string
  residenceNewWardCode: string
}

interface AddressPickerProps {
  value: AddressPickerValue
  disabled?: boolean
  onChange: (next: AddressPickerValue) => void
}

export default function AddressPicker({
  value,
  disabled = false,
  onChange
}: AddressPickerProps) {
  // Nếu dữ liệu cũ nhập tay (có currentResidence nhưng chưa có mã xã cũ/mới) -> mặc định giữ chế độ Nhập tay
  const [manualMode, setManualMode] = useState<boolean>(() =>
    Boolean(
      value.currentResidence.trim() &&
        !value.residenceOldWardCode &&
        !value.residenceNewWardCode
    )
  )

  const [newProvinces, setNewProvinces] = useState<DvhcUnit[]>(
    () => cache.index?.newProvinces ?? []
  )
  const [oldProvinces, setOldProvinces] = useState<DvhcUnit[]>(
    () => cache.index?.oldProvinces ?? []
  )
  const [loadingIndex, setLoadingIndex] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  // New address selections (2 cấp)
  const [newProvCode, setNewProvCode] = useState('')
  const [newWards, setNewWards] = useState<DvhcUnit[]>([])
  const [legacyByNewWard, setLegacyByNewWard] = useState<
    Record<string, DvhcOldWardResolved[]>
  >({})
  const [loadingNewProv, setLoadingNewProv] = useState(false)

  // Old address selections (3 cấp)
  const [oldProvCode, setOldProvCode] = useState('')
  const [oldDistricts, setOldDistricts] = useState<DvhcOldDistrict[]>([])
  const [oldDistCode, setOldDistCode] = useState('')
  const [targetsByOldWard, setTargetsByOldWard] = useState<
    Record<string, DvhcNewWardResolved[]>
  >({})
  const [loadingOldProv, setLoadingOldProv] = useState(false)

  // Split commune choices (khi xã cũ bị tách vào nhiều xã mới)
  const [splitChoices, setSplitChoices] = useState<DvhcNewWardResolved[]>([])

  // Resolved labels để ghép chuỗi current_residence chính xác
  const [resolvedNewWard, setResolvedNewWard] =
    useState<DvhcNewWardResolved | null>(null)
  const [resolvedOldWard, setResolvedOldWard] =
    useState<DvhcOldWardResolved | null>(null)
  const initializedCodesRef = useRef(false)

  // Tải danh mục tỉnh (34 mới + 63 cũ) một lần khi dùng bộ chọn
  useEffect(() => {
    if (manualMode || disabled) return
    if (cache.index) {
      setNewProvinces(cache.index.newProvinces)
      setOldProvinces(cache.index.oldProvinces)
      return
    }
    let cancelled = false
    setLoadingIndex(true)
    setLoadError(null)
    fetchDvhcIndex()
      .then((res) => {
        if (cancelled) return
        cache.index = {
          newProvinces: res.new_provinces ?? [],
          oldProvinces: res.old_provinces ?? []
        }
        setNewProvinces(cache.index.newProvinces)
        setOldProvinces(cache.index.oldProvinces)
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : __('Không tải được danh mục địa chỉ.', 'laca')
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingIndex(false)
      })
    return () => {
      cancelled = true
    }
  }, [manualMode, disabled])

  const loadNewProvince = async (pCode: string) => {
    if (!pCode) {
      setNewWards([])
      setLegacyByNewWard({})
      return null
    }
    const cached = cache.newProv.get(pCode)
    if (cached) {
      setNewWards(cached.wards)
      setLegacyByNewWard(cached.legacyByNewWard)
      return cached
    }
    setLoadingNewProv(true)
    try {
      const res = await fetchDvhcNewProvince(pCode)
      const entry = {
        wards: res.wards ?? [],
        legacyByNewWard: res.legacy_by_new_ward ?? {}
      }
      cache.newProv.set(pCode, entry)
      setNewWards(entry.wards)
      setLegacyByNewWard(entry.legacyByNewWard)
      return entry
    } catch {
      setNewWards([])
      setLegacyByNewWard({})
      return null
    } finally {
      setLoadingNewProv(false)
    }
  }

  const loadOldProvince = async (pCode: string) => {
    if (!pCode) {
      setOldDistricts([])
      setTargetsByOldWard({})
      return null
    }
    const cached = cache.oldProv.get(pCode)
    if (cached) {
      setOldDistricts(cached.districts)
      setTargetsByOldWard(cached.targetsByOldWard)
      return cached
    }
    setLoadingOldProv(true)
    try {
      const res = await fetchDvhcOldProvince(pCode)
      const entry = {
        districts: res.districts ?? [],
        targetsByOldWard: res.targets_by_old_ward ?? {}
      }
      cache.oldProv.set(pCode, entry)
      setOldDistricts(entry.districts)
      setTargetsByOldWard(entry.targetsByOldWard)
      return entry
    } catch {
      setOldDistricts([])
      setTargetsByOldWard({})
      return null
    } finally {
      setLoadingOldProv(false)
    }
  }

  // Khi mở form sửa 1 người đã có mã xã cũ/mới -> giải mã ngược để hiển thị đúng tỉnh/huyện/xã
  useEffect(() => {
    if (manualMode || disabled || initializedCodesRef.current) return
    if (!value.residenceOldWardCode && !value.residenceNewWardCode) {
      initializedCodesRef.current = true
      return
    }
    initializedCodesRef.current = true
    let cancelled = false
    resolveDvhcCodes({
      oldCode: value.residenceOldWardCode || null,
      newCode: value.residenceNewWardCode || null
    })
      .then(async (res) => {
        if (cancelled) return
        if (res.new) {
          setResolvedNewWard(res.new)
          setNewProvCode(res.new.province_code)
          await loadNewProvince(res.new.province_code)
        }
        if (res.old) {
          setResolvedOldWard(res.old)
          setOldProvCode(res.old.province_code)
          setOldDistCode(res.old.district_code)
          await loadOldProvince(res.old.province_code)
          if (!res.new && res.old.targets && res.old.targets.length > 1) {
            setSplitChoices(res.old.targets)
          }
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [
    manualMode,
    disabled,
    value.residenceOldWardCode,
    value.residenceNewWardCode
  ])

  const emitChange = (params: {
    street: string
    newWard: DvhcNewWardResolved | null
    oldWard: DvhcOldWardResolved | null
  }) => {
    const composed = composeResidenceText({
      street: params.street,
      newWard: params.newWard,
      oldWard: params.oldWard
    })
    onChange({
      currentResidence: composed,
      residenceStreet: params.street,
      residenceOldWardCode: params.oldWard?.ward_code ?? '',
      residenceNewWardCode: params.newWard?.ward_code ?? ''
    })
  }

  const oldWardsInDistrict = useMemo(() => {
    if (!oldDistCode) return [] as DvhcUnit[]
    const dist = oldDistricts.find((d) => d.c === oldDistCode)
    return dist?.w ?? []
  }, [oldDistricts, oldDistCode])

  const legacyHintList = useMemo(() => {
    if (!value.residenceNewWardCode) return [] as DvhcOldWardResolved[]
    return (
      legacyByNewWard[value.residenceNewWardCode] ??
      resolvedNewWard?.legacies ??
      []
    )
  }, [value.residenceNewWardCode, legacyByNewWard, resolvedNewWard])

  const handleSelectNewProvince = (unit: DvhcUnit | null) => {
    const pCode = unit?.c ?? ''
    setNewProvCode(pCode)
    setResolvedNewWard(null)
    setSplitChoices([])
    void loadNewProvince(pCode)
    emitChange({
      street: value.residenceStreet,
      newWard: null,
      oldWard: resolvedOldWard
    })
  }

  const handleSelectNewWard = (unit: DvhcUnit | null) => {
    setSplitChoices([])
    if (!unit) {
      setResolvedNewWard(null)
      emitChange({
        street: value.residenceStreet,
        newWard: null,
        oldWard: resolvedOldWard
      })
      return
    }
    const provName =
      newProvinces.find((p) => p.c === newProvCode)?.n ??
      resolvedNewWard?.province_name ??
      ''
    const nextNew: DvhcNewWardResolved = {
      province_code: newProvCode,
      province_name: provName,
      ward_code: unit.c,
      ward_name: unit.n
    }
    setResolvedNewWard(nextNew)
    emitChange({
      street: value.residenceStreet,
      newWard: nextNew,
      oldWard: resolvedOldWard
    })
  }

  const handleSelectOldProvince = (unit: DvhcUnit | null) => {
    const pCode = unit?.c ?? ''
    setOldProvCode(pCode)
    setOldDistCode('')
    setResolvedOldWard(null)
    setSplitChoices([])
    // R2: Đổi tỉnh cũ -> xoá xã cũ & kết quả chuyển đổi trước đó để tránh sót tỉnh/xã mới cũ
    setNewProvCode('')
    setNewWards([])
    setLegacyByNewWard({})
    setResolvedNewWard(null)
    void loadOldProvince(pCode)
    emitChange({
      street: value.residenceStreet,
      newWard: null,
      oldWard: null
    })
  }

  const handleSelectOldDistrict = (unit: DvhcUnit | null) => {
    setOldDistCode(unit?.c ?? '')
    setResolvedOldWard(null)
    setSplitChoices([])
    // R2: Đổi huyện cũ -> xoá xã cũ & kết quả chuyển đổi trước đó
    setNewProvCode('')
    setNewWards([])
    setLegacyByNewWard({})
    setResolvedNewWard(null)
    emitChange({
      street: value.residenceStreet,
      newWard: null,
      oldWard: null
    })
  }

  const handleSelectOldWard = async (unit: DvhcUnit | null) => {
    setSplitChoices([])
    if (!unit) {
      setResolvedOldWard(null)
      setNewProvCode('')
      setNewWards([])
      setLegacyByNewWard({})
      setResolvedNewWard(null)
      emitChange({
        street: value.residenceStreet,
        newWard: null,
        oldWard: null
      })
      return
    }
    const provName = oldProvinces.find((p) => p.c === oldProvCode)?.n ?? ''
    const distName = oldDistricts.find((d) => d.c === oldDistCode)?.n ?? ''
    const nextOld: DvhcOldWardResolved = {
      province_code: oldProvCode,
      province_name: provName,
      district_code: oldDistCode,
      district_name: distName,
      ward_code: unit.c,
      ward_name: unit.n
    }
    setResolvedOldWard(nextOld)

    // R2: Khi đổi xã cũ, luôn xoá xã mới đang chọn trước; sau đó đặt tỉnh mới theo ứng viên chuyển đổi
    const resolution = resolveOldWardTargets(targetsByOldWard[unit.c])
    if (resolution.kind === 'auto') {
      const target = resolution.target
      setResolvedNewWard(target)
      setNewProvCode(target.province_code)
      await loadNewProvince(target.province_code)
      emitChange({
        street: value.residenceStreet,
        newWard: target,
        oldWard: nextOld
      })
    } else if (resolution.kind === 'split') {
      setSplitChoices(resolution.targets)
      setResolvedNewWard(null)
      if (resolution.commonProvinceCode) {
        setNewProvCode(resolution.commonProvinceCode)
        await loadNewProvince(resolution.commonProvinceCode)
      } else {
        setNewProvCode('')
        setNewWards([])
        setLegacyByNewWard({})
      }
      emitChange({
        street: value.residenceStreet,
        newWard: null,
        oldWard: nextOld
      })
    } else {
      setResolvedNewWard(null)
      setNewProvCode('')
      setNewWards([])
      setLegacyByNewWard({})
      emitChange({
        street: value.residenceStreet,
        newWard: null,
        oldWard: nextOld
      })
    }
  }

  const handlePickSplitTarget = async (target: DvhcNewWardResolved) => {
    setSplitChoices([])
    setResolvedNewWard(target)
    setNewProvCode(target.province_code)
    await loadNewProvince(target.province_code)
    emitChange({
      street: value.residenceStreet,
      newWard: target,
      oldWard: resolvedOldWard
    })
  }

  const handleStreetChange = (street: string) => {
    emitChange({
      street,
      newWard: resolvedNewWard,
      oldWard: resolvedOldWard
    })
  }

  const switchToManual = () => {
    setManualMode(true)
    setSplitChoices([])
    onChange({
      currentResidence: value.currentResidence,
      residenceStreet: '',
      residenceOldWardCode: '',
      residenceNewWardCode: ''
    })
  }

  const switchToPicker = () => {
    setManualMode(false)
    initializedCodesRef.current = false
  }

  return (
    <div
      className='vui-field md:col-span-2'
      data-testid='residence-address-picker'>
      <div className='mb-2 flex flex-wrap items-center justify-between gap-2'>
        <span className='vui-label flex items-center gap-1.5'>
          <MapPin className='size-4 text-ink-muted' aria-hidden='true' />
          <span>{__('Nơi ở hiện tại', 'laca')}</span>
        </span>
        {!disabled && (
          <button
            type='button'
            data-testid='residence-mode-toggle'
            onClick={manualMode ? switchToPicker : switchToManual}
            className='vui-btn min-h-10 text-xs'
            data-variant='secondary'
            data-size='sm'>
            <Edit3 className='size-3.5' aria-hidden='true' />
            <span>
              {manualMode
                ? __('Dùng bộ chọn địa chỉ cũ / mới', 'laca')
                : __('Nhập tay', 'laca')}
            </span>
          </button>
        )}
      </div>

      {manualMode ? (
        <div>
          <input
            id='member-residence'
            type='text'
            maxLength={MAX_PRIVATE}
            value={value.currentResidence}
            onChange={(e) =>
              onChange({
                currentResidence: e.target.value,
                residenceStreet: '',
                residenceOldWardCode: '',
                residenceNewWardCode: ''
              })
            }
            disabled={disabled}
            placeholder={__('Ví dụ: Thôn 3, Xã Duy Xuyên, Đà Nẵng', 'laca')}
            className='vui-input min-h-11 w-full text-[15px]'
          />
          <p className='mt-1 text-xs text-ink-muted'>
            {__(
              'Đang ở chế độ nhập tay tự do. Bấm "Dùng bộ chọn địa chỉ cũ / mới" để tra cứu nhanh theo danh mục 63/34 tỉnh.',
              'laca'
            )}
          </p>
        </div>
      ) : (
        <div className='space-y-4 rounded-xl border border-line bg-canvas p-4'>
          {loadError && (
            <div
              role='alert'
              className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
              {loadError}
            </div>
          )}

          {/* 1. Địa chỉ cũ (trước sáp nhập — 3 cấp): chọn xã cũ tự điền địa chỉ mới */}
          <div className='space-y-2.5'>
            <p className='text-sm font-semibold text-ink'>
              {__(
                'Địa chỉ cũ (trước sáp nhập 1/7/2025 — 63 tỉnh, 3 cấp)',
                'laca'
              )}
            </p>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
              <SearchableUnitSelect
                id='dvhc-old-province'
                testId='dvhc-old-province'
                label={__('Tỉnh / Thành cũ', 'laca')}
                placeholder={__('Chọn tỉnh cũ…', 'laca')}
                items={oldProvinces}
                selectedCode={oldProvCode}
                disabled={disabled}
                loading={loadingIndex}
                onSelect={handleSelectOldProvince}
              />
              <SearchableUnitSelect
                id='dvhc-old-district'
                testId='dvhc-old-district'
                label={__('Quận / Huyện cũ', 'laca')}
                placeholder={__('Chọn quận/huyện…', 'laca')}
                items={oldDistricts}
                selectedCode={oldDistCode}
                disabled={disabled || !oldProvCode}
                loading={loadingOldProv}
                onSelect={handleSelectOldDistrict}
              />
              <SearchableUnitSelect
                id='dvhc-old-ward'
                testId='dvhc-old-ward'
                label={__('Xã / Phường / Thị trấn cũ', 'laca')}
                placeholder={__('Chọn xã/phường cũ…', 'laca')}
                items={oldWardsInDistrict}
                selectedCode={value.residenceOldWardCode}
                disabled={disabled || !oldDistCode}
                onSelect={(u) => void handleSelectOldWard(u)}
              />
            </div>
          </div>

          {/* Cảnh báo xã cũ bị tách vào nhiều xã mới */}
          {splitChoices.length > 1 && (
            <div
              role='alert'
              data-testid='dvhc-split-alert'
              className='rounded-lg border border-amber-400 bg-amber-50 p-3.5 text-sm text-amber-950'>
              <p className='flex items-center gap-2 font-semibold'>
                <AlertTriangle
                  className='size-4 shrink-0 text-amber-700'
                  aria-hidden='true'
                />
                <span>
                  {sprintf(
                    /* translators: %s: comma-separated list of target new wards */
                    __('Xã này đã chia vào: %s — chọn nơi đúng:', 'laca'),
                    splitChoices
                      .map((c) => `${c.ward_name} (${c.province_name})`)
                      .join(', ')
                  )}
                </span>
              </p>
              <div className='mt-2.5 flex flex-wrap gap-2'>
                {splitChoices.map((target) => (
                  <button
                    key={target.ward_code}
                    type='button'
                    data-testid={`dvhc-split-pick-${target.ward_code}`}
                    onClick={() => void handlePickSplitTarget(target)}
                    className='vui-btn min-h-11 text-sm'
                    data-variant='primary'>
                    {target.ward_name} ({target.province_name})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2. Địa chỉ mới (sau 1/7/2025 — 34 tỉnh, 2 cấp) */}
          <div className='space-y-2.5 border-t border-line pt-3.5'>
            <p className='text-sm font-semibold text-ink'>
              {__(
                'Địa chỉ mới (sau sáp nhập 1/7/2025 — 34 tỉnh, 2 cấp)',
                'laca'
              )}
            </p>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <SearchableUnitSelect
                id='dvhc-new-province'
                testId='dvhc-new-province'
                label={__('Tỉnh / Thành mới', 'laca')}
                placeholder={__('Chọn tỉnh/thành mới…', 'laca')}
                items={newProvinces}
                selectedCode={newProvCode}
                disabled={disabled}
                loading={loadingIndex}
                onSelect={handleSelectNewProvince}
              />
              <SearchableUnitSelect
                id='dvhc-new-ward'
                testId='dvhc-new-ward'
                label={__('Xã / Phường / Đặc khu mới', 'laca')}
                placeholder={__('Chọn xã/phường mới…', 'laca')}
                items={newWards}
                selectedCode={value.residenceNewWardCode}
                disabled={disabled || !newProvCode}
                loading={loadingNewProv}
                onSelect={handleSelectNewWard}
              />
            </div>

            {legacyHintList.length > 0 && (
              <p
                data-testid='dvhc-legacy-hint'
                className='flex items-start gap-1.5 rounded-lg bg-surface px-3 py-2 text-xs text-ink-muted'>
                <Info
                  className='mt-0.5 size-3.5 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span>
                  {sprintf(
                    /* translators: %s: comma-separated list of pre-2025 communes */
                    __('Trước đây gồm: %s', 'laca'),
                    legacyHintList
                      .map((l) => `${l.ward_name} (${l.district_name})`)
                      .join(', ')
                  )}
                </span>
              </p>
            )}
          </div>

          {/* 3. Số nhà, thôn/xóm, đường */}
          <div className='border-t border-line pt-3.5'>
            <label
              htmlFor='dvhc-residence-street'
              className='mb-1 block text-xs font-medium text-ink-muted'>
              {__('Số nhà, thôn / xóm, đường (tuỳ chọn)', 'laca')}
            </label>
            <input
              id='dvhc-residence-street'
              data-testid='dvhc-residence-street'
              type='text'
              maxLength={255}
              value={value.residenceStreet}
              onChange={(e) => handleStreetChange(e.target.value)}
              disabled={disabled}
              placeholder={__('Ví dụ: Thôn 3 hoặc 12 Lê Duẩn', 'laca')}
              className='vui-input min-h-11 w-full text-[15px]'
            />
          </div>

          {/* Xem trước chuỗi địa chỉ sẽ lưu */}
          {value.currentResidence && (
            <div
              data-testid='dvhc-composed-preview'
              className='rounded-lg border border-line bg-raised px-3.5 py-2.5 text-sm text-ink'>
              <span className='block text-xs font-medium text-ink-muted'>
                {__('Địa chỉ hiển thị khi lưu:', 'laca')}
              </span>
              <span className='mt-0.5 block font-medium'>
                {value.currentResidence}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
