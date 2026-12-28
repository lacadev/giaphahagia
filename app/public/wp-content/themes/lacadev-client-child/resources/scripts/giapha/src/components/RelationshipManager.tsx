'use client'

import { useRouter } from 'next/navigation'
import { useContext, useEffect, useMemo, useState } from 'react'

import { FamilySkeleton } from '@/context/memberDetail/MemberDetailSkeleton'
import { MemberListContext } from '@/context/memberListViewContext'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person } from '@/types'
import { buildRelationshipData } from '@/utils/relationshipFetch'
import { deleteRelationship } from '@/utils/relationshipMutations'
import { syncGenerations } from '@/utils/syncGenerations'
import { RelationshipNotDeletedError } from '@/utils/writeErrors'

import AddRelationshipSection from './relationship/AddRelationshipSection'
import BulkAddChildrenSection from './relationship/BulkAddChildrenSection'
import QuickAddSpouseSection from './relationship/QuickAddSpouseSection'
import RelationshipAddButtons from './relationship/RelationshipAddButtons'
import RelationshipErrorBanner from './relationship/RelationshipErrorBanner'
import RelationshipList from './relationship/RelationshipList'
import type { RelationshipStats } from './relationship/relationshipTypes'

interface RelationshipManagerProps {
  person: Person
  isAdmin: boolean
  canEdit?: boolean
  onStatsLoaded?: (stats: RelationshipStats) => void
}

export default function RelationshipManager({
  person,
  isAdmin,
  canEdit = false,
  onStatsLoaded
}: RelationshipManagerProps) {
  const { t } = useI18n()
  const {
    persons,
    relationships: allRelationships,
    loaded,
    error: loadError,
    refresh
  } = useSnapshot()
  const memberListContext = useContext(MemberListContext)
  const { setMemberModalId } = useMemberListView()
  const router = useRouter()

  const personId = person.id

  const handlePersonClick = (id: string) => {
    if (memberListContext !== undefined) {
      setMemberModalId(id)
    } else {
      router.push(`/dashboard/members/${id}`)
    }
  }

  const [saveWarning, setSaveWarning] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isAddingBulk, setIsAddingBulk] = useState(false)
  const [isAddingSpouse, setIsAddingSpouse] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const { relationships, stats } = useMemo(
    () => buildRelationshipData(persons, allRelationships, personId, t),
    [persons, allRelationships, personId, t]
  )

  useEffect(() => {
    if (loaded) {
      onStatsLoaded?.(stats)
    }
  }, [loaded, stats, onStatsLoaded])

  const handleSaved = (warning?: string) => {
    setSaveWarning(warning ?? null)
    router.refresh()
  }

  const handleDelete = async (relId: string) => {
    if (!window.confirm(t('confirmDeleteRelationship'))) return
    try {
      await deleteRelationship(relId)
      const nextRels = allRelationships.filter((r) => r.id !== relId)
      const syncRes = await syncGenerations(persons, nextRels)
      if (!syncRes.ok) {
        setSaveWarning(
          t('memberFormGenerationSyncError', { error: syncRes.error })
        )
      }
      router.refresh()
    } catch (err: unknown) {
      const e = err as Error
      setDeleteError(
        err instanceof RelationshipNotDeletedError
          ? t('relationshipNotDeleted')
          : t('deleteRelationshipError', { error: e.message })
      )
      setTimeout(() => setDeleteError(null), 5000)
    }
  }

  if (!loaded && !loadError)
    return (
      <div role='status'>
        <span className='sr-only'>{t('loadingFamilyInfo')}</span>
        <FamilySkeleton />
      </div>
    )

  if (loadError)
    return (
      <div role='alert' className='vui-alert' data-tone='danger'>
        <p className='vui-alert-text'>
          {t('relationshipsLoadError', { error: loadError })}
        </p>
        <div className='vui-alert-actions'>
          <button
            type='button'
            onClick={() => void refresh()}
            className='vui-btn'
            data-variant='secondary'
            data-size='sm'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )

  return (
    <div className='space-y-6'>
      <RelationshipList
        personId={person.id}
        relationships={relationships}
        isAdmin={isAdmin}
        canEdit={canEdit}
        onPersonClick={handlePersonClick}
        onDelete={handleDelete}
        onAddParent={() => setIsAdding(true)}
      />

      {canEdit && !isAdding && !isAddingBulk && !isAddingSpouse && (
        <RelationshipAddButtons
          onAddRelation={() => setIsAdding(true)}
          onAddBulk={() => setIsAddingBulk(true)}
          onAddSpouse={() => setIsAddingSpouse(true)}
        />
      )}

      {canEdit &&
        saveWarning &&
        !isAdding &&
        !isAddingBulk &&
        !isAddingSpouse && (
          <RelationshipErrorBanner
            tone='warning'
            error={saveWarning}
            onDismiss={() => setSaveWarning(null)}
          />
        )}

      {canEdit &&
        deleteError &&
        !isAdding &&
        !isAddingBulk &&
        !isAddingSpouse && (
          <RelationshipErrorBanner
            error={deleteError}
            onDismiss={() => setDeleteError(null)}
          />
        )}

      {canEdit && (
        <AddRelationshipSection
          person={person}
          open={isAdding}
          onClose={() => setIsAdding(false)}
          onSaved={handleSaved}
        />
      )}

      {canEdit && (
        <BulkAddChildrenSection
          person={person}
          spouseOptions={relationships.filter((r) => r.direction === 'spouse')}
          open={isAddingBulk}
          onClose={() => setIsAddingBulk(false)}
          onSaved={handleSaved}
        />
      )}

      {canEdit && (
        <QuickAddSpouseSection
          person={person}
          open={isAddingSpouse}
          onClose={() => setIsAddingSpouse(false)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}
