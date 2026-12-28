import { __, sprintf } from '@wordpress/i18n'

import SealMark from '@/components/motifs/SealMark'
import { Motif } from '@/components/ui/motif'
import type { CoverMeta } from '@/utils/printBook'

export interface PrintCoverProps {
  surname: string | null
  meta: CoverMeta
  origin?: string
  colorMode: 'mau' | 'den'
}

export default function PrintCover({
  surname,
  meta,
  origin,
  colorMode
}: PrintCoverProps) {
  const mainTitle = surname
    ? sprintf(
        /* translators: %s: họ chính của dòng họ (vd Hà) */
        __('%s TỘC', 'laca'),
        surname.toLocaleUpperCase('vi')
      )
    : __('DÒNG HỌ', 'laca')

  const trimmedOrigin = origin?.trim() || ''
  const isBw = colorMode === 'den'

  return (
    <section
      className='gp-sheet gp-sheet--cover'
      aria-label={__('Bìa sách gia phả', 'laca')}>
      <Motif
        name='hoi-van'
        strength='bold'
        className='gp-cover-band gp-cover-band--top'
      />
      <Motif
        name='hoi-van'
        strength='bold'
        className='gp-cover-band gp-cover-band--bottom'
      />
      {/* Không đặt mask trực tiếp lên .vui-motif: cắt tròn ở div bọc ngoài */}
      <div className='gp-drum gp-cover-drum' aria-hidden='true'>
        <Motif name='trong-dong' strength='bold' />
      </div>
      <div className='gp-cover-frame' aria-hidden='true' />

      <div className='gp-cover-body'>
        <SealMark
          size={98}
          red={isBw ? '#ffffff' : '#8a1c1c'}
          gold={isBw ? '#666666' : '#c9a25a'}
          paper={isBw ? '#111111' : '#f4e6c4'}
          className='gp-cover-seal'
        />
        <div className='gp-cover-kicker'>{__('Gia phả', 'laca')}</div>
        <h1 className='gp-cover-title'>{mainTitle}</h1>
        {meta.generationRangeLabel && (
          <div className='gp-cover-sub'>{meta.generationRangeLabel}</div>
        )}
        {meta.branchLabel && (
          <div className='gp-cover-branch'>{meta.branchLabel}</div>
        )}
        <div className='gp-cover-foot'>
          {trimmedOrigin && <b>{trimmedOrigin}</b>}
          <div>{__('Bản lưu tại nhà thờ họ', 'laca')}</div>
          <div>
            {sprintf(
              /* translators: %s: năm biên soạn (vd Bính Ngọ · 2026) */
              __('Biên soạn năm %s', 'laca'),
              meta.compileYearLabel
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
