'use client'

import { __, sprintf } from '@wordpress/i18n'
import { Award, Calendar, Lock, Sparkles, Users } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useUser } from '@/components/UserProvider'
import { buildLoginUrl } from '@/lib/config'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { computeLongevityReport, type LongevityEntry } from '@/utils/longevity'

function LongevityPersonCard({
  entry,
  branchName,
  showMilestoneBadge
}: {
  entry: LongevityEntry
  branchName: string | null
  showMilestoneBadge: boolean
}) {
  const lunarBirthLabel =
    entry.birthLunarDay && entry.birthLunarMonth
      ? sprintf(
          /* translators: 1: lunar day, 2: lunar month */
          __('Sinh âm lịch: %1$d/%2$d', 'laca'),
          entry.birthLunarDay,
          entry.birthLunarMonth
        ) + (entry.birthLunarLeap ? ` (${__('nhuận', 'laca')})` : '')
      : null

  return (
    <Link
      href={`/dashboard/members/${encodeURIComponent(entry.person.id)}`}
      className='group vui-card flex items-start gap-4 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong'>
      <PersonAvatarCircle person={entry.person} size='md' />
      <div className='min-w-0 flex-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <span className='font-display text-lg font-bold text-ink group-hover:text-primary'>
            {entry.person.full_name}
          </span>
          {showMilestoneBadge ? (
            <span className='rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary'>
              {sprintf(
                /* translators: %d: milestone lunar age */
                __('Mừng thọ %d tuổi (tuổi âm)', 'laca'),
                entry.lunarAge
              )}
            </span>
          ) : (
            <span className='rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-ink'>
              {sprintf(
                /* translators: %d: lunar age */
                __('%d tuổi âm', 'laca'),
                entry.lunarAge
              )}
            </span>
          )}
        </div>

        <p className='mt-1 text-[15px] text-ink'>
          {sprintf(
            /* translators: 1: birth year, 2: Can Chi year */
            __('Sinh năm %1$d (%2$s)', 'laca'),
            entry.birthLunarYear,
            entry.birthCanChi
          )}
          {entry.estimated && (
            <span className='ml-1 text-sm text-ink-muted'>
              {__('(ước tính)', 'laca')}
            </span>
          )}
        </p>

        {lunarBirthLabel && (
          <p className='mt-0.5 flex items-center gap-1 text-sm text-ink-muted'>
            <Calendar className='size-3.5 shrink-0' aria-hidden='true' />
            <span>{lunarBirthLabel}</span>
          </p>
        )}

        <div className='mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted'>
          {entry.person.generation != null && (
            <span>
              {sprintf(
                /* translators: %d: generation number */
                __('Đời %d', 'laca'),
                entry.person.generation
              )}
            </span>
          )}
          {branchName && (
            <span className='rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-ink'>
              {branchName}
            </span>
          )}
        </div>

        {entry.lineagePath && (
          <p className='mt-1 truncate text-xs text-ink-muted'>
            {entry.lineagePath}
          </p>
        )}
      </div>
    </Link>
  )
}

