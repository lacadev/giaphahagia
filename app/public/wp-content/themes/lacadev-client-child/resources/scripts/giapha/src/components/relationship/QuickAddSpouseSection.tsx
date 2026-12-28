'use client'

import { useState } from 'react'

import QuickAddSpouseForm from '@/components/relationship/QuickAddSpouseForm'
import RelationshipErrorBanner from '@/components/relationship/RelationshipErrorBanner'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { MarriageStatus, Person } from '@/types'
import { TextTooLongError } from '@/utils/limits'
import { createSpouseWithMarriage } from '@/utils/relationshipMutations'
import {
  relationshipErrorKey,
  RelationshipValidationError
} from '@/utils/relationshipValidation'
import { syncGenerations } from '@/utils/syncGenerations'
import { PersonNotCreatedError, PersonOrphanedError } from '@/utils/writeErrors'

interface QuickAddSpouseSectionProps {
  person: Person
  open: boolean
  onClose: () => void
  onSaved: () => void
}

export default function QuickAddSpouseSection({
  person,
  open,
  onClose,
  onSaved
}: QuickAddSpouseSectionProps) {
  const { t } = useI18n()
  const { persons, relationships } = useSnapshot()

  const [newSpouseName, setNewSpouseName] = useState('')
  const [newSpouseBirthYear, setNewSpouseBirthYear] = useState('')
  const [newSpouseNote, setNewSpouseNote] = useState('')
  const [marriageStatus, setMarriageStatus] = useState<MarriageStatus>('active')
  const [marriageEndedYear, setMarriageEndedYear] = useState('')
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orphanError, setOrphanError] = useState<string | null>(null)

  const showError = (message: string) => {
    setError(message)
    setTimeout(() => setError(null), 5000)
  }

  const resetForm = () => {
    setNewSpouseName('')
    setNewSpouseBirthYear('')
    setNewSpouseNote('')
    setMarriageStatus('active')
    setMarriageEndedYear('')
  }

  const handleSave = async () => {
    if (!newSpouseName.trim()) {
      showError(t('spouseNameRequired'))
      return
    }

    setProcessing(true)
    setError(null)
    setOrphanError(null)
    try {
      const parsedEndedYear =
        marriageStatus !== 'active' && marriageEndedYear.trim() !== ''
          ? Number(marriageEndedYear.trim())
          : null
      const created = await createSpouseWithMarriage({
        person,
        name: newSpouseName,
        birthYear: newSpouseBirthYear,
        note: newSpouseNote,
        status: marriageStatus,
        endedYear:
          parsedEndedYear && Number.isInteger(parsedEndedYear)
            ? parsedEndedYear
            : null
      })

      await syncGenerations(
        [...persons, created.person],
        created.relationship
          ? [...relationships, created.relationship]
          : relationships
      )

      onClose()
      onSaved()
    } catch (err: unknown) {
      if (err instanceof TextTooLongError) {
        showError(t('textTooLong', { field: t(err.label), max: err.max }))
      } else if (err instanceof RelationshipValidationError) {
        showError(t(relationshipErrorKey(err.code)))
      } else if (err instanceof PersonOrphanedError) {
        setOrphanError(
          t('spouseAddOrphaned', {
            name: newSpouseName.trim(),
            error: err.reason
          })
        )
        resetForm()
      } else if (err instanceof PersonNotCreatedError) {
        showError(t('personNotCreated'))
      } else {
        const e = err as Error
        showError(t('spouseAddError', { error: e.message }))
      }
    } finally {
      setProcessing(false)
    }
  }

  if (!open) return null

  return (
    <>
      {orphanError && (
        <RelationshipErrorBanner
          error={orphanError}
          onDismiss={() => setOrphanError(null)}
        />
      )}
      <QuickAddSpouseForm
        personGender={person.gender}
        newSpouseName={newSpouseName}
        onNameChange={setNewSpouseName}
        newSpouseBirthYear={newSpouseBirthYear}
        onBirthYearChange={setNewSpouseBirthYear}
        newSpouseNote={newSpouseNote}
        onNoteChange={setNewSpouseNote}
        marriageStatus={marriageStatus}
        onMarriageStatusChange={setMarriageStatus}
        marriageEndedYear={marriageEndedYear}
        onMarriageEndedYearChange={setMarriageEndedYear}
        processing={processing}
        error={error}
        onSave={handleSave}
        onCancel={() => {
          onClose()
          setOrphanError(null)
          resetForm()
        }}
      />
    </>
  )
}
