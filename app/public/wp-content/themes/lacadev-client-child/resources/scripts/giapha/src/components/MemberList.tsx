'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  ArrowRight,
  ClipboardList,
  SlidersHorizontal,
  UserPlus,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'

import MemberListToolbar from '@/components/MemberListToolbar'
import MemberTableView from '@/components/MemberTableView'
import DrumMotif from '@/components/motifs/DrumMotif'
import PersonSelector from '@/components/PersonSelector'
import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { Person, Relationship } from '@/types'
import {
  MEMBER_BATCH_SIZE,
  nextVisibleCount,
  takeBatch
} from '@/utils/batchedList'
import { computeCompleteness } from '@/utils/completeness'
import { filterMembersDeep, type DeepMemberFilters } from '@/utils/deepSearch'
import { listGenerations, matchesPersonFilter } from '@/utils/memberFilters'
import { sortPersonsByGeneration, sortPersonsFlat } from '@/utils/memberSorting'

type LivingFilter = NonNullable<DeepMemberFilters['status']>
type GenderFilter = NonNullable<DeepMemberFilters['gender']>
type BloodFilter = NonNullable<DeepMemberFilters['inLaw']>

const EMPTY_RELATIONSHIPS: Relationship[] = []

function readInitialUrlFilters() {
  if (typeof window === 'undefined') {
    return {
      q: '',
      gens: [] as number[],
      branch: null as string | null,
      living: 'all' as LivingFilter,
      gender: 'all' as GenderFilter,
      blood: 'all' as BloodFilter,
      sort: 'generation_asc'
    }
  }
  const sp = new URLSearchParams(window.location.search)
  const gens = (sp.get('gens') || '')
    .split(',')
    .map((s) => parseInt(s, 10))
    .filter((n) => Number.isFinite(n) && n > 0)
  const living = sp.get('living')
  const gender = sp.get('gender')
  const blood = sp.get('blood')
  return {
    q: sp.get('q') || '',
    gens,
    branch: sp.get('branch') || null,
    living: (living === 'living' || living === 'deceased'
      ? living
      : living === 'alive'
      ? 'living'
      : 'all') as LivingFilter,
    gender: (gender === 'male' || gender === 'female'
      ? gender
      : 'all') as GenderFilter,
    blood: (blood === 'blood' || blood === 'in_law'
      ? blood
      : 'all') as BloodFilter,
    sort: sp.get('sort') || 'generation_asc'
  }
}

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
  const initialUrl = useMemo(() => readInitialUrlFilters(), [])

  const [searchTerm, setSearchTerm] = useState(initialUrl.q)
  const [sortOption, setSortOption] = useState(initialUrl.sort)
  const [filterOption, setFilterOption] = useState('all')
  const [selectedGens, setSelectedGens] = useState<number[]>(initialUrl.gens)
  const [branchRootId, setBranchRootId] = useState<string | null>(
    initialUrl.branch
  )
  const [livingFilter, setLivingFilter] = useState<LivingFilter>(
    initialUrl.living
  )
  const [genderFilter, setGenderFilter] = useState<GenderFilter>(
    initialUrl.gender
  )
  const [bloodFilter, setBloodFilter] = useState<BloodFilter>(initialUrl.blood)
  const [showDeepFilters, setShowDeepFilters] = useState(
    Boolean(
      initialUrl.gens.length ||
        initialUrl.branch ||
        initialUrl.living !== 'all' ||
        initialUrl.gender !== 'all' ||
        initialUrl.blood !== 'all'
    )
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const setOrDel = (key: string, val: string) => {
      if (val) url.searchParams.set(key, val)
      else url.searchParams.delete(key)
    }
    setOrDel('q', searchTerm.trim())
    setOrDel('gens', selectedGens.join(','))
    setOrDel('branch', branchRootId || '')
    setOrDel('living', livingFilter === 'all' ? '' : livingFilter)
    setOrDel('gender', genderFilter === 'all' ? '' : genderFilter)
    setOrDel('blood', bloodFilter === 'all' ? '' : bloodFilter)
    setOrDel('sort', sortOption === 'generation_asc' ? '' : sortOption)
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }, [
    searchTerm,
    selectedGens,
    branchRootId,
    livingFilter,
    genderFilter,
    bloodFilter,
    sortOption
  ])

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

  const filteredPersons = useMemo(() => {
    const deep = filterMembersDeep(initialPersons, relationships, {
      query: deferredSearchTerm,
      generations: selectedGens,
      branchRootId: branchRootId ?? undefined,
      status: livingFilter,
      gender: genderFilter,
      inLaw: bloodFilter
    })
    if (deferredFilterOption === 'all') return deep
    return deep.filter((person) =>
      matchesPersonFilter(person, deferredFilterOption)
    )
  }, [
    initialPersons,
    relationships,
    deferredSearchTerm,
    selectedGens,
    branchRootId,
    livingFilter,
    genderFilter,
    bloodFilter,
    deferredFilterOption
  ])

  const hasAnyFilter = Boolean(
    searchTerm.trim() ||
      filterOption !== 'all' ||
      selectedGens.length > 0 ||
      branchRootId ||
      livingFilter !== 'all' ||
      genderFilter !== 'all' ||
      bloodFilter !== 'all'
  )

  const clearAllFilters = () => {
    setSearchTerm('')
    setFilterOption('all')
    setSelectedGens([])
    setBranchRootId(null)
    setLivingFilter('all')
    setGenderFilter('all')
    setBloodFilter('all')
  }

  const toggleGen = (gen: number) => {
    setSelectedGens((prev) =>
      prev.includes(gen)
        ? prev.filter((g) => g !== gen)
        : [...prev, gen].sort((a, b) => a - b)
    )
  }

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
      spousesOf,
      relationships
    )
  }, [
    filteredPersons,
    deferredSortOption,
    personMap,
    parentsOf,
    spousesOf,
    relationships
  ])

  const batchKey = `${deferredSearchTerm}\u0000${deferredFilterOption}\u0000${deferredSortOption}\u0000${selectedGens.join(
    ','
  )}\u0000${
    branchRootId || ''
  }\u0000${livingFilter}\u0000${genderFilter}\u0000${bloodFilter}`
  const [batch, setBatch] = useState({
    key: batchKey,
    visible: MEMBER_BATCH_SIZE
  })
  const visibleCount =
    batch.key === batchKey ? batch.visible : MEMBER_BATCH_SIZE
  const { shown, remaining, nextCount } = takeBatch(sortedPersons, visibleCount)

  const maxGenerationCount = generations.length
  const { settings } = useUser()
  const { branches, personBranches } = useSnapshot()
  const completeness = useMemo(
    () =>
      computeCompleteness(initialPersons, relationships, {
        lifeStatusCheckFromGeneration:
          settings.life_status_check_from_generation ?? 13,
        branches,
        personBranches
      }),
    [
      initialPersons,
      relationships,
      settings.life_status_check_from_generation,
      branches,
      personBranches
    ]
  )

  return (
    <>
      <Link
        href='/dashboard/con-thieu'
        data-testid='member-list-completeness-card'
        className='vui-card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:border-line-strong'>
        <span className='flex items-center gap-2.5 text-sm font-semibold text-ink'>
          <ClipboardList
            className='size-4 shrink-0 text-primary'
            aria-hidden='true'
          />
          <span>
            {sprintf(
              /* translators: 1: percent, 2: missing item count */
              __('Gia phả hoàn thiện %1$d%% · %2$d mục cần bổ sung', 'laca'),
              completeness.percent,
              completeness.issues.length
            )}
          </span>
        </span>
        <span className='inline-flex items-center gap-1 text-sm font-semibold text-primary'>
          <span>{__('Xem', 'laca')}</span>
          <ArrowRight className='size-4' aria-hidden='true' />
        </span>
      </Link>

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

      <div className='-mt-5 mb-5 space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-2 px-1'>
          <span className='text-sm text-ink-muted' aria-live='polite'>
            {hasAnyFilter
              ? t('showingMembers', {
                  shown: filteredPersons.length,
                  total: initialPersons.length
                })
              : t('tableSummaryMembersGens', {
                  members: initialPersons.length,
                  generations: maxGenerationCount
                })}
          </span>
          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              onClick={() => setShowDeepFilters((v) => !v)}
              aria-expanded={showDeepFilters}
              className='vui-btn'
              data-variant={showDeepFilters ? 'primary' : 'secondary'}
              data-size='sm'>
              <SlidersHorizontal className='size-4' aria-hidden='true' />
              {__('Bộ lọc nâng cao', 'laca')}
            </button>
            {hasAnyFilter && (
              <button
                type='button'
                onClick={clearAllFilters}
                className='vui-btn'
                data-variant='quiet'
                data-size='sm'>
                <X className='size-4' aria-hidden='true' />
                {t('clearFilters')}
              </button>
            )}
          </div>
        </div>

        {showDeepFilters && (
          <div className='vui-card space-y-4 p-4 sm:p-5'>
            {generations.length > 0 && (
              <div>
                <p className='mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase'>
                  {__('Chọn nhiều đời', 'laca')}
                </p>
                <div className='flex flex-wrap gap-1.5'>
                  {generations.map((g) => {
                    const active = selectedGens.includes(g)
                    return (
                      <button
                        key={g}
                        type='button'
                        aria-pressed={active}
                        onClick={() => toggleGen(g)}
                        className='vui-btn'
                        data-variant={active ? 'primary' : 'secondary'}
                        data-size='sm'>
                        {sprintf(
                          /* translators: %d: số đời */
                          __('Đời %d', 'laca'),
                          g
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
              <div>
                <PersonSelector
                  persons={initialPersons}
                  selectedId={branchRootId}
                  onSelect={setBranchRootId}
                  showAllOption
                  label={__('Thuộc nhánh của', 'laca')}
                  allOptionLabel={__('Mọi nhánh', 'laca')}
                  className='w-full'
                />
              </div>

              <div className='vui-field'>
                <label htmlFor='gp-deep-living' className='vui-label'>
                  {__('Tình trạng', 'laca')}
                </label>
                <div className='vui-select-wrap'>
                  <select
                    id='gp-deep-living'
                    value={livingFilter}
                    onChange={(e) =>
                      setLivingFilter(e.target.value as LivingFilter)
                    }
                    className='vui-select w-full'>
                    <option value='all'>
                      {__('Còn sống & đã mất', 'laca')}
                    </option>
                    <option value='living'>{__('Còn sống', 'laca')}</option>
                    <option value='deceased'>{__('Đã mất', 'laca')}</option>
                  </select>
                </div>
              </div>

              <div className='vui-field'>
                <label htmlFor='gp-deep-gender' className='vui-label'>
                  {__('Giới tính', 'laca')}
                </label>
                <div className='vui-select-wrap'>
                  <select
                    id='gp-deep-gender'
                    value={genderFilter}
                    onChange={(e) =>
                      setGenderFilter(e.target.value as GenderFilter)
                    }
                    className='vui-select w-full'>
                    <option value='all'>{__('Tất cả', 'laca')}</option>
                    <option value='male'>{__('Nam', 'laca')}</option>
                    <option value='female'>{__('Nữ', 'laca')}</option>
                  </select>
                </div>
              </div>

              <div className='vui-field'>
                <label htmlFor='gp-deep-blood' className='vui-label'>
                  {__('Huyết thống', 'laca')}
                </label>
                <div className='vui-select-wrap'>
                  <select
                    id='gp-deep-blood'
                    value={bloodFilter}
                    onChange={(e) =>
                      setBloodFilter(e.target.value as BloodFilter)
                    }
                    className='vui-select w-full'>
                    <option value='all'>
                      {__('Con cháu & dâu rể', 'laca')}
                    </option>
                    <option value='blood'>{__('Huyết thống', 'laca')}</option>
                    <option value='in_law'>{__('Dâu / Rể', 'laca')}</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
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
            canEdit={canEdit}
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
            {hasAnyFilter && (
              <button
                type='button'
                onClick={clearAllFilters}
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
