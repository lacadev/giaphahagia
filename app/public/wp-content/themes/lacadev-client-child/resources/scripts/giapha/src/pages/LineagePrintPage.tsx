import { __, sprintf } from '@wordpress/i18n'
import { BookOpen, Printer, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import PrintBook from '@/components/lineage/print/PrintBook'
import LoadingComponent from '@/components/LoadingComponent'
import PersonSelector from '@/components/PersonSelector'
import { EmptyState } from '@/components/ui/empty-state'
import { useUser } from '@/components/UserProvider'
import { useBookScope } from '@/hooks/useBookScope'
import { useI18n } from '@/lib/i18n/useI18n'
import {
  buildGraveList,
  DEFAULT_PRINT_SECTIONS,
  type PrintColorMode,
  type PrintSectionOptions,
  type PrintTemplateId
} from '@/utils/printBook'

const ORIGIN_STORAGE_KEY = 'gp_print_cover_origin'
const SHEET_WIDTH_PX = 794 // 210mm @ 96dpi
const MIN_UNSCALED_PX = 870 // ~230mm

const VALID_TEMPLATES: readonly PrintTemplateId[] = [
  'a',
  'b',
  'c',
  'd',
  'e',
  'f'
]

const SECTION_KEYS: Array<keyof PrintSectionOptions> = [
  'cover',
  'preface',
  'chart',
  'deathCalendar',
  'graves',
  'nameIndex'
]

const SECTION_URL_CODE: Record<keyof PrintSectionOptions, string> = {
  cover: 'bia',
  preface: 'loinoi',
  chart: 'phado',
  deathCalendar: 'gio',
  graves: 'mo',
  nameIndex: 'chimuc'
}

interface TemplateOption {
  id: PrintTemplateId
  code: string
  name: string
  desc: string
}

function getTemplates(): TemplateOption[] {
  return [
    {
      id: 'a',
      code: 'A',
      name: __('Sách đầy đủ', 'laca'),
      desc: __('Mỗi người một mục, chữ to, đủ chi tiết', 'laca')
    },
    {
      id: 'b',
      code: 'B',
      name: __('Theo gia đình', 'laca'),
      desc: __('Mỗi gia đình một khối, con của từng bà xếp bảng', 'laca')
    },
    {
      id: 'c',
      code: 'C',
      name: __('Bản gọn hai cột', 'laca'),
      desc: __('Ít trang nhất, chữ nhỏ', 'laca')
    },
    {
      id: 'd',
      code: 'D',
      name: __('Sách gọn', 'laca'),
      desc: __('Như A, mỗi người ba dòng', 'laca')
    },
    {
      id: 'e',
      code: 'E',
      name: __('Sách không lặp', 'laca'),
      desc: __('Như A, danh sách con chỉ ghi tên và số mục', 'laca')
    },
    {
      id: 'f',
      code: 'F',
      name: __('Danh sách theo đời', 'laca'),
      desc: __('Mỗi người một dòng, nhóm theo cha mẹ', 'laca')
    }
  ]
}

function readInitialQuery(): {
  template: PrintTemplateId
  colorMode: PrintColorMode
  branchRootId: string | null
  sections: PrintSectionOptions
} {
  if (typeof window === 'undefined') {
    return {
      template: 'a',
      colorMode: 'mau',
      branchRootId: null,
      sections: { ...DEFAULT_PRINT_SECTIONS }
    }
  }
  const params = new URLSearchParams(window.location.search)
  const rawTpl = (params.get('mau') || 'a').toLowerCase() as PrintTemplateId
  const template: PrintTemplateId = VALID_TEMPLATES.includes(rawTpl)
    ? rawTpl
    : 'a'
  const colorMode: PrintColorMode = params.get('in') === 'den' ? 'den' : 'mau'
  const branchRootId = params.get('chi')?.trim() || null

  const sections: PrintSectionOptions = { ...DEFAULT_PRINT_SECTIONS }
  const hiddenRaw = params.get('an')
  if (hiddenRaw) {
    const hiddenSet = new Set(
      hiddenRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
    for (const key of SECTION_KEYS) {
      if (hiddenSet.has(SECTION_URL_CODE[key])) {
        sections[key] = false
      }
    }
  }

  return { template, colorMode, branchRootId, sections }
}

function readSavedOrigin(): string {
  if (typeof window === 'undefined') return ''
  try {
    return (window.localStorage.getItem(ORIGIN_STORAGE_KEY) ?? '').slice(0, 80)
  } catch {
    return ''
  }
}

export default function LineagePrintPage() {
  const { t } = useI18n()
  const { settings } = useUser()
  const initial = useMemo(() => readInitialQuery(), [])

  const {
    persons,
    loading,
    loaded,
    error,
    refresh,
    branchRootId,
    setBranchRootId,
    branchRoot,
    book
  } = useBookScope({
    initialBranchRootId: initial.branchRootId,
    excludeInLawsAsEntries: true
  })

  const [template, setTemplate] = useState<PrintTemplateId>(initial.template)
  const [colorMode, setColorMode] = useState<PrintColorMode>(initial.colorMode)
  const [sections, setSections] = useState<PrintSectionOptions>(
    initial.sections
  )
  const [origin, setOrigin] = useState<string>(readSavedOrigin)
  const [showMoreOptions, setShowMoreOptions] = useState(false)
  const [previewZoom, setPreviewZoom] = useState(1)
  const deskRef = useRef<HTMLDivElement | null>(null)

  const templates = useMemo(() => getTemplates(), [])
  const introduction = settings.introduction ?? ''
  const hasPreface = introduction.trim() !== ''

  const allEntries = useMemo(
    () => [...book.generations.flatMap((g) => g.entries), ...book.unknown],
    [book]
  )
  const totalEntries = allEntries.length
  const hasGraves = useMemo(
    () => buildGraveList(allEntries).length > 0,
    [allEntries]
  )

  // Lưu quê gốc vào localStorage để không phải nhập lại lần sau.
  useEffect(() => {
    try {
      if (origin.trim()) {
        window.localStorage.setItem(ORIGIN_STORAGE_KEY, origin.trim())
      } else {
        window.localStorage.removeItem(ORIGIN_STORAGE_KEY)
      }
    } catch {
      // Bỏ qua khi trình duyệt tắt localStorage.
    }
  }, [origin])

  // Đồng bộ lựa chọn vào URL query để dễ sao chép link gửi người khác mở đúng mẫu.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    url.searchParams.set('mau', template)
    url.searchParams.set('in', colorMode)
    if (branchRootId) {
      url.searchParams.set('chi', branchRootId)
    } else {
      url.searchParams.delete('chi')
    }
    const hiddenCodes = SECTION_KEYS.filter((k) => !sections[k]).map(
      (k) => SECTION_URL_CODE[k]
    )
    if (hiddenCodes.length > 0) {
      url.searchParams.set('an', hiddenCodes.join(','))
    } else {
      url.searchParams.delete('an')
    }
    const nextSearch = url.searchParams.toString()
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${
      url.hash
    }`
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }, [template, colorMode, branchRootId, sections])

  // Thu nhỏ cột giấy 210mm trên màn hình hẹp hơn ~230mm bằng CSS zoom.
  useEffect(() => {
    const el = deskRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const width = el.clientWidth
      if (width > 0 && width < MIN_UNSCALED_PX) {
        const available = Math.max(260, width - 24)
        setPreviewZoom(
          Math.min(1, Number((available / SHEET_WIDTH_PX).toFixed(3)))
        )
      } else {
        setPreviewZoom(1)
      }
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [loaded, totalEntries])

  const toggleSection = useCallback((key: keyof PrintSectionOptions) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const handlePrint = useCallback(() => {
    if (totalEntries === 0) return
    const tplCode = template.toUpperCase()
    const printTitle = book.surname
      ? sprintf(
          /* translators: 1: họ chính (vd Hà), 2: mã mẫu in (A..F) */
          __('Gia phả họ %1$s – Mẫu %2$s', 'laca'),
          book.surname,
          tplCode
        )
      : sprintf(
          /* translators: %s: mã mẫu in (A..F) */
          __('Gia phả dòng họ – Mẫu %s', 'laca'),
          tplCode
        )
    const previous = document.title
    document.title = printTitle
    window.addEventListener(
      'afterprint',
      () => {
        document.title = previous
      },
      { once: true }
    )
    window.print()
  }, [book.surname, template, totalEntries])

  if (!loaded && loading) {
    return <LoadingComponent />
  }

  if (!loaded && error) {
    return (
      <div className='mx-auto max-w-md px-4 py-12 text-center'>
        <div className='vui-card p-6'>
          <h1 className='font-display text-lg font-semibold text-ink'>
            {t('pageErrorTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>{error}</p>
          <button
            type='button'
            onClick={() => void refresh()}
            className='vui-btn mt-4'
            data-variant='primary'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  const effectiveSections: PrintSectionOptions = {
    ...sections,
    preface: sections.preface && hasPreface,
    graves: sections.graves && hasGraves
  }

  const stageStyle: CSSProperties =
    previewZoom < 1 ? ({ zoom: previewZoom } as CSSProperties) : {}

  return (
    <div className='flex flex-1 flex-col'>
      {/* Thanh chọn mẫu & tuỳ chọn in (ẩn hoàn toàn khi in PDF) */}
      <section
        aria-label={__('Cài đặt in gia phả', 'laca')}
        className='sticky top-14 z-20 border-b border-line bg-raised/95 shadow-sm backdrop-blur-sm sm:top-16 print:hidden'>
        <div className='mx-auto max-w-7xl space-y-3 px-3 py-3 sm:px-6'>
          {/* Hàng 1: Tiêu đề + nút In chính + công tắc màu + nút thu gọn tuỳ chọn trên mobile */}
          <div className='flex flex-wrap items-center justify-between gap-2.5'>
            <div className='flex min-w-0 items-center gap-2.5'>
              <h1 className='font-display text-lg font-bold text-ink sm:text-xl'>
                {__('In gia phả', 'laca')}
              </h1>
              <Link
                href='/dashboard/lineage/book'
                className='vui-link inline-flex items-center gap-1 text-xs font-medium sm:text-sm'>
                <BookOpen className='size-3.5' aria-hidden='true' />
                <span>{__('Xem bản đọc web', 'laca')}</span>
              </Link>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              {/* Công tắc In màu / Đen trắng */}
              <button
                type='button'
                role='switch'
                aria-checked={colorMode === 'mau'}
                onClick={() =>
                  setColorMode((m) => (m === 'mau' ? 'den' : 'mau'))
                }
                data-testid='print-color-switch'
                className='gp-focus inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink transition-colors hover:border-line-strong sm:text-sm'>
                <span>
                  {colorMode === 'mau'
                    ? __('In màu', 'laca')
                    : __('Đen trắng', 'laca')}
                </span>
                <span
                  aria-hidden='true'
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    colorMode === 'mau' ? 'bg-primary' : 'bg-line-strong'
                  }`}>
                  <span
                    className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${
                      colorMode === 'mau' ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              <button
                type='button'
                onClick={() => setShowMoreOptions((v) => !v)}
                aria-expanded={showMoreOptions}
                className='vui-btn md:hidden'
                data-variant='secondary'
                data-size='sm'>
                <SlidersHorizontal className='size-4' aria-hidden='true' />
                <span>{__('Tuỳ chọn', 'laca')}</span>
              </button>

              <button
                type='button'
                onClick={handlePrint}
                disabled={totalEntries === 0}
                data-testid='print-pdf-btn'
                className='vui-btn'
                data-variant='primary'
                data-size='sm'>
                <Printer className='size-4' aria-hidden='true' />
                <span>{__('In / Lưu PDF', 'laca')}</span>
              </button>
            </div>
          </div>

          {/* Hàng 2: 6 thẻ chọn mẫu A–F */}
          <div
            role='radiogroup'
            aria-label={__('Chọn mẫu sách in', 'laca')}
            className='grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6'>
            {templates.map((tpl) => {
              const checked = template === tpl.id
              return (
                <button
                  key={tpl.id}
                  type='button'
                  role='radio'
                  aria-checked={checked}
                  data-testid={`print-tpl-${tpl.id}`}
                  onClick={() => setTemplate(tpl.id)}
                  className={`gp-focus flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    checked
                      ? 'border-primary bg-primary-soft/60 text-ink shadow-xs'
                      : 'border-line bg-canvas text-ink hover:border-line-strong'
                  }`}>
                  <span className='flex items-center gap-1.5 text-xs font-bold sm:text-sm'>
                    <span
                      className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        checked
                          ? 'bg-primary text-primary-on'
                          : 'bg-fill text-ink-muted'
                      }`}>
                      {tpl.code}
                    </span>
                    <span className='truncate'>{tpl.name}</span>
                  </span>
                  <span className='mt-1 line-clamp-2 text-[11px] leading-snug text-ink-muted'>
                    {tpl.desc}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Hàng 3: Phạm vi chi + Quê gốc + Phần in kèm */}
          <div
            className={`${
              showMoreOptions ? 'grid' : 'hidden md:grid'
            } grid-cols-1 gap-3 border-t border-line pt-3 lg:grid-cols-[minmax(0,16rem)_minmax(0,14rem)_minmax(0,1fr)] lg:items-end`}>
            <PersonSelector
              persons={persons}
              selectedId={branchRootId}
              onSelect={setBranchRootId}
              showAllOption
              label={__('Phạm vi in', 'laca')}
              allOptionLabel={__('Cả dòng họ', 'laca')}
              className='w-full'
            />

            <label className='flex min-w-0 flex-col gap-1'>
              <span className='text-xs font-medium text-ink-muted'>
                {__('Quê gốc in trên bìa (tuỳ chọn)', 'laca')}
              </span>
              <input
                type='text'
                value={origin}
                maxLength={80}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder={__('Ví dụ: Làng An Hòa', 'laca')}
                className='vui-input h-10 px-3.5 text-sm'
              />
            </label>

            <fieldset className='min-w-0'>
              <legend className='mb-1.5 text-xs font-medium text-ink-muted'>
                {__('Phần in kèm', 'laca')}
              </legend>
              <div className='flex flex-wrap items-center gap-x-4 gap-y-1.5'>
                <SectionCheckbox
                  checked={sections.cover}
                  onChange={() => toggleSection('cover')}
                  label={__('Bìa', 'laca')}
                />
                {hasPreface && (
                  <SectionCheckbox
                    checked={sections.preface}
                    onChange={() => toggleSection('preface')}
                    label={__('Lời nói đầu', 'laca')}
                  />
                )}
                <SectionCheckbox
                  checked={sections.chart}
                  onChange={() => toggleSection('chart')}
                  label={__('Phả đồ', 'laca')}
                />
                <SectionCheckbox
                  checked={sections.deathCalendar}
                  onChange={() => toggleSection('deathCalendar')}
                  label={__('Lịch giỗ', 'laca')}
                />
                {hasGraves && (
                  <SectionCheckbox
                    checked={sections.graves}
                    onChange={() => toggleSection('graves')}
                    label={__('Mộ phần', 'laca')}
                  />
                )}
                <SectionCheckbox
                  checked={sections.nameIndex}
                  onChange={() => toggleSection('nameIndex')}
                  label={__('Chỉ mục', 'laca')}
                />
              </div>
            </fieldset>
          </div>

          <p className='text-xs leading-relaxed text-ink-muted'>
            {__(
              'Dùng Chrome hoặc Edge trên máy tính: chọn Đích "Lưu dưới dạng PDF", khổ A4, Lề "Mặc định", bật "Đồ họa nền". Trình duyệt khác vẫn in được nhưng có thể thiếu đầu trang và số trang.',
              'laca'
            )}
          </p>
        </div>
      </section>

      {/* Khu vực xem trước & nội dung thật sẽ in */}
      {totalEntries === 0 ? (
        <main className='mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-12'>
          <EmptyState
            headingLevel={2}
            title={t('lineageBookEmpty')}
            actions={
              <Link
                href='/dashboard/members'
                className='vui-btn'
                data-variant='secondary'>
                {t('familyTree')}
              </Link>
            }
          />
        </main>
      ) : (
        <main ref={deskRef} className='gp-print-desk flex-1'>
          <p className='mb-3 text-center text-xs font-medium text-[#524c44] print:hidden'>
            {__('Số trang chính xác xem trong hộp thoại in', 'laca')}
          </p>
          <div className='gp-print-stage' style={stageStyle}>
            <PrintBook
              book={book}
              template={template}
              colorMode={colorMode}
              options={effectiveSections}
              introduction={introduction}
              branchRoot={branchRoot}
              origin={origin}
            />
          </div>
        </main>
      )}
    </div>
  )
}

function SectionCheckbox({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <label className='inline-flex cursor-pointer items-center gap-1.5 text-sm text-ink select-none'>
      <input
        type='checkbox'
        checked={checked}
        onChange={onChange}
        className='size-4 accent-primary'
      />
      <span>{label}</span>
    </label>
  )
}
