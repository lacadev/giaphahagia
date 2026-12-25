'use client'

import { ExternalLink, GitMerge, Sparkles, X } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useSyncExternalStore } from 'react'

import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Person, Relationship } from '@/types'
import { EXPORT_IGNORE_PROPS } from '@/utils/exportFilter'
import { withCustomTerms } from '@/utils/kinshipCustomTerms'
import { computeKinship } from '@/utils/kinshipHelpers'
import { shortDisplayName } from '@/utils/kinshipModeStore'
import { describeKinship } from '@/utils/kinshipText'

interface TreeKinshipBarProps {
  persons: Person[]
  personsMap: Map<string, Person>
  relationships: Relationship[]
}

export default function TreeKinshipBar({
  persons,
  personsMap,
  relationships
}: TreeKinshipBarProps) {
  const { kinshipStore, stopKinship } = useMemberListView()
  const { settings } = useUser()
  const { t } = useI18n()

  const customTerms = useMemo(
    () => settings?.kinship_terms ?? {},
    [settings?.kinship_terms]
  )

  // Gắn resolver đồng bộ vào kinshipStore (có cache 1 cặp) để chip trên thẻ B tính đúng 1 lần
  // bằng cùng thuật toán computeKinship + withCustomTerms như trang /dashboard/kinship.
  useMemo(() => {
    let cachedKey = ''
    let cachedChip: string | null = null
    kinshipStore.setResolver({
      getAnchorName: (anchorId) => personsMap.get(anchorId)?.full_name ?? '',
      getTargetChip: (anchorId, targetId) => {
        const key = `${anchorId}:${targetId}`
        if (key === cachedKey) return cachedChip
        const pA = personsMap.get(anchorId)
        const pB = personsMap.get(targetId)
        if (!pA || !pB) {
          cachedKey = key
          cachedChip = null
          return null
        }
        const computed = computeKinship(pA, pB, persons, relationships)
        const resolved = computed && withCustomTerms(computed, customTerms)
        const shortA = shortDisplayName(pA.full_name)
        const term =
          !resolved || resolved.description.kind === 'none'
            ? t('kinshipUnknownTerm')
            : resolved.aCallsB || t('kinshipNoTerm')
        cachedKey = key
        cachedChip = t('kinshipModeChipLabel', { shortName: shortA, term })
        return cachedChip
      }
    })
  }, [kinshipStore, personsMap, persons, relationships, customTerms, t])

  const state = useSyncExternalStore(
    kinshipStore.subscribe,
    kinshipStore.getState,
    kinshipStore.getState
  )

  const personA = state.anchorId ? personsMap.get(state.anchorId) ?? null : null
  const personB = state.targetId ? personsMap.get(state.targetId) ?? null : null

  const result = useMemo(() => {
    if (!personA || !personB) return null
    const computed = computeKinship(personA, personB, persons, relationships)
    return computed && withCustomTerms(computed, customTerms)
  }, [personA, personB, persons, relationships, customTerms])

  if (!personA) return null

  const unknown = !result || result.description.kind === 'none'

  return (
    <div
      role='status'
      aria-live='polite'
      {...EXPORT_IGNORE_PROPS}
      className='sticky top-16 z-25 mx-auto w-full max-w-7xl px-4 py-2 sm:px-6 lg:px-8'>
      <div className='vui-card border-primary/40 bg-raised px-4 py-3 shadow-sm'>
        {!personB ? (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex min-w-0 items-center gap-2 text-sm text-ink'>
              <GitMerge
                className='size-4 shrink-0 text-primary'
                aria-hidden='true'
              />
              <p className='min-w-0'>
                {t('kinshipModePrompt', { name: personA.full_name })}
              </p>
            </div>
            <button
              type='button'
              onClick={stopKinship}
              className='vui-btn shrink-0 text-xs'
              data-variant='secondary'>
              <X className='size-3.5' aria-hidden='true' />
              {t('kinshipModeStop')}
            </button>
          </div>
        ) : (
          <div className='flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between'>
            <div className='min-w-0 flex-1 space-y-1'>
              {unknown ? (
                <p className='text-sm text-ink-muted'>
                  {t('kinshipModeNoRelation')}
                </p>
              ) : (
                <>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='inline-flex items-center gap-1 rounded bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary'>
                      <Sparkles className='size-3' aria-hidden='true' />
                      {describeKinship(result.description, t)}
                    </span>
                  </div>
                  <div className='grid grid-cols-1 gap-1 pt-0.5 text-sm sm:grid-cols-2 sm:gap-3'>
                    <p className='font-medium text-ink'>
                      {t('kinshipModeCalls', {
                        name: personA.full_name,
                        other: personB.full_name,
                        term: result.aCallsB || t('kinshipNoTerm')
                      })}
                    </p>
                    <p className='font-medium text-ink'>
                      {t('kinshipModeCalls', {
                        name: personB.full_name,
                        other: personA.full_name,
                        term: result.bCallsA || t('kinshipNoTerm')
                      })}
                    </p>
                  </div>
                  {result.hasNeutralGender && (
                    <p className='text-xs text-ink-muted'>
                      {t('kinshipNeutralGenderHint')}
                    </p>
                  )}
                  {result.hasAmbiguousTerm && (
                    <p className='text-xs text-ink-muted italic'>
                      {t('kinshipDisclaimer')}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className='flex shrink-0 flex-wrap items-center gap-2'>
              <Link
                href={`/dashboard/kinship?p1=${personA.id}&p2=${personB.id}`}
                className='vui-btn text-xs'
                data-variant='secondary'>
                <ExternalLink className='size-3.5' aria-hidden='true' />
                {t('kinshipModeExplain')}
              </Link>
              <button
                type='button'
                onClick={stopKinship}
                className='vui-btn text-xs'
                data-variant='secondary'>
                <X className='size-3.5' aria-hidden='true' />
                {t('kinshipModeStop')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
