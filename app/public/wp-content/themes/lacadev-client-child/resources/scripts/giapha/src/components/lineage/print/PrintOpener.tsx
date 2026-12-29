import { __, _n, sprintf } from '@wordpress/i18n'

import { toRoman, type BookEntry, type LineageBook } from '@/utils/lineageBook'
import { buildFamilyGroups, type PrintTemplateId } from '@/utils/printBook'

import LotusIcon from './LotusIcon'
import PrintMotifSvg from './PrintMotifSvg'

export interface PrintOpenerProps {
  chapterNumber: number
  generation: number | null
  entries: BookEntry[]
  book: LineageBook
  template: PrintTemplateId
  branchRootId?: string | null
}

export default function PrintOpener({
  chapterNumber,
  generation,
  entries,
  book,
  template,
  branchRootId = null
}: PrintOpenerProps) {
  if (entries.length === 0) return null

  const title =
    generation != null
      ? sprintf(
          /* translators: %s: số đời dạng La Mã */
          __('Đời thứ %s', 'laca'),
          toRoman(generation)
        )
      : __('Chưa rõ đời', 'laca')

  const kicker = sprintf(
    /* translators: %d: số thứ tự chương */
    __('Chương %d', 'laca'),
    chapterNumber
  )

  const groups = buildFamilyGroups(entries, book, { branchRootId })
  const knownGroups = groups.filter(
    (g) =>
      g.key !== '__unknown__' &&
      g.key !== '__first_gen__' &&
      g.key !== '__branch_root__'
  )
  const countText = sprintf(
    /* translators: %d: số thành viên trong đời */
    _n('%d người', '%d người', entries.length, 'laca'),
    entries.length
  )

  let lead: string
  if (knownGroups.length === 1 && groups.length === 1) {
    const g = knownGroups[0]
    lead = sprintf(
      /* translators: 1: số người, 2: cụm "Con của ông ... và bà ..." */
      __('Gồm %1$s, %2$s.', 'laca'),
      countText,
      g.label.charAt(0).toLowerCase() + g.label.slice(1)
    )
  } else if (chapterNumber > 1 && generation != null && generation > 1) {
    lead = sprintf(
      /* translators: 1: số người, 2: đời trước dạng La Mã */
      __('Gồm %1$s, con cháu của các ông bà đời %2$s.', 'laca'),
      countText,
      toRoman(generation - 1)
    )
  } else {
    lead = sprintf(
      /* translators: %s: số người */
      __('Gồm %s.', 'laca'),
      countText
    )
  }

  if (template === 'b') {
    const familiesCount = entries.filter((e) => e.spouses.length > 0).length
    const singleParentGroup =
      knownGroups.length === 1 && groups.length === 1 ? knownGroups[0] : null

    return (
      <section className='gp-sheet gp-sheet--opener' aria-label={title}>
        <div style={{ textAlign: 'center', marginTop: '10mm' }}>
          <div className='gp-opener-kicker'>{kicker}</div>
          <h1 className='gp-opener-title'>{title}</h1>
          <p className='gp-opener-lead' style={{ margin: '5mm auto 0' }}>
            {familiesCount > 0
              ? sprintf(
                  /* translators: 1: câu mô tả số người, 2: số gia đình */
                  __('%1$s Lập thành %2$d gia đình trong họ.', 'laca'),
                  lead,
                  familiesCount
                )
              : lead}
          </p>
        </div>

        <div
          className='gp-rule'
          style={{ margin: '10mm 0 7mm' }}
          aria-hidden='true'>
          <i />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr',
            justifyItems: 'center',
            gap: '4mm'
          }}>
          {singleParentGroup && (
            <>
              <div
                className='gp-fam-card'
                style={{ textAlign: 'center', minWidth: '68mm' }}>
                {generation != null && generation > 1 && (
                  <span className='gp-role'>
                    {sprintf(
                      /* translators: %s: đời trước La Mã */
                      __('Đời %s', 'laca'),
                      toRoman(generation - 1)
                    )}
                  </span>
                )}
                <h4>
                  {singleParentGroup.father?.full_name ??
                    singleParentGroup.mother?.full_name}
                  {(singleParentGroup.father?.is_deceased ||
                    (!singleParentGroup.father &&
                      singleParentGroup.mother?.is_deceased)) && <LotusIcon />}
                </h4>
                {singleParentGroup.father && singleParentGroup.mother && (
                  <span>
                    {sprintf(
                      /* translators: %s: họ tên người mẹ */
                      __('và bà %s', 'laca'),
                      singleParentGroup.mother.full_name
                    )}
                  </span>
                )}
              </div>
              <div
                style={{
                  width: '0.6pt',
                  height: '5mm',
                  background: 'var(--gp-p-border-strong)'
                }}
                aria-hidden='true'
              />
            </>
          )}

          <div className='gp-opener-b-cards'>
            {entries.slice(0, 16).map((entry) => {
              const spCount = entry.spouses.length
              let spSummary: string
              if (spCount === 0) {
                spSummary = __('Chưa ghi phối ngẫu', 'laca')
              } else if (entry.spouses[0].label === 'husband') {
                spSummary = sprintf(
                  /* translators: %d: số chồng */
                  _n('%d chồng', '%d chồng', spCount, 'laca'),
                  spCount
                )
              } else {
                spSummary = sprintf(
                  /* translators: %d: số vợ */
                  _n('%d vợ', '%d bà', spCount, 'laca'),
                  spCount
                )
              }
              return (
                <div
                  key={entry.person.id}
                  className='gp-fam-card'
                  style={{ textAlign: 'center' }}>
                  <span className='gp-ref'>{entry.ref}</span>
                  <h4 style={{ fontSize: '10.5pt' }}>
                    {entry.person.full_name}
                    {entry.person.is_deceased && <LotusIcon />}
                  </h4>
                  <span className='gp-muted' style={{ fontSize: '9pt' }}>
                    {spSummary}
                  </span>
                </div>
              )
            })}
          </div>
          {entries.length > 16 && (
            <p
              className='gp-muted'
              style={{ fontSize: '9.5pt', marginTop: '2mm' }}>
              {sprintf(
                /* translators: %d: số thành viên còn lại */
                __('… và %d thành viên khác trong chương này.', 'laca'),
                entries.length - 16
              )}
            </p>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className='gp-sheet gp-sheet--opener' aria-label={title}>
      <div className='gp-opener'>
        <div className='gp-drum gp-opener-drum' aria-hidden='true'>
          <PrintMotifSvg name='trong-dong' alpha={0.07} />
        </div>
        <div className='gp-opener-kicker'>{kicker}</div>
        <h1 className='gp-opener-title'>{title}</h1>
        <div className='gp-rule' style={{ width: '60mm' }} aria-hidden='true'>
          <i />
        </div>
        <p className='gp-opener-lead'>{lead}</p>
        <div
          className={
            entries.length <= 8
              ? 'gp-opener-list gp-opener-list--single'
              : 'gp-opener-list'
          }>
          {entries.slice(0, 32).map((entry) => (
            <div key={entry.person.id} className='gp-opener-list-item'>
              <span className='gp-ref'>{entry.ref}</span>
              <span>
                {entry.person.full_name}
                {entry.person.is_deceased && <LotusIcon />}
              </span>
            </div>
          ))}
        </div>
        {entries.length > 32 && (
          <p
            className='gp-muted'
            style={{
              position: 'relative',
              fontSize: '9.5pt',
              marginTop: '4mm'
            }}>
            {sprintf(
              /* translators: %d: số thành viên còn lại */
              __('… và %d thành viên khác.', 'laca'),
              entries.length - 32
            )}
          </p>
        )}
      </div>
    </section>
  )
}