export default function LongevityPage() {
  const { isGuest, settings } = useUser()
  const { persons, relationships, personBranches, branchOfPerson, loading } =
    useSnapshot()

  const blockedForGuest = Boolean(
    isGuest && settings.privacy_hide_living_for_guests
  )

  const report = useMemo(
    () =>
      computeLongevityReport(persons, {
        milestones: settings.longevity_milestones,
        seniorAge: settings.longevity_senior_age,
        relationships,
        personBranches
      }),
    [
      persons,
      relationships,
      personBranches,
      settings.longevity_milestones,
      settings.longevity_senior_age
    ]
  )

  if (blockedForGuest) {
    const loginHref =
      typeof window !== 'undefined' ? buildLoginUrl(window.location.href) : ''
    return (
      <main className='mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center p-4 sm:p-8'>
        <div className='vui-card w-full p-8 text-center'>
          <div className='mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary'>
            <Lock className='size-7' aria-hidden='true' />
          </div>
          <h1 className='font-display text-2xl font-bold text-ink'>
            {__('Mừng thọ & Các cụ cao niên', 'laca')}
          </h1>
          <p className='mt-2 text-[15px] text-ink-muted'>
            {__(
              'Trang này hiển thị thông tin người còn sống nên hiện chỉ dành cho thành viên dòng họ đã đăng nhập.',
              'laca'
            )}
          </p>
          {loginHref && (
            <a
              href={loginHref}
              className='vui-btn mt-6 inline-flex min-h-11'
              data-variant='primary'>
              {__('Đăng nhập để xem', 'laca')}
            </a>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className='mx-auto flex w-full max-w-7xl flex-1 flex-col p-4 pb-24 sm:p-8 md:pb-10'>
      <header className='mb-6'>
        <h1 className='flex items-center gap-2.5 font-display text-2xl font-bold text-ink sm:text-3xl'>
          <Award className='size-7 text-primary' aria-hidden='true' />
          <span>{__('Mừng thọ & Các cụ cao niên', 'laca')}</span>
        </h1>
        <p className='mt-1.5 text-[15px] text-ink-muted'>
          {sprintf(
            /* translators: 1: comma-separated milestone ages, 2: senior threshold age */
            __(
              'Tính theo tuổi âm (tuổi mụ). Các mốc mừng thọ: %1$s tuổi. Ngưỡng cao niên từ %2$d tuổi trở lên.',
              'laca'
            ),
            report.milestones.join(', '),
            report.seniorAge
          )}
        </p>
      </header>

      {report.excludedSuspectCount > 0 && (
        <div className='mb-6 rounded-xl border border-line bg-raised px-4 py-3 text-sm text-ink-muted'>
          {sprintf(
            /* translators: %d: count of unconfirmed people over 105 */
            __(
              'Có %d thành viên tuổi trên 105 chưa xác nhận còn sống/đã mất nên tạm không xếp vào danh sách này.',
              'laca'
            ),
            report.excludedSuspectCount
          )}{' '}
          <Link
            href='/dashboard/con-thieu'
            className='font-medium text-primary underline'>
            {__('Xem trong Thông tin còn thiếu', 'laca')}
          </Link>
        </div>
      )}

      {loading && persons.length === 0 ? (
        <div className='vui-card p-8 text-center text-[15px] text-ink-muted'>
          {__('Đang tính tuổi mừng thọ…', 'laca')}
        </div>
      ) : (
        <div className='space-y-8'>
          {/* Năm nay */}
          <section data-testid='longevity-current-year'>
            <h2 className='mb-3 flex items-center gap-2 font-display text-xl font-bold text-ink'>
              <Sparkles className='size-5 text-primary' aria-hidden='true' />
              <span>
                {sprintf(
                  /* translators: %s: current lunar year name and number, e.g. Bính Ngọ (2026) */
                  __('Năm nay — %s', 'laca'),
                  report.currentYearLabel
                )}
              </span>
            </h2>
            {report.currentYearCelebrants.length === 0 ? (
              <div className='vui-card p-5 text-[15px] text-ink-muted'>
                {__(
                  'Năm nay chưa có cụ nào tròn mốc mừng thọ trong dữ liệu đã ghi năm sinh.',
                  'laca'
                )}
              </div>
            ) : (
              <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
                {report.currentYearCelebrants.map((entry) => (
                  <LongevityPersonCard
                    key={entry.person.id}
                    entry={entry}
                    branchName={branchOfPerson(entry.person.id)?.name ?? null}
                    showMilestoneBadge
                  />
                ))}
              </div>
            )}
          </section>

          {/* Năm tới */}
          <section data-testid='longevity-next-year'>
            <h2 className='mb-3 flex items-center gap-2 font-display text-xl font-bold text-ink'>
              <Calendar className='size-5 text-primary' aria-hidden='true' />
              <span>
                {sprintf(
                  /* translators: %s: next lunar year name and number, e.g. Đinh Mùi (2027) */
                  __('Năm tới — %s', 'laca'),
                  report.nextYearLabel
                )}
              </span>
            </h2>
            {report.nextYearCelebrants.length === 0 ? (
              <div className='vui-card p-5 text-[15px] text-ink-muted'>
                {__(
                  'Năm tới chưa có cụ nào tròn mốc mừng thọ trong dữ liệu đã ghi năm sinh.',
                  'laca'
                )}
              </div>
            ) : (
              <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
                {report.nextYearCelebrants.map((entry) => (
                  <LongevityPersonCard
                    key={entry.person.id}
                    entry={entry}
                    branchName={branchOfPerson(entry.person.id)?.name ?? null}
                    showMilestoneBadge
                  />
                ))}
              </div>
            )}
          </section>

          {/* Các cụ cao niên */}
          <section data-testid='longevity-seniors'>
            <h2 className='mb-3 flex items-center gap-2 font-display text-xl font-bold text-ink'>
              <Users className='size-5 text-primary' aria-hidden='true' />
              <span>
                {sprintf(
                  /* translators: %d: count of seniors */
                  __('Các cụ cao niên (%d)', 'laca'),
                  report.seniors.length
                )}
              </span>
            </h2>
            {report.seniors.length === 0 ? (
              <div className='vui-card p-5 text-[15px] text-ink-muted'>
                {__(
                  'Chưa có thành viên còn sống nào đạt ngưỡng cao niên trong dữ liệu hiện có.',
                  'laca'
                )}
              </div>
            ) : (
              <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {report.seniors.map((entry) => (
                  <LongevityPersonCard
                    key={entry.person.id}
                    entry={entry}
                    branchName={branchOfPerson(entry.person.id)?.name ?? null}
                    showMilestoneBadge={false}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
