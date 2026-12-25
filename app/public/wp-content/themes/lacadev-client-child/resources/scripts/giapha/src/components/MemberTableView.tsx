'use client'

import { Fragment, useMemo } from 'react'

import PersonAvatarCircle from '@/components/PersonAvatarCircle'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Person, Relationship } from '@/types'
import {
  formatFamilyRelationSummary,
  formatFamilyRoleBadge,
  formatLifeSpan,
  isPersonDeceased
} from '@/utils/memberTableFormat'

interface MemberTableViewProps {
  persons: Person[]
  groupByGeneration: boolean
  generationSort: 'generation_asc' | 'generation_desc'
  parentsOf: Map<string, string[]>
  spousesOf: Map<string, string[]>
  childrenOf: Map<string, string[]>
  relationships: Relationship[]
  personMap: Map<string, Person>
}

interface TableGroup {
  gen: number | null
  persons: Person[]
}

/**
 * Danh sách thành viên phương án B — bảng gọn theo đời (GP-06):
 *  - >= 1024px: 5 cột (Họ tên, Năm sinh – mất, Cha mẹ / vợ chồng, Vai trong họ, Tình trạng)
 *  - 640–1023px: ẩn cột "Vai trong họ"
 *  - <= 639px: danh sách 1 dòng gọn không cuộn ngang (avatar, tên, năm, 1 dòng quan hệ)
 */
export default function MemberTableView({
  persons,
  groupByGeneration,
  generationSort,
  parentsOf,
  spousesOf,
  childrenOf,
  relationships,
  personMap
}: MemberTableViewProps) {
  const { t } = useI18n()
  const { setMemberModalId, hoverCard } = useMemberListView()

  const groups = useMemo<TableGroup[]>(() => {
    if (!groupByGeneration) {
      return [{ gen: null, persons }]
    }
    const map = new Map<number, Person[]>()
    for (const p of persons) {
      const g = p.generation ?? 0
      const list = map.get(g)
      if (list) list.push(p)
      else map.set(g, [p])
    }
    return Array.from(map.entries())
      .sort(([a], [b]) =>
        generationSort === 'generation_desc' ? b - a : a - b
      )
      .map(([gen, list]) => ({ gen, persons: list }))
  }, [persons, groupByGeneration, generationSort])

  const renderGroupTitle = (gen: number, count: number) =>
    gen === 0
      ? t('tableUnknownGenHeader', { count })
      : t('tableGenGroupHeader', { generation: gen, count })

  const openDetail = (personId: string) => {
    hoverCard.closeNow()
    setMemberModalId(personId)
  }

  return (
    <div className='vui-card overflow-hidden'>
      {/* Desktop & Tablet (>= 640px): bảng gọn theo đời */}
      <div className='hidden sm:block'>
        <table className='gp-table'>
          <thead>
            <tr>
              <th scope='col'>{t('tableColName')}</th>
              <th scope='col'>{t('tableColLifeYears')}</th>
              <th scope='col'>{t('tableColFamilyRel')}</th>
              <th scope='col' className='hidden lg:table-cell'>
                {t('tableColRole')}
              </th>
              <th scope='col'>{t('tableColStatus')}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, gIdx) => (
              <Fragment key={group.gen ?? `flat-${gIdx}`}>
                {group.gen !== null && (
                  <tr className='gp-table-gen'>
                    <td colSpan={5}>
                      {renderGroupTitle(group.gen, group.persons.length)}
                    </td>
                  </tr>
                )}
                {group.persons.map((person) => {
                  const dead = isPersonDeceased(person)
                  const lifeSpan = formatLifeSpan(person, t)
                  const relSummary = formatFamilyRelationSummary(
                    person,
                    parentsOf,
                    spousesOf,
                    childrenOf,
                    relationships,
                    personMap,
                    t
                  )
                  const roleBadge = formatFamilyRoleBadge(
                    person,
                    spousesOf,
                    relationships,
                    t
                  )
                  return (
                    <tr key={person.id}>
                      <td>
                        <div className='flex items-center gap-2.5'>
                          <PersonAvatarCircle person={person} size='sm' />
                          <button
                            type='button'
                            onClick={() => openDetail(person.id)}
                            onPointerEnter={(e) =>
                              hoverCard.handlePointerEnter(
                                person.id,
                                e.currentTarget,
                                e.pointerType
                              )
                            }
                            onPointerLeave={() =>
                              hoverCard.handlePointerLeave()
                            }
                            onFocus={(e) =>
                              hoverCard.handleFocus(person.id, e.currentTarget)
                            }
                            onBlur={(e) =>
                              hoverCard.handleBlur(
                                e.relatedTarget as Node | null
                              )
                            }
                            onKeyDown={(e) =>
                              hoverCard.handleAnchorKeyDown(e, person.id)
                            }
                            className='gp-focus rounded text-left font-semibold text-ink transition-colors hover:text-primary hover:underline'>
                            {person.full_name}
                          </button>
                        </div>
                      </td>
                      <td className='whitespace-nowrap text-ink-muted'>
                        {lifeSpan}
                      </td>
                      <td className='text-ink'>{relSummary}</td>
                      <td className='hidden whitespace-nowrap lg:table-cell'>
                        {roleBadge && (
                          <span
                            className={`gp-badge ${
                              roleBadge.tone === 'inlaw'
                                ? 'gp-badge--inlaw'
                                : 'gp-badge--gen'
                            }`}>
                            {roleBadge.label}
                          </span>
                        )}
                      </td>
                      <td className='whitespace-nowrap'>
                        <span
                          className={`gp-badge ${
                            dead ? 'gp-badge--dead' : 'gp-badge--alive'
                          }`}>
                          {dead
                            ? t('tableStatusDeceased')
                            : t('tableStatusAlive')}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile (<= 639px): mỗi người 1 dòng danh sách gọn, tuyệt đối không cuộn ngang */}
      <div className='divide-y divide-line sm:hidden'>
        {groups.map((group, gIdx) => (
          <Fragment key={group.gen ?? `m-flat-${gIdx}`}>
            {group.gen !== null && (
              <div className='bg-sunken px-3.5 py-2 font-display text-[15px] font-bold text-primary'>
                {renderGroupTitle(group.gen, group.persons.length)}
              </div>
            )}
            {group.persons.map((person) => {
              const lifeSpan = formatLifeSpan(person, t)
              const relSummary = formatFamilyRelationSummary(
                person,
                parentsOf,
                spousesOf,
                childrenOf,
                relationships,
                personMap,
                t
              )
              return (
                <button
                  key={person.id}
                  type='button'
                  onClick={() => openDetail(person.id)}
                  className='gp-focus flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-canvas'>
                  <PersonAvatarCircle person={person} size='sm' />
                  <div className='min-w-0 flex-1'>
                    <div className='flex items-baseline justify-between gap-2'>
                      <span className='truncate font-semibold text-ink'>
                        {person.full_name}
                      </span>
                      <span className='shrink-0 text-xs text-ink-muted'>
                        {lifeSpan}
                      </span>
                    </div>
                    <p className='mt-0.5 truncate text-xs text-ink-muted'>
                      {relSummary}
                    </p>
                  </div>
                </button>
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}
