'use client'

import { __ } from '@wordpress/i18n'
import Image from 'next/image'
import Link from 'next/link'

import DefaultAvatar from '@/components/DefaultAvatar'
import { EnrichedRelationship } from '@/components/relationship/relationshipTypes'
import { useUser } from '@/components/UserProvider'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import { useI18n } from '@/lib/i18n/useI18n'
import { OUT_OF_WEDLOCK_NOTE } from '@/types'
import { sortRelationshipGroup } from '@/utils/relationshipOrder'
import {
  formatMarriageStatusBadge,
  isDivorcedOrFormer,
  spouseRoleLabel
} from '@/utils/spouseLabel'
import { getAvatarBg } from '@/utils/styleHelpers'

interface RelationshipListProps {
  personId?: string
  relationships: EnrichedRelationship[]
  isAdmin: boolean
  canEdit: boolean
  onPersonClick: (id: string) => void
  onDelete: (relId: string) => void
  onAddParent?: () => void
}

const GROUP_ORDER = ['parent', 'spouse', 'child', 'child_in_law'] as const

export default function RelationshipList({
  personId,
  relationships,
  isAdmin,
  canEdit,
  onPersonClick,
  onDelete,
  onAddParent
}: RelationshipListProps) {
  const avatarUrl = useAvatarUrl()
  const { t } = useI18n()
  const { isGuest } = useUser()

  const groupByType = (type: (typeof GROUP_ORDER)[number]) =>
    sortRelationshipGroup(
      type,
      relationships.filter((r) => r.direction === type)
    )

  return (
    <>
      {/* List Sections */}
      {GROUP_ORDER.map((group) => {
        const items = groupByType(group)
        let title = ''
        if (group === 'parent') title = t('relationParent')
        if (group === 'spouse') title = t('relationSpouse')
        if (group === 'child') title = t('relationChildren')
        if (group === 'child_in_law') title = t('relationInLawChildren')

        if (items.length === 0 && !isAdmin) return null // Hide empty sections for members? Or show empty state?

        return (
          <div key={group} className='border-b border-line pb-4 last:border-0'>
            <h4 className='mb-3 flex items-center justify-between text-base font-semibold text-ink'>
              {title}
            </h4>
            {items.length > 0 ? (
              <ul className='space-y-3'>
                {items.map((rel, idx) => {
                  const hasDivorcedSpouse =
                    group === 'spouse' &&
                    items.some((it) => isDivorcedOrFormer(it.status))
                  const isDivorcedSpouse =
                    group === 'spouse' && isDivorcedOrFormer(rel.status)
                  const isOutOfWedlock =
                    (group === 'child' || group === 'parent') &&
                    rel.type === 'biological_child' &&
                    (rel.note?.trim() ?? '') === OUT_OF_WEDLOCK_NOTE
                  const displayNote =
                    group === 'spouse'
                      ? spouseRoleLabel({
                          note: rel.note,
                          spouseGender: rel.targetPerson.gender,
                          spouseCount: items.length,
                          orderIndex: idx,
                          status: rel.status,
                          hasDivorcedSpouse
                        })
                      : isOutOfWedlock
                      ? null
                      : rel.note
                  const statusBadge =
                    group === 'spouse'
                      ? formatMarriageStatusBadge(
                          rel.status,
                          rel.endedYear,
                          isGuest
                        )
                      : null
                  return (
                    <li
                      key={rel.id}
                      data-marriage-status={
                        group === 'spouse' ? rel.status ?? 'active' : undefined
                      }
                      className={`group flex items-center justify-between ${
                        isDivorcedSpouse
                          ? 'rounded-lg border border-dashed border-line-strong px-2'
                          : ''
                      }`}>
                      <button
                        type='button'
                        onClick={() => onPersonClick(rel.targetPerson.id)}
                        className='-mx-2.5 flex flex-1 items-center gap-3 rounded-lg p-2.5 text-left transition-colors duration-200 hover:bg-fill'>
                        <div
                          className={`flex size-8 items-center justify-center overflow-hidden rounded-full text-sm text-canvas ${getAvatarBg(
                            rel.targetPerson.gender
                          )}`}>
                          {avatarUrl(rel.targetPerson.avatar_url) ? (
                            <Image
                              unoptimized
                              src={avatarUrl(rel.targetPerson.avatar_url)!}
                              alt=''
                              className='gp-av-img h-full w-full object-cover'
                              width={32}
                              height={32}
                            />
                          ) : (
                            <DefaultAvatar
                              gender={rel.targetPerson.gender}
                              size={32}
                            />
                          )}
                        </div>
                        <div className='flex flex-col'>
                          <div className='flex flex-wrap items-center gap-1.5'>
                            <span className='text-sm font-medium text-ink'>
                              {rel.targetPerson.full_name}
                            </span>
                            {rel.type === 'adopted_child' && (
                              <span className='rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted'>
                                {__('Con nuôi', 'laca')}
                              </span>
                            )}
                            {isOutOfWedlock && (
                              <span className='rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted'>
                                {__('Con rơi', 'laca')}
                              </span>
                            )}
                          </div>
                          {displayNote && (
                            <span className='mt-0.5 text-sm text-ink-muted'>
                              ({displayNote}
                              {statusBadge ? ` · ${statusBadge}` : ''})
                            </span>
                          )}
                        </div>
                      </button>
                      {canEdit && rel.direction !== 'child_in_law' && (
                        <button
                          type='button'
                          onClick={() => onDelete(rel.id)}
                          className='ml-2 flex items-center justify-center rounded-md p-2 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger sm:p-2.5 print:hidden'
                          title={t('deleteRelationship')}
                          aria-label={t('deleteRelationship')}>
                          <svg
                            aria-hidden='true'
                            xmlns='http://www.w3.org/2000/svg'
                            width='16'
                            height='16'
                            viewBox='0 0 24 24'
                            fill='none'
                            stroke='currentColor'
                            strokeWidth='2'
                            strokeLinecap='round'
                            strokeLinejoin='round'>
                            <path d='M3 6h18' />
                            <path d='M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' />
                            <path d='M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' />
                            <line x1='10' x2='10' y1='11' y2='17' />
                            <line x1='14' x2='14' y1='11' y2='17' />
                          </svg>
                        </button>
                      )}
                    </li>
                  )
                })}
                {group === 'parent' && items.length === 1 && (
                  <li className='flex items-center justify-between gap-2 rounded-lg border border-dashed border-line-strong bg-fill/40 px-3 py-2 text-sm text-ink-muted'>
                    <span>
                      {items[0].targetPerson.gender === 'male'
                        ? __('Mẹ: chưa rõ', 'laca')
                        : items[0].targetPerson.gender === 'female'
                        ? __('Cha: chưa rõ', 'laca')
                        : __('Cha/mẹ còn lại: chưa rõ', 'laca')}
                    </span>
                    {canEdit && onAddParent ? (
                      <button
                        type='button'
                        onClick={onAddParent}
                        className='vui-btn text-xs'
                        data-variant='secondary'
                        data-size='sm'>
                        {__('Bổ sung', 'laca')}
                      </button>
                    ) : !canEdit && personId ? (
                      <Link
                        href={`/dashboard/dong-gop?edit=${encodeURIComponent(
                          personId
                        )}&field=missing_second_parent`}
                        className='vui-btn text-xs'
                        data-variant='secondary'
                        data-size='sm'>
                        {__('Đề xuất bổ sung', 'laca')}
                      </Link>
                    ) : null}
                  </li>
                )}
              </ul>
            ) : (
              <p className='text-sm text-ink-muted italic'>
                {t('noFamilyInfo')}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}
