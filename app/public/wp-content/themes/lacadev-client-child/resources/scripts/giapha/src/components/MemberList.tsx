'use client'

import { UserPlus } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'

import MemberListToolbar from '@/components/MemberListToolbar'
import MemberTableView from '@/components/MemberTableView'
import DrumMotif from '@/components/motifs/DrumMotif'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person, Relationship } from '@/types'
import {
  MEMBER_BATCH_SIZE,
  nextVisibleCount,
  takeBatch
} from '@/utils/batchedList'
import { listGenerations, matchesPersonFilter } from '@/utils/memberFilters'
import { sortPersonsByGeneration, sortPersonsFlat } from '@/utils/memberSorting'
import {
  buildPersonSearchIndex,
  matchesPersonSearch,
  type PersonSearchIndex
} from '@/utils/search'

const EMPTY_RELATIONSHIPS: Relationship[] = []

export default function MemberList({
  initialPersons,
  relationships = EMPTY_RELATIONSHIPS,
  canEdit = false
}: {
  initialPersons: Person[]
  relationships?: Relationship[]
  canEdit?: boolean
}) {
  const { t } = useI18n()
  const { setShowCreateMember } = useMemberListView()
  const [searchTerm, setSearchTerm] = useState('')
  const [sortOption, setSortOption] = useState('generation_asc')
  const [filterOption, setFilterOption] = useState('all')

  const deferredSearchTerm = useDeferredValue(searchTerm)
  const deferredFilterOption = useDeferredValue(filterOption)
  const deferredSortOption = useDeferredValue(sortOption)
  const isStale =
    deferredSearchTerm !== searchTerm ||
    deferredFilterOption !== filterOption ||
    deferredSortOption !== sortOption

  const personMap = useMemo(() => {
    const map = new Map<string, Person>()
    initialPersons.forEach((p) => map.set(p.id, p))
    return map
  }, [initialPersons])

  const searchIndex = useMemo(() => {
    const index = new Map<string, PersonSearchIndex>()
    initialPersons.forEach((p) => index.set(p.id, buildPersonSearchIndex(p)))
    return index
  }, [initialPersons])

  const filteredPersons = useMemo(() => {
    const query = deferredSearchTerm
    const activeFilter = deferredFilterOption

    return initialPersons.filter((person) => {
      const index = searchIndex.get(person.id)
      const matchesSearch =
        !query.trim() || (!!index && matchesPersonSearch(index, query))

      return matchesSearch && matchesPersonFilter(person, activeFilter)
    })
  }, [initialPersons, searchIndex, deferredSearchTerm, deferredFilterOption])

  const generations = useMemo(
    () => listGenerations(initialPersons),
    [initialPersons]
  )

  const { parentsOf, spousesOf, childrenOf } = useMemo(() => {
    const pOf = new Map<string, string[]>()
    const sOf = new Map<string, string[]>()
    const cOf = new Map<string, string[]>()

    relationships?.forEach((rel) => {
      if (rel.type === 'biological_child' || rel.type === 'adopted_child') {
        const parentId = rel.person_a
        const childId = rel.person_b
        if (!pOf.has(childId)) pOf.set(childId, [])
        pOf.get(childId)!.push(parentId)
        if (!cOf.has(parentId)) cOf.set(parentId, [])
        cOf.get(parentId)!.push(childId)
      } else if (rel.type === 'marriage') {
        const p1 = rel.person_a
        const p2 = rel.person_b
        if (!sOf.has(p1)) sOf.set(p1, [])
        if (!sOf.has(p2)) sOf.set(p2, [])
        sOf.get(p1)!.push(p2)
        sOf.get(p2)!.push(p1)
      }
    })

    return { parentsOf: pOf, spousesOf: sOf, childrenOf: cOf }
  }, [relationships])

  const sortedPersons = useMemo(() => {
    if (!deferredSortOption.includes('generation')) {
      return sortPersonsFlat(filteredPersons, deferredSortOption)
    }
    return sortPersonsByGeneration(
      filteredPersons,
      deferredSortOption,
      personMap,
      parentsOf,
      spousesOf
    )
  }, [filteredPersons, deferredSortOption, personMap, parentsOf, spousesOf])

  const batchKey = `${deferredSearchTerm}\u0000${deferredFilterOption}\u0000${deferredSortOption}`
  const [batch, setBatch] = useState({
    key: batchKey,
    visible: MEMBER_BATCH_SIZE
  })
  const visibleCount =
    batch.key === batchKey ? batch.visible : MEMBER_BATCH_SIZE
  const { shown, remaining, nextCount } = takeBatch(sortedPersons, visibleCount)

  const maxGenerationCount = generations.length

  return (
    <>
      <MemberListToolbar
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        filterOption={filterOption}
        generations={generations}
        onFilterOptionChange={setFilterOption}
        sortOption={sortOption}
        onSortOptionChange={setSortOption}
        canEdit={canEdit}
      />

      <div className='-mt-4 mb-4 flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-ink-muted'>
        <span aria-live='polite'>
          {searchTerm || filterOption !== 'all'
            ? t('showingMembers', {
                shown: filteredPersons.length,
                total: initialPersons.length
              })
            : t('tableSummaryMembersGens', {
                members: initialPersons.length,
                generations: maxGenerationCount
              })}
        </span>
      </div>

      <div
        className={`transition-opacity duration-150 ${
          isStale ? 'opacity-60' : ''
        }`}>
        {sortedPersons.length > 0 ? (
          <MemberTableView
            persons={shown}
            groupByGeneration={deferredSortOption.includes('generation')}
            generationSort={
              (deferredSortOption === 'generation_desc'
                ? 'generation_desc'
                : 'generation_asc') as 'generation_asc' | 'generation_desc'
            }
            parentsOf={parentsOf}
            spousesOf={spousesOf}
            childrenOf={childrenOf}
            relationships={relationships}
            personMap={personMap}
          />
        ) : initialPersons.length === 0 ? (
          <div className='vui-card flex flex-col items-center gap-3 px-6 py-14 text-center'>
            <span className='pointer-events-none text-gold opacity-70'>
              <DrumMotif size={120} rings={2} />
            </span>
            <h2 className='font-display text-xl font-bold text-ink'>
              {t('emptyFamilyTitle')}
            </h2>
            <p className='max-w-md text-sm text-ink-muted'>
              {t('emptyFamilyDesc')}
            </p>
            {canEdit && (
              <button
                type='button'
                onClick={() => setShowCreateMember(true)}
                className='vui-btn mt-2'
                data-variant='primary'>
                <UserPlus className='size-4' aria-hidden='true' />
                {t('addFirstMember')}
              </button>
            )}
          </div>
        ) : (
          <div className='vui-card flex flex-col items-center gap-3 px-6 py-12 text-center'>
            <p className='text-sm text-ink-muted'>{t('noMatchingMembers')}</p>
            {(searchTerm || filterOption !== 'all') && (
              <button
                type='button'
                onClick={() => {
                  setSearchTerm('')
                  setFilterOption('all')
                }}
                className='vui-btn'
                data-variant='secondary'>
                {t('clearFilters')}
              </button>
            )}
          </div>
        )}

        {remaining > 0 && (
          <div className='mt-8 flex flex-col items-center gap-3'>
            <p className='text-sm text-ink-muted' aria-live='polite'>
              {t('membersShownOfTotal', {
                shown: shown.length,
                total: sortedPersons.length
              })}
            </p>
            <button
              type='button'
              onClick={() =>
                setBatch({
                  key: batchKey,
                  visible: nextVisibleCount(visibleCount, sortedPersons.length)
                })
              }
              className='vui-btn'
              data-variant='secondary'>
              {t('showMoreMembers', { count: nextCount })}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
