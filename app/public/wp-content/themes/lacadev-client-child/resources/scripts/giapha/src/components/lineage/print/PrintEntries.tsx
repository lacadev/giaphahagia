import { __, _n, sprintf } from '@wordpress/i18n'
import type { CSSProperties } from 'react'

import {
  toRoman,
  type BookEntry,
  type BookSpouseChildrenGroup,
  type LineageBook,
  type LineageBookPerson
} from '@/utils/lineageBook'
import {
  buildFamilyGroups,
  formatFullAnniversary,
  formatLifeYears,
  formatPrintBirthDetail,
  formatPrintBurial,
  formatPrintDeathDetail,
  formatShortAnniversary,
  type PrintTemplateId
} from '@/utils/printBook'

import LotusIcon from './LotusIcon'

function buildRefMap(book: LineageBook): Map<string, string> {
  const map = new Map<string, string>()
  for (const g of book.generations) {
    for (const e of g.entries) map.set(e.person.id, e.ref)
  }
  for (const e of book.unknown) map.set(e.person.id, e.ref)
  return map
}

function formatParentLink(
  parent: LineageBookPerson,
  refMap: Map<string, string>
): string {
  const ref = refMap.get(parent.id)
  const prefix =
    parent.gender === 'male'
      ? __('ông', 'laca')
      : parent.gender === 'female'
      ? __('bà', 'laca')
      : ''
  const named = prefix ? `${prefix} ${parent.full_name}` : parent.full_name
  return ref ? `${named} (${ref})` : named
}

function formatLineageSentence(
  entry: BookEntry,
  refMap: Map<string, string>
): string | null {
  if (entry.parents.length === 0) return null
  const parentStr = entry.parents
    .map((p) => formatParentLink(p.person, refMap))
    .join(` ${__('và', 'laca')} `)

  const childKind =
    entry.person.gender === 'male'
      ? __('Con trai', 'laca')
      : entry.person.gender === 'female'
      ? __('Con gái', 'laca')
      : __('Con', 'laca')

  if (entry.orderLabel) {
    return sprintf(
      /* translators: 1: Con trai/Con gái/Con, 2: thứ bậc (vd Thứ Ba), 3: cha mẹ */
      __('%1$s (%2$s) của %3$s.', 'laca'),
      childKind,
      entry.orderLabel.toLowerCase(),
      parentStr
    )
  }
  return sprintf(
    /* translators: 1: Con trai/Con gái/Con, 2: cha mẹ */
    __('%1$s của %2$s.', 'laca'),
    childKind,
    parentStr
  )
}

function formatSpouseMeta(spouse: LineageBookPerson): string | null {
  const parts: string[] = []
  const gio = formatShortAnniversary(spouse)
  if (gio) {
    /* translators: %s: ngày giỗ ngắn (vd 20/3 âm) */
    parts.push(sprintf(__('giỗ %s', 'laca'), gio))
  }
  const burial = formatPrintBurial(spouse)
  if (burial) parts.push(burial)
  if (spouse.note?.trim()) parts.push(spouse.note.trim())
  return parts.length > 0 ? parts.join(' · ') : null
}

