import { __, sprintf } from '@wordpress/i18n'
import { Fragment } from 'react'

import type { LineageBook, LineageBookPerson } from '@/utils/lineageBook'
import {
  buildChartForest,
  buildCoverMeta,
  buildDeathCalendar,
  buildGraveList,
  buildNameIndex,
  escapeCssString,
  type PrintColorMode,
  type PrintSectionOptions,
  type PrintTemplateId
} from '@/utils/printBook'

import PrintChart from './PrintChart'
import PrintCover from './PrintCover'
import PrintDeathCalendar from './PrintDeathCalendar'
import { PrintGenerationBody } from './PrintEntries'
import PrintGraves from './PrintGraves'
import PrintNameIndex from './PrintNameIndex'
import PrintOpener from './PrintOpener'
import PrintPreface from './PrintPreface'

export interface PrintBookProps {
  book: LineageBook
  template: PrintTemplateId
  colorMode: PrintColorMode
  options: PrintSectionOptions
  introduction: string
  branchRoot?:
    | (Pick<LineageBookPerson, 'full_name' | 'gender'> & {
        id?: string
      })
    | null
  origin?: string
  today?: Date
}

function buildNamedPageCss(
  bookTitle: string,
  colorMode: PrintColorMode,
  template: PrintTemplateId
): string {
  const headColor = colorMode === 'den' ? '#555555' : '#6b5d52'
  const accentColor = colorMode === 'den' ? '#1f1f1f' : '#8a1c1c'
  const borderColor = colorMode === 'den' ? '#8a8a8a' : '#b07d2b'

  const sections: Array<[string, string]> = [
    ['gp-intro', __('Lời nói đầu', 'laca')],
    ['gp-chart', __('Phả đồ', 'laca')],
    [
      'gp-pk',
      template === 'f' ? __('Danh sách theo đời', 'laca') : __('Phả ký', 'laca')
    ],
    ['gp-gio', __('Lịch giỗ', 'laca')],
    ['gp-mo', __('Mộ phần', 'laca')],
    ['gp-idx', __('Chỉ mục tên', 'laca')]
  ]

  const escapedBook = escapeCssString(bookTitle)
  const rules = sections.map(([pageName, rightLabel]) => {
    const escapedRight = escapeCssString(rightLabel)
    return `
@page ${pageName} {
  size: A4;
  margin: 20mm 18mm 18mm 18mm;
  @top-left {
    content: "${escapedBook}";
    font-family: 'Be Vietnam Pro', system-ui, sans-serif;
    font-size: 8.5pt;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${headColor};
    border-bottom: 0.6pt solid ${borderColor};
    margin-bottom: 3mm;
    padding-bottom: 1.5mm;
    vertical-align: bottom;
  }
  @top-right {
    content: "${escapedRight}";
    font-family: 'Be Vietnam Pro', system-ui, sans-serif;
    font-size: 8.5pt;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${accentColor};
    border-bottom: 0.6pt solid ${borderColor};
    margin-bottom: 3mm;
    padding-bottom: 1.5mm;
    vertical-align: bottom;
  }
  @bottom-center {
    content: counter(page);
    font-family: 'Be Vietnam Pro', system-ui, sans-serif;
    font-size: 9pt;
    color: ${headColor};
    vertical-align: top;
    padding-top: 2mm;
  }
}
@page ${pageName}:left {
  margin-left: 18mm;
  margin-right: 24mm;
}
@page ${pageName}:right {
  margin-left: 24mm;
  margin-right: 18mm;
}`
  })

  return rules.join('\n')
}

export default function PrintBook({
  book,
  template,
  colorMode,
  options,
  introduction,
  branchRoot = null,
  origin = '',
  today
}: PrintBookProps) {
  const allEntries = [
    ...book.generations.flatMap((g) => g.entries),
    ...book.unknown
  ]

  const coverMeta = buildCoverMeta(book, { branchRoot, today })
  const chartForest = options.chart ? buildChartForest(book) : []
  const deathCalendar = options.deathCalendar
    ? buildDeathCalendar(allEntries)
    : null
  const graveGroups = options.graves ? buildGraveList(allEntries) : []
  const nameIndexGroups = options.nameIndex ? buildNameIndex(allEntries) : []

  const generationSections: Array<{
    key: string
    generation: number | null
    entries: typeof allEntries
  }> = book.generations.map((g) => ({
    key: `gen-${g.generation}`,
    generation: g.generation,
    entries: g.entries
  }))
  if (book.unknown.length > 0) {
    generationSections.push({
      key: 'gen-unknown',
      generation: null,
      entries: book.unknown
    })
  }

  const runningBookTitle = book.surname
    ? sprintf(
        /* translators: %s: họ chính của dòng họ */
        __('%s tộc gia phả', 'laca'),
        book.surname
      )
    : __('Gia phả dòng họ', 'laca')

  const hasOpener =
    template === 'a' || template === 'b' || template === 'd' || template === 'e'
  const isContinuousFlow = template === 'c' || template === 'f'

  const dynamicPageCss = buildNamedPageCss(
    runningBookTitle,
    colorMode,
    template
  )

  return (
    <div className='gp-print' data-v={template} data-in={colorMode}>
      <style>{dynamicPageCss}</style>

      {options.cover && (
        <PrintCover
          surname={book.surname}
          meta={coverMeta}
          origin={origin}
          colorMode={colorMode}
        />
      )}

      {options.preface && introduction.trim() !== '' && (
        <PrintPreface
          introduction={introduction}
          surname={book.surname}
          compileYearLabel={coverMeta.compileYearLabel}
        />
      )}

      {options.chart && chartForest.length > 0 && (
        <PrintChart
          forest={chartForest}
          generations={book.generations.map((g) => g.generation)}
          branchLabel={coverMeta.branchLabel}
        />
      )}

      {isContinuousFlow && generationSections.length > 0 && (
        <section
          className='gp-sheet gp-sheet--pk'
          aria-label={__('Phả ký', 'laca')}>
          {generationSections.map((sec, idx) => (
            <PrintGenerationBody
              key={sec.key}
              generation={sec.generation}
              entries={sec.entries}
              book={book}
              template={template}
              isFirst={idx === 0}
              branchRootId={branchRoot?.id ?? null}
            />
          ))}
        </section>
      )}

      {!isContinuousFlow &&
        generationSections.map((sec, idx) => (
          <Fragment key={sec.key}>
            {hasOpener && (
              <PrintOpener
                chapterNumber={idx + 1}
                generation={sec.generation}
                entries={sec.entries}
                book={book}
                template={template}
                branchRootId={branchRoot?.id ?? null}
              />
            )}
            <PrintGenerationBody
              generation={sec.generation}
              entries={sec.entries}
              book={book}
              template={template}
              isFirst={idx === 0}
              branchRootId={branchRoot?.id ?? null}
            />
          </Fragment>
        ))}

      {options.deathCalendar && deathCalendar && (
        <PrintDeathCalendar calendar={deathCalendar} />
      )}

      {options.graves && graveGroups.length > 0 && (
        <PrintGraves groups={graveGroups} />
      )}

      {options.nameIndex && nameIndexGroups.length > 0 && (
        <PrintNameIndex groups={nameIndexGroups} />
      )}
    </div>
  )
}
