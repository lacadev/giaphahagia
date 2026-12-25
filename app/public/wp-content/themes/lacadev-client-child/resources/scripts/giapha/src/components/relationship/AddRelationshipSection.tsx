'use client'

import { useMemo, useState } from 'react'

import AddRelationshipForm, {
  type PickerPerson
} from '@/components/relationship/AddRelationshipForm'
import RelationshipErrorBanner from '@/components/relationship/RelationshipErrorBanner'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person, RelationshipType } from '@/types'
import { addRelationshipWithTargetSync } from '@/utils/relationshipMutations'
import { syncGenerations } from '@/utils/syncGenerations'
import {
  RELATIONSHIP_WARNING_KEYS,
  relationshipErrorKey,
  RelationshipValidationError,
  RelationshipWarningError
} from '@/utils/relationshipValidation'
import { searchPersons } from '@/utils/search'
import { PersonNotUpdatedError } from '@/utils/writeErrors'

interface AddRelationshipSectionProps {
  person: Person
  open: boolean
  onClose: () => void
  onSaved: (warning?: string) => void
}

export default function AddRelationshipSection({
  person,
  open,
  onClose,
  onSaved
}: AddRelationshipSectionProps) {
  const { t } = useI18n()
  const { persons, relationships } = useSnapshot()
  const personId = person.id

  const [newRelType, setNewRelType] =
    useState<RelationshipType>('biological_child')
  const [newRelDirection, setNewRelDirection] = useState<
    'parent' | 'child' | 'spouse'
  >('parent')
  const [newRelNote, setNewRelNote] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingWarning, setPendingWarning] = useState<string | null>(null)

  const showError = (message: string) => {
    setError(message)
    setTimeout(() => setError(null), 5000)
  }

  const allPersons: PickerPerson[] = useMemo(
    () =>
      persons
        .filter((p) => p.id !== personId)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi')),
    [persons, personId]
  )

  const recentMembers: PickerPerson[] = useMemo(
    () =>
      [...persons]
        .filter((p) => p.id !== personId)
        .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
        .slice(0, 10),
    [persons, personId]
  )

  const searchResults = useMemo(
    () => (searchTerm.length < 2 ? [] : searchPersons(allPersons, searchTerm)),
    [allPersons, searchTerm]
  )

  const handleTargetSelect = (p: PickerPerson) => {
    setSelectedTargetId(p.id)
    setSearchTerm(p.full_name)
  }

  const handleSave = async (acceptWarnings = false) => {
    if (!selectedTargetId) return
    setProcessing(true)
    setError(null)
    setPendingWarning(null)

    try {
      const { createdRelationship, targetUpdateError } =
        await addRelationshipWithTargetSync(persons, relationships, {
          personId,
          selectedTargetId,
          direction: newRelDirection,
          relType: newRelType,
          note: newRelNote,
          person,
          acceptWarnings
        })

      const nextRels = createdRelationship
        ? [...relationships, createdRelationship]
        : relationships
      const syncRes = await syncGenerations(persons, nextRels)

      const warnings: string[] = []
      if (targetUpdateError) {
        warnings.push(
          t('relationshipSavedTargetNotUpdated', {
            error:
              targetUpdateError instanceof PersonNotUpdatedError
                ? t('personNotUpdatedShort')
                : targetUpdateError
          })
        )
      }
      if (!syncRes.ok) {
        warnings.push(
          t('memberFormGenerationSyncError', { error: syncRes.error })
        )
      }

      onClose()
      onSaved(warnings.length > 0 ? warnings.join(' ') : undefined)
    } catch (err: unknown) {
      if (err instanceof RelationshipWarningError) {
        setPendingWarning(t(RELATIONSHIP_WARNING_KEYS[err.issue]))
        return
      }
      if (err instanceof RelationshipValidationError) {
        showError(t(relationshipErrorKey(err.code)))
        return
      }
      const e = err as Error
      showError(t('relationshipAddError', { error: e.message }))
    } finally {
      setProcessing(false)
    }
  }

  if (!open) return null

  return (
    <>
      {error && (
        <RelationshipErrorBanner
          error={error}
          onDismiss={() => setError(null)}
        />
      )}
      {pendingWarning && (
        <div className='flex items-center justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <RelationshipErrorBanner
              tone='warning'
              error={pendingWarning}
              onDismiss={() => setPendingWarning(null)}
            />
          </div>
          <button
            type='button'
            onClick={() => handleSave(true)}
            disabled={processing}
            className='vui-btn mt-4 shrink-0'
            data-variant='secondary'>
            {t('continueAction')}
          </button>
        </div>
      )}
      <AddRelationshipForm
        newRelNote={newRelNote}
        onNoteChange={setNewRelNote}
        newRelDirection={newRelDirection}
        onDirectionChange={setNewRelDirection}
        newRelType={newRelType}
        onTypeChange={setNewRelType}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        searchResults={searchResults}
        recentMembers={recentMembers}
        selectedTargetId={selectedTargetId}
        onTargetSelect={handleTargetSelect}
        processing={processing}
        onSave={() => handleSave()}
        onCancel={() => {
          onClose()
          setSelectedTargetId(null)
          setSearchTerm('')
          setNewRelNote('')
        }}
      />
    </>
  )
}