function SpouseChildrenBox({
  group,
  compactKids
}: {
  group: BookSpouseChildrenGroup
  compactKids: boolean
}) {
  const sp = group.spouse
  const spYears = sp ? formatLifeYears(sp) : ''
  const spMeta = sp && !group.outOfWedlock ? formatSpouseMeta(sp) : null

  return (
    <div className='gp-spouse'>
      <div className='gp-spouse-head'>
        <span className='gp-role'>{group.roleLabel}</span>
        {sp && !group.outOfWedlock && (
          <>
            {sp.full_name}
            {sp.is_deceased && <LotusIcon />}
            {spYears && (
              <span className='gp-muted' style={{ fontWeight: 400 }}>
                {' '}
                ({spYears})
              </span>
            )}
          </>
        )}
      </div>
      {spMeta && (
        <div className='gp-muted' style={{ fontSize: '10pt' }}>
          {spMeta}
        </div>
      )}
      {group.children.length > 0 && (
        <>
          <div style={{ marginTop: '1.5mm', fontWeight: 500 }}>
            {__('Các con:', 'laca')}
          </div>
          <ol className='gp-kids'>
            {group.children.map((child, idx) => {
              const years = formatLifeYears(child.person)
              // Mẫu E chỉ in tên + số mục; riêng con không có mục riêng trong sách vẫn giữ năm sinh–mất.
              const showYears = (!compactKids || !child.ref) && years
              return (
                <li key={child.person.id}>
                  <span className='gp-n'>{idx + 1}.</span>
                  <span>
                    {child.person.full_name}
                    {(!compactKids || !child.ref) &&
                      child.person.is_deceased && <LotusIcon />}
                    {showYears && <span className='gp-muted'> ({years})</span>}
                    {child.adopted && (
                      <span className='gp-muted'>
                        {' '}
                        {__('(con nuôi)', 'laca')}
                      </span>
                    )}
                    {child.outOfWedlock && (
                      <span className='gp-muted'>
                        {' '}
                        {__('(con ngoài giá thú)', 'laca')}
                      </span>
                    )}
                  </span>
                  {child.ref && <span className='gp-ref'>→ {child.ref}</span>}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

/** Mẫu A (đầy đủ) và Mẫu E (không lặp năm sinh–mất của con đã có mục riêng). */
function EntryFull({
  entry,
  refMap,
  compactKids
}: {
  entry: BookEntry
  refMap: Map<string, string>
  compactKids: boolean
}) {
  const p = entry.person
  const years = formatLifeYears(p)
  const lineage = formatLineageSentence(entry, refMap)
  const born = formatPrintBirthDetail(p)
  const died = formatPrintDeathDetail(p)
  const gio = formatFullAnniversary(p)
  const buried = formatPrintBurial(p)

  return (
    <article className='gp-entry'>
      <div className='gp-entry-ref'>
        {entry.ref}
        {entry.orderLabel && <small>{entry.orderLabel}</small>}
      </div>
      <div>
        <h3 className='gp-entry-name'>
          {p.full_name}
          {p.is_deceased && <LotusIcon />}
          {years && <span className='gp-entry-years'>{years}</span>}
        </h3>
        {p.other_names && (
          <div className='gp-muted' style={{ fontSize: '10pt' }}>
            {sprintf(
              /* translators: %s: tên gọi khác / tự / hiệu */
              __('Tên khác: %s', 'laca'),
              p.other_names
            )}
          </div>
        )}
        {lineage && <div className='gp-entry-lineage'>{lineage}</div>}

        {(born || died || gio || buried) && (
          <dl className='gp-dl'>
            {born && (
              <>
                <dt>{__('Sinh', 'laca')}</dt>
                <dd>{born}</dd>
              </>
            )}
            {died && (
              <>
                <dt>{__('Mất', 'laca')}</dt>
                <dd>{died}</dd>
              </>
            )}
            {gio && (
              <>
                <dt>{__('Ngày giỗ', 'laca')}</dt>
                <dd>
                  <b>{gio}</b>
                </dd>
              </>
            )}
            {buried && (
              <>
                <dt>{__('An táng', 'laca')}</dt>
                <dd>{buried}</dd>
              </>
            )}
          </dl>
        )}

        {entry.childrenBySpouse.map((grp, idx) => (
          <SpouseChildrenBox
            key={grp.spouse?.id ?? `unknown-${idx}`}
            group={grp}
            compactKids={compactKids}
          />
        ))}

        {p.note?.trim() && <p className='gp-note'>{p.note.trim()}</p>}
      </div>
    </article>
  )
}

/** Mẫu D: sách gọn (3 dòng mỗi người). */
function EntryCompact({
  entry,
  refMap
}: {
  entry: BookEntry
  refMap: Map<string, string>
}) {
  const p = entry.person
  const years = formatLifeYears(p)
  const gio = formatShortAnniversary(p)
  const parentRefs = entry.parents
    .map((pr) => refMap.get(pr.person.id) ?? pr.person.full_name)
    .filter(Boolean)

  const line2Parts: string[] = []
  if (entry.orderLabel && parentRefs.length > 0) {
    line2Parts.push(
      sprintf(
        /* translators: 1: thứ bậc, 2: số mục/tên cha mẹ */
        __('%1$s của %2$s', 'laca'),
        entry.orderLabel,
        parentRefs.join(', ')
      )
    )
  } else if (entry.orderLabel) {
    line2Parts.push(entry.orderLabel)
  } else if (parentRefs.length > 0) {
    line2Parts.push(
      sprintf(
        /* translators: %s: số mục/tên cha mẹ */
        __('Con của %s', 'laca'),
        parentRefs.join(', ')
      )
    )
  }

  return (
    <article className='gp-entry'>
      <div className='gp-entry-ref'>{entry.ref}</div>
      <div>
        <h3 className='gp-entry-name'>
          {p.full_name}
          {p.is_deceased && <LotusIcon />}
          {years && <span className='gp-entry-years'>{years}</span>}
        </h3>
        {(line2Parts.length > 0 || gio) && (
          <div className='gp-compact-line gp-muted'>
            {line2Parts.join(' · ')}
            {line2Parts.length > 0 && gio ? ' · ' : ''}
            {gio && (
              <>
                {__('Giỗ:', 'laca')}{' '}
                <b style={{ color: 'var(--gp-p-text)' }}>{gio}</b>
              </>
            )}
          </div>
        )}
        {entry.childrenBySpouse.length > 0 && (
          <div className='gp-compact-line'>
            {entry.childrenBySpouse.map((grp, idx) => (
              <span key={grp.spouse?.id ?? `u-${idx}`}>
                {idx > 0 && ' · '}
                {grp.spouse
                  ? `${grp.roleLabel.toLowerCase()} ${grp.spouse.full_name}`
                  : grp.roleLabel}
                {grp.children.length > 0 && (
                  <>
                    {': '}
                    {grp.children.map((c, ci) => (
                      <span key={c.person.id}>
                        {ci > 0 && ', '}
                        {c.ref ? (
                          <span className='gp-ref'>{c.ref}</span>
                        ) : (
                          c.person.full_name
                        )}
                      </span>
                    ))}
                  </>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

/** Mẫu B: mỗi gia đình một khối, thẻ vợ/chồng cạnh nhau (tối đa 3 cột), bảng con theo từng bà. */
function FamilyBlock({
  entry,
  refMap
}: {
  entry: BookEntry
  refMap: Map<string, string>
}) {
  const p = entry.person
  const years = formatLifeYears(p)
  const gio = formatFullAnniversary(p)
  const buried = formatPrintBurial(p)
  const lineage = formatLineageSentence(entry, refMap)

  const headingTitle =
    p.gender === 'female'
      ? sprintf(
          /* translators: %s: họ tên người nữ */
          __('Gia đình bà %s', 'laca'),
          p.full_name
        )
      : p.gender === 'male'
      ? sprintf(
          /* translators: %s: họ tên người nam */
          __('Gia đình ông %s', 'laca'),
          p.full_name
        )
      : sprintf(
          /* translators: %s: họ tên */
          __('Gia đình %s', 'laca'),
          p.full_name
        )

  const totalKids = entry.childrenBySpouse.reduce(
    (sum, grp) => sum + grp.children.length,
    0
  )
  const cols = Math.min(3, Math.max(1, 1 + entry.spouses.length))
  const coupleStyle = { '--cols': cols } as CSSProperties

  return (
    <section className={totalKids > 8 ? 'gp-fam gp-fam--long' : 'gp-fam'}>
      <div className='gp-fam-head'>
        <span className='gp-ref' style={{ fontSize: '14pt' }}>
          {entry.ref}
        </span>
        <h3>{headingTitle}</h3>
      </div>
      {lineage && (
        <p
          className='gp-muted'
          style={{ margin: '1.5mm 0 0', fontSize: '10pt' }}>
          {lineage}
        </p>
      )}

      {entry.spouses.length > 0 ? (
        <div className='gp-fam-couple' style={coupleStyle}>
          <div className='gp-fam-card'>
            {entry.orderLabel && (
              <span className='gp-role'>{entry.orderLabel}</span>
            )}
            <h4>
              {p.full_name}
              {p.is_deceased && <LotusIcon />}
            </h4>
            {years && <div>{years}</div>}
            {gio && (
              <div className='gp-muted'>
                {sprintf(
                  /* translators: %s: ngày giỗ đầy đủ */
                  __('Giỗ: %s', 'laca'),
                  gio
                )}
              </div>
            )}
            {buried && <div className='gp-muted'>{buried}</div>}
          </div>
          {entry.spouses.map((sp) => {
            const spYears = formatLifeYears(sp.person)
            const spMeta = formatSpouseMeta(sp.person)
            return (
              <div key={sp.person.id} className='gp-fam-card'>
                <span className='gp-role'>{sp.roleLabel}</span>
                <h4>
                  {sp.person.full_name}
                  {sp.person.is_deceased && <LotusIcon />}
                </h4>
                {spYears && <div>{spYears}</div>}
                {spMeta && <div className='gp-muted'>{spMeta}</div>}
              </div>
            )
          })}
        </div>
      ) : (
        <div className='gp-fam-couple' style={{ '--cols': 1 } as CSSProperties}>
          <div className='gp-fam-card'>
            {entry.orderLabel && (
              <span className='gp-role'>{entry.orderLabel}</span>
            )}
            <h4>
              {p.full_name}
              {p.is_deceased && <LotusIcon />}
            </h4>
            {years && <div>{years}</div>}
            {gio && (
              <div className='gp-muted'>
                {sprintf(
                  /* translators: %s: ngày giỗ */
                  __('Giỗ: %s', 'laca'),
                  gio
                )}
              </div>
            )}
            {buried && <div className='gp-muted'>{buried}</div>}
          </div>
        </div>
      )}

      {entry.childrenBySpouse
        .filter((grp) => grp.children.length > 0)
        .map((grp, idx) => (
          <table
            key={grp.spouse?.id ?? `unknown-${idx}`}
            className='gp-fam-table'>
            <caption>
              {grp.outOfWedlock
                ? grp.roleLabel
                : grp.spouse
                ? sprintf(
                    /* translators: 1: vai vợ/chồng, 2: họ tên */
                    __('Con với %1$s %2$s', 'laca'),
                    grp.roleLabel.toLowerCase(),
                    grp.spouse.full_name
                  )
                : sprintf(
                    /* translators: %s: Chưa rõ mẹ / Chưa rõ cha */
                    __('Các con (%s)', 'laca'),
                    grp.roleLabel
                  )}
            </caption>
            <thead>
              <tr>
                <th>{__('Thứ', 'laca')}</th>
                <th>{__('Họ tên', 'laca')}</th>
                <th>{__('Năm sinh – mất', 'laca')}</th>
                <th>{__('Mục', 'laca')}</th>
              </tr>
            </thead>
            <tbody>
              {grp.children.map((child, ci) => (
                <tr key={child.person.id}>
                  <td>{ci + 1}</td>
                  <td>
                    {child.person.full_name}
                    {child.person.is_deceased && <LotusIcon />}
                    {child.adopted && (
                      <span className='gp-muted'>
                        {' '}
                        {__('(con nuôi)', 'laca')}
                      </span>
                    )}
                    {child.outOfWedlock && (
                      <span className='gp-muted'>
                        {' '}
                        {__('(con ngoài giá thú)', 'laca')}
                      </span>
                    )}
                  </td>
                  <td>{formatLifeYears(child.person) || '—'}</td>
                  <td className='gp-ref'>{child.ref ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

      {p.note?.trim() && <p className='gp-note'>{p.note.trim()}</p>}
    </section>
  )
}

/** Mẫu C: một đoạn tra cứu hai cột gọn chữ. */
function DictEntry({
  entry,
  refMap
}: {
  entry: BookEntry
  refMap: Map<string, string>
}) {
  const p = entry.person
  const years = formatLifeYears(p)
  const lineage = formatLineageSentence(entry, refMap)
  const born = formatPrintBirthDetail(p)
  const died = formatPrintDeathDetail(p)
  const gio = formatFullAnniversary(p)
  const buried = formatPrintBurial(p)

  return (
    <p>
      <span className='gp-ref'>{entry.ref}</span>{' '}
      <span className='gp-nm'>{p.full_name}</span>
      {p.is_deceased && <LotusIcon />}
      {years ? ` (${years})` : ''}. {lineage ? `${lineage} ` : ''}
      {born
        ? `${sprintf(
            /* translators: %s: ngày/năm sinh */
            __('Sinh %s.', 'laca'),
            born
          )} `
        : ''}
      {died
        ? `${sprintf(
            /* translators: %s: ngày/năm mất */
            __('Mất %s.', 'laca'),
            died
          )} `
        : ''}
      {gio && (
        <>
          {__('Giỗ:', 'laca')} <b>{gio.toLowerCase()}</b>.{' '}
        </>
      )}
      {buried
        ? `${sprintf(
            /* translators: %s: nơi an táng */
            __('An táng tại %s.', 'laca'),
            buried
          )} `
        : ''}
      {entry.childrenBySpouse.map((grp, idx) => {
        const spYears = grp.spouse ? formatLifeYears(grp.spouse) : ''
        return (
          <span key={grp.spouse?.id ?? `u-${idx}`}>
            {grp.spouse
              ? `${grp.roleLabel}: ${grp.spouse.full_name}${
                  spYears ? ` (${spYears})` : ''
                }`
              : grp.roleLabel}
            {grp.children.length > 0 && (
              <>
                {'; '}
                {__('con:', 'laca')}{' '}
                {grp.children.map((c, ci) => (
                  <span key={c.person.id}>
                    {ci > 0 && ', '}
                    {c.person.full_name}
                    {c.adopted ? ` ${__('(con nuôi)', 'laca')}` : ''}
                    {c.outOfWedlock
                      ? ` ${__('(con ngoài giá thú)', 'laca')}`
                      : ''}
                    {c.ref && (
                      <>
                        {' '}
                        <span className='gp-ref'>{c.ref}</span>
                      </>
                    )}
                  </span>
                ))}
              </>
            )}
            {'. '}
          </span>
        )
      })}
      {p.note?.trim() ?? ''}
    </p>
  )
}

/** Mẫu F: danh sách theo đời, nhóm theo cha mẹ, cột cố định. */
function GenerationListBlock({
  generation,
  entries,
  book,
  isFirst,
  branchRootId = null
}: {
  generation: number | null
  entries: BookEntry[]
  book: LineageBook
  isFirst: boolean
  branchRootId?: string | null
}) {
  const title =
    generation != null
      ? sprintf(
          /* translators: %s: số đời dạng La Mã */
          __('Đời thứ %s', 'laca'),
          toRoman(generation)
        )
      : __('Chưa rõ đời', 'laca')
  const countText = sprintf(
    /* translators: %d: số thành viên */
    _n('%d người', '%d người', entries.length, 'laca'),
    entries.length
  )
  const groups = buildFamilyGroups(entries, book, { branchRootId })

  return (
    <div>
      <div className={isFirst ? 'gp-lst-gen' : 'gp-lst-gen gp-lst-gen--cont'}>
        <h2>{title}</h2>
        <span>{countText}</span>
      </div>

      {groups.map((group) => (
        <div
          key={group.key}
          className={
            group.entries.length <= 6
              ? 'gp-lst-group gp-lst-group--small'
              : 'gp-lst-group'
          }>
          <p className='gp-lst-parents'>{group.label}</p>
          <table className='gp-lst'>
            <colgroup>
              <col style={{ width: '8mm' }} />
              <col style={{ width: '15mm' }} />
              <col />
              <col style={{ width: '27mm' }} />
              <col style={{ width: '22mm' }} />
              <col style={{ width: '54mm' }} />
            </colgroup>
            <thead>
              <tr>
                <th />
                <th>{__('Mục', 'laca')}</th>
                <th>{__('Họ tên', 'laca')}</th>
                <th>{__('Sinh – Mất', 'laca')}</th>
                <th>{__('Ngày giỗ', 'laca')}</th>
                <th>{__('Vợ / Chồng', 'laca')}</th>
              </tr>
            </thead>
            <tbody>
              {group.entries.map((entry, idx) => {
                const p = entry.person
                const years = formatLifeYears(p) || '—'
                const gio = p.is_deceased
                  ? formatShortAnniversary(p) ?? __('Chưa rõ', 'laca')
                  : '—'
                return (
                  <tr key={p.id}>
                    <td className='gp-n'>{idx + 1}</td>
                    <td className='gp-ref'>{entry.ref}</td>
                    <td>
                      <span className='gp-nm'>{p.full_name}</span>
                      {p.is_deceased && <LotusIcon />}
                      {entry.orderLabel && (
                        <span className='gp-sub'>{entry.orderLabel}</span>
                      )}
                    </td>
                    <td className='gp-y'>{years}</td>
                    <td>{gio}</td>
                    <td>
                      {entry.spouses.length > 0 ? (
                        entry.spouses.map((sp, si) => (
                          <div key={sp.person.id}>
                            {si > 0 ? null : null}
                            {sp.roleLabel}: {sp.person.full_name}
                          </div>
                        ))
                      ) : (
                        <span className='gp-muted'>—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

export interface PrintGenerationBodyProps {
  generation: number | null
  entries: BookEntry[]
  book: LineageBook
  template: PrintTemplateId
  isFirst: boolean
  branchRootId?: string | null
}

export function PrintGenerationBody({
  generation,
  entries,
  book,
  template,
  isFirst,
  branchRootId = null
}: PrintGenerationBodyProps) {
  const refMap = buildRefMap(book)

  if (template === 'c') {
    const title =
      generation != null
        ? sprintf(
            /* translators: %s: số đời dạng La Mã */
            __('Đời thứ %s', 'laca'),
            toRoman(generation)
          )
        : __('Chưa rõ đời', 'laca')
    const countText = sprintf(
      /* translators: %d: số thành viên */
      _n('%d người', '%d người', entries.length, 'laca'),
      entries.length
    )
    return (
      <div>
        <div className={isFirst ? 'gp-band' : 'gp-band gp-band--cont'}>
          <h2>{title}</h2>
          <p>{countText}</p>
        </div>
        <div className='gp-dict'>
          {entries.map((entry) => (
            <DictEntry key={entry.person.id} entry={entry} refMap={refMap} />
          ))}
        </div>
      </div>
    )
  }

  if (template === 'f') {
    return (
      <GenerationListBlock
        generation={generation}
        entries={entries}
        book={book}
        isFirst={isFirst}
        branchRootId={branchRootId}
      />
    )
  }

  return (
    <section
      className='gp-sheet gp-sheet--pk'
      aria-label={
        generation != null
          ? sprintf(
              /* translators: %s: số đời dạng La Mã */
              __('Phả ký đời thứ %s', 'laca'),
              toRoman(generation)
            )
          : __('Phả ký chưa rõ đời', 'laca')
      }>
      {template === 'b' &&
        entries.map((entry) => (
          <FamilyBlock key={entry.person.id} entry={entry} refMap={refMap} />
        ))}
      {template === 'd' &&
        entries.map((entry) => (
          <EntryCompact key={entry.person.id} entry={entry} refMap={refMap} />
        ))}
      {(template === 'a' || template === 'e') &&
        entries.map((entry) => (
          <EntryFull
            key={entry.person.id}
            entry={entry}
            refMap={refMap}
            compactKids={template === 'e'}
          />
        ))}
    </section>
  )
}
