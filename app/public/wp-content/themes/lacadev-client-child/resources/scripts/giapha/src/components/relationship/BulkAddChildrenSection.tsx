'use client'

import { useState } from 'react'

import BulkAddChildrenForm from '@/components/relationship/BulkAddChildrenForm'
import {
  BulkChildRow,
  emptyBulkChildRow,
  EnrichedRelationship
} from '@/components/relationship/relationshipTypes'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person } from '@/types'
import { TextTooLongError } from '@/utils/limits'
import { bulkCreateChildren } from '@/utils/relationshipMutations'
import {
  relationshipErrorKey,
  RelationshipValidationError
} from '@/utils/relationshipValidation'
import { syncGenerations } from '@/utils/syncGenerations'

interface BulkAddChildrenSectionProps {
  person: Person
  spouseOptions: EnrichedRelationship[]
  open: boolean
  onClose: () => void
  onSaved: () => void
}

export default function BulkAddChildrenSection({
  person,
  spouseOptions,
  open,
  onClose,
  onSaved
}: BulkAddChildrenSectionProps) {
  const { t } = useI18n()
  const { persons, relationships } = useSnapshot()
  const personId = person.id

  const [selectedSpouseId, setSelectedSpouseId] = useState<string>('')
  const [bulkChildren, setBulkChildren] = useState<BulkChildRow[]>([
    emptyBulkChildRow()
  ])
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const showError = (message: string) => {
    setError(message)
    setTimeout(() => setError(null), 5000)
  }

  const handleSave = async () => {
    const validChildren = bulkChildren.filter((c) => c.name.trim() !== '')
    if (validChildren.length === 0) {
      showError(t('childNameRequired'))
      return
    }

    setProcessing(true)
    setError(null)

    try {
      const { created, failures, createdPersons, createdRelationships } =
        await bulkCreateChildren({
          children: validChildren,
          parentId: personId,
          otherParentId: selectedSpouseId,
          parentGeneration: person.generation,
          parents: [
            person,
            ...spouseOptions
              .filter((s) => s.targetPerson.id === selectedSpouseId)
              .map((s) => s.targetPerson)
          ]
        })

      if (createdPersons && createdPersons.length > 0) {
        await syncGenerations(
          [...persons, ...createdPersons],
          [...relationships, ...(createdRelationships ?? [])]
        )
      }

      if (failures.length === 0) {
        onClose()
        onSaved()
        return
      }

      const retryRows = failures.filter((f) => !f.orphaned).map((f) => f.child)
      setBulkChildren(retryRows.length > 0 ? retryRows : [emptyBulkChildRow()])
      setError(
        [
          t('bulkAddPartial', {
            success: created,
            total: validChildren.length
          }),
          ...failures.map(
            (f) =>
              `${f.child.name.trim()}: ${
                f.orphaned ? t('bulkAddChildOrphaned') : f.error
              }`
          ),
          ...(retryRows.length > 0 ? [t('bulkAddFailedRowsKept')] : [])
        ].join('\n')
      )
      if (created > 0 || failures.some((f) => f.orphaned)) onSaved()
    } catch (err: unknown) {
      if (err instanceof TextTooLongError) {
        showError(t('textTooLong', { field: t(err.label), max: err.max }))
        return
      }
      if (err instanceof RelationshipValidationError) {
        const message = t(relationshipErrorKey(err.code))
        showError(err.subject ? `${err.subject}: ${message}` : message)
        return
      }
      const e = err as Error
      showError(t('bulkAddError', { error: e.message }))
    } finally {
      setProcessing(false)
    }
  }

  if (!open) return null

  return (
    <>
      {error && (
        <div
          role='alert'
          className='vui-alert animate-in fade-in slide-in-from-top-1 mt-2'
          data-tone='danger'>
          <p className='vui-alert-text whitespace-pre-line'>{error}</p>
        </div>
      )}
      <BulkAddChildrenForm
        spouseOptions={spouseOptions}
        bulkChildren={bulkChildren}
        onBulkChildrenChange={setBulkChildren}
        selectedSpouseId={selectedSpouseId}
        onSpouseChange={setSelectedSpouseId}
        processing={processing}
        onSave={handleSave}
        onCancel={() => {
          onClose()
          setBulkChildren([emptyBulkChildRow()])
          setSelectedSpouseId('')
        }}
      />
    </>
  )
}
