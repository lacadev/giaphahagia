'use client'

import { __ } from '@wordpress/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'

import BulkAddChildrenForm from '@/components/relationship/BulkAddChildrenForm'
import {
  BulkChildRow,
  emptyBulkChildRow,
  EnrichedRelationship
} from '@/components/relationship/relationshipTypes'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { ChildKind, Person } from '@/types'
import { TextTooLongError } from '@/utils/limits'
import { bulkCreateChildren } from '@/utils/relationshipMutations'
import {
  buildChildRelationPayload,
  buildCoParentSpouseInputs,
  resolveCoParentRule
} from '@/utils/relationships/coParent'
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
  onSaved: (warning?: string) => void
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

  const [childKind, setChildKind] = useState<ChildKind>('ruot')
  const [selectedSpouseId, setSelectedSpouseId] = useState<string>('')
  const [showCoParentError, setShowCoParentError] = useState(false)
  const [bulkChildren, setBulkChildren] = useState<BulkChildRow[]>([
    emptyBulkChildRow()
  ])
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const coParentSelectRef = useRef<HTMLSelectElement | null>(null)

  const personsMap = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )
  const anchorSpouses = useMemo(
    () => buildCoParentSpouseInputs(personId, relationships, personsMap),
    [personId, relationships, personsMap]
  )
  const coParentRule = useMemo(
    () =>
      resolveCoParentRule({
        anchor: person,
        spouses: anchorSpouses,
        childKind,
        selectedValue: selectedSpouseId,
        allPersons: persons
      }),
    [person, anchorSpouses, childKind, selectedSpouseId, persons]
  )

  useEffect(() => {
    if (!open) return
    const initRule = resolveCoParentRule({
      anchor: person,
      spouses: anchorSpouses,
      childKind: 'ruot',
      selectedValue: '',
      allPersons: persons
    })
    setChildKind('ruot')
    setSelectedSpouseId(initRule.defaultValue)
    setShowCoParentError(false)
  }, [open, person, anchorSpouses, persons])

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

    if (coParentRule.mode === 'required' && coParentRule.error) {
      setShowCoParentError(true)
      coParentSelectRef.current?.focus()
      return
    }

    setProcessing(true)
    setError(null)

    try {
      const childPayload = buildChildRelationPayload(
        childKind,
        coParentRule,
        selectedSpouseId
      )
      const resolvedOtherId = childPayload.other_parent_id ?? ''
      const otherParentObj = resolvedOtherId
        ? personsMap.get(resolvedOtherId)
        : undefined
      const {
        created,
        failures,
        createdPersons,
        createdRelationships,
        coParentSkipped
      } = await bulkCreateChildren({
        children: validChildren,
        parentId: personId,
        otherParentId: resolvedOtherId,
        otherParentUnknown: childPayload.other_parent_unknown,
        childKind: childPayload.child_kind,
        parentGeneration: person.generation,
        parents: otherParentObj ? [person, otherParentObj] : [person]
      })

      if (createdPersons && createdPersons.length > 0) {
        await syncGenerations(
          [...persons, ...createdPersons],
          [...relationships, ...(createdRelationships ?? [])]
        )
      }

      if (failures.length === 0) {
        onClose()
        onSaved(
          coParentSkipped
            ? __('Chưa nối mẹ vì ngoài chi bạn quản lý.', 'laca')
            : undefined
        )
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
        anchorPerson={person}
        anchorSpouses={anchorSpouses}
        allPersons={persons}
        spouseOptions={spouseOptions}
        childKind={childKind}
        onChildKindChange={(nextKind, nextDefault) => {
          setChildKind(nextKind)
          setSelectedSpouseId(nextDefault)
          setShowCoParentError(false)
        }}
        bulkChildren={bulkChildren}
        onBulkChildrenChange={setBulkChildren}
        selectedSpouseId={selectedSpouseId}
        onSpouseChange={(val) => {
          setSelectedSpouseId(val)
          setShowCoParentError(false)
        }}
        showCoParentError={showCoParentError}
        coParentSelectRef={coParentSelectRef}
        processing={processing}
        onSave={handleSave}
        onCancel={() => {
          onClose()
          setBulkChildren([emptyBulkChildRow()])
          setChildKind('ruot')
          setSelectedSpouseId('')
          setShowCoParentError(false)
        }}
      />
    </>
  )
}
