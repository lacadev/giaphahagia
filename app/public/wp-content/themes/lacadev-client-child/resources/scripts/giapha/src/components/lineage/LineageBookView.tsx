import { __, sprintf } from '@wordpress/i18n'
import { Printer } from 'lucide-react'
import Link from 'next/link'

import { EmptyState } from '@/components/ui/empty-state'
import { Motif } from '@/components/ui/motif'
import { Seal } from '@/components/ui/seal'
import type { BookEntry, LineageBook } from '@/utils/lineageBook'

import BookContents from './BookContents'
import BookPerson, { type Translate } from './BookPerson'

interface Section {
  id: string
  label: string
  /** null: the members whose generation is unknown. */
  generation: number | null
  entries: BookEntry[]
}

/**
 * "Phả ký" on screen and on paper. On screen the contents stay beside the
 * text; printed, the cover with its own contents takes page 1 and every
 * generation starts a new page.
 */
export default function LineageBookView({
  book,
  introduction,
  printedOn,
  isAdmin,
  branchRootName = null,
  branchRootId = null,
  t
}: {
  book: LineageBook
  /** The text about the family, printed before the contents. */
  introduction: string
  printedOn: string
  isAdmin: boolean
  branchRootName?: string | null
  branchRootId?: string | null
  t: Translate
}) {
  const title = book.surname
    ? t('lineageBookTitleSurname', { surname: book.surname })
    : t('lineageBookTitle')
  const sections: Section[] = book.generations.map((g) => ({
    id: `gen-${g.generation}`,
    label: t('lineageBookGeneration', { n: g.generation }),
    generation: g.generation,
    entries: g.entries
  }))
  if (book.unknown.length > 0)
    sections.push({
      id: 'gen-unknown',
      label: t('lineageBookUnknownGeneration'),
      generation: null,
      entries: book.unknown
    })
  const total = sections.reduce((sum, s) => sum + s.entries.length, 0)
  const people = (count: number) => t('lineageBookMembers', { count })
  const nameIndex = sections
    .flatMap((s) =>
      s.entries.map((entry) => ({
        id: entry.person.id,
        name: entry.person.full_name,
        genLabel: s.label,
        ordinal: entry.ordinal
      }))
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))

  return (
    // No overflow here: a scroll container would stop the contents from sticking.
    <main className='lineage-book mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0'>
      <header className='enter vui-card gp-book-cover relative mb-4 overflow-hidden lg:mb-8 print:border print:border-line-strong print:bg-transparent'>
        {/* The fade sits on a wrapper: the motif itself is drawn with a mask */}
        <div className='absolute inset-y-0 right-0 w-1/2 [mask-image:linear-gradient(to_left,black,transparent)] text-primary print:hidden'>
          <Motif name='may' className='h-full' />
        </div>
        <div className='relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-8 print:flex-col print:items-center print:py-16 print:text-center'>
          <Seal size='lg' decorative>
            {['Phả', 'Ký']}
          </Seal>
          <div className='min-w-0 flex-1'>
            <h1 className='font-display text-title font-semibold text-balance text-ink print:text-3xl'>
              {title}
            </h1>
            {branchRootName && (
              <p className='mt-1.5 text-sm font-semibold text-primary'>
                {sprintf(
                  /* translators: %s: tên trưởng chi */
                  __('Chi nhánh: %s', 'laca'),
                  branchRootName
                )}
              </p>
            )}
            <p className='mt-1 max-w-xl text-sm text-ink-muted print:mx-auto'>
              {t('lineageBookDescription')}
            </p>
            {total > 0 && (
              <p className='mt-3 text-sm font-medium text-ink'>
                {t('lineageBookGenerationCount', {
                  count: book.generations.length
                })}
                {' · '}
                {people(total)}
                <span className='hidden print:inline'> · {printedOn}</span>
              </p>
            )}
          </div>
          {total > 0 && (
            <Link
              href={
                branchRootId
                  ? `/dashboard/lineage/print?chi=${encodeURIComponent(
                      branchRootId
                    )}`
                  : '/dashboard/lineage/print'
              }
              className='vui-btn flex-1 sm:flex-none print:hidden'
              data-variant='secondary'>
              <Printer className='size-4' aria-hidden='true' />
              {__('In gia phả / Lưu PDF', 'laca')}
            </Link>
          )}
        </div>
      </header>

      {introduction && (
        <section
          aria-labelledby='book-introduction-title'
          className='vui-card mb-4 p-5 sm:p-8 lg:mb-8 print:break-before-page print:border-0 print:bg-transparent print:px-0 print:py-2'>
          <h2
            id='book-introduction-title'
            className='font-display text-heading font-semibold text-ink'>
            {t('familyIntroTitle')}
          </h2>
          <p className='mt-3 text-sm leading-relaxed break-words whitespace-pre-line text-ink'>
            {introduction}
          </p>
        </section>
      )}

      {total === 0 ? (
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
      ) : (
        <>
          <div className='hidden print:block print:break-before-page'>
            <h2 className='mt-2 font-display text-heading font-semibold text-ink'>
              {t('lineageBookToc')}
            </h2>
            <ul className='mt-3 space-y-1.5 text-sm text-ink'>
              {sections.map((s) => (
                <li
                  key={s.id}
                  className='flex items-baseline justify-between border-b border-dotted border-line-strong pb-1'>
                  <span>{s.label}</span>
                  <span>{people(s.entries.length)}</span>
                </li>
              ))}
              <li className='flex items-baseline justify-between border-b border-dotted border-line-strong pb-1'>
                <span>{__('Chỉ mục tên thành viên', 'laca')}</span>
                <span>{people(nameIndex.length)}</span>
              </li>
            </ul>
          </div>
          <div className='lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 print:block'>
            <BookContents
              items={sections.map((s) => ({
                id: s.id,
                label: s.label,
                count: `${s.entries.length}`
              }))}
            />
            <div className='space-y-10 pt-6 lg:pt-0 print:space-y-0 print:pt-0'>
              {sections.map((s) => (
                <section
                  key={s.id}
                  id={s.id}
                  aria-labelledby={`${s.id}-title`}
                  className='scroll-mt-36 lg:scroll-mt-24 print:break-before-page print:pt-2'>
                  <h2
                    id={`${s.id}-title`}
                    className='mb-4 flex items-center gap-3 font-display text-heading font-semibold text-ink'>
                    {s.generation !== null && (
                      <Seal size='sm' decorative>
                        {s.generation}
                      </Seal>
                    )}
                    {s.label}
                    <span className='font-sans text-sm font-normal text-ink-muted'>
                      {people(s.entries.length)}
                    </span>
                  </h2>
                  <div className='vui-card overflow-clip print:overflow-visible print:border-0 print:bg-transparent'>
                    {s.entries.map((entry) => (
                      <BookPerson key={entry.person.id} entry={entry} t={t} />
                    ))}
                  </div>
                </section>
              ))}

              {nameIndex.length > 0 && (
                <section
                  id='book-name-index'
                  aria-labelledby='book-name-index-title'
                  className='scroll-mt-36 lg:scroll-mt-24 print:break-before-page print:pt-2'>
                  <h2
                    id='book-name-index-title'
                    className='mb-4 font-display text-heading font-semibold text-ink'>
                    {__('Chỉ mục tên thành viên', 'laca')}
                  </h2>
                  <div className='vui-card p-5 print:border-0 print:bg-transparent print:p-0'>
                    <ul className='columns-1 gap-6 text-sm sm:columns-2 print:columns-2'>
                      {nameIndex.map((item) => (
                        <li
                          key={item.id}
                          className='mb-1.5 flex items-baseline justify-between gap-2 break-inside-avoid border-b border-dotted border-line pb-0.5'>
                          <a href={`#person-${item.id}`} className='vui-link'>
                            {item.name}
                          </a>
                          <span className='shrink-0 text-xs text-ink-muted'>
                            {item.genLabel} #{item.ordinal}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {isAdmin && (
        <p className='mt-10 text-sm print:hidden'>
          <Link href='/dashboard/lineage' className='vui-link font-medium'>
            {t('lineagePageTitle')}
          </Link>
        </p>
      )}
    </main>
  )
}
