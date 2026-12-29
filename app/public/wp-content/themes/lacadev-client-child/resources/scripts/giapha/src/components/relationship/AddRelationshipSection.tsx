'use client'

import { __ } from '@wordpress/i18n'
import { useMemo, useRef, useState } from 'react'

import AddRelationshipForm, {
  type PickerPerson
} from '@/components/relationship/AddRelationshipForm'
import RelationshipErrorBanner from '@/components/relationship/RelationshipErrorBanner'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type {
  ChildKind,
  MarriageStatus,
  Person,
  RelationshipType
} from '@/types'
import { addRelationshipWithTargetSync } from '@/utils/relationshipMutations'
import {
  buildChildRelationPayload,
  buildCoParentSpouseInputs,
  resolveCoParentRule
} from '@/utils/relationships/coParent'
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
  const [childKind, setChildKind] = useState<ChildKind>('ruot')
  const [otherParentId, setOtherParentId] = useState('')
  const [showCoParentError, setShowCoParentError] = useState(false)
  const [marriageStatus, setMarriageStatus] = useState<MarriageStatus>('active')
  const [marriageEndedYear, setMarriageEndedYear] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingWarning, setPendingWarning] = useState<string | null>(null)
  const coParentSelectRef = useRef<HTMLSelectElement | null>(null)

  const personsMap = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )
  const selfHasAnyParent = useMemo(
    () =>
      relationships.some(
        (r) =>
          (r.type === 'biological_child' || r.type === 'adopted_child') &&
          r.person_b === personId
      ),
    [relationships, personId]
  )
  const anchorSpouses = useMemo(
    () => buildCoParentSpouseInputs(personId, relationships, personsMap),
    [personId, relationships, personsMap]
  )
  const selectedParentPerson = useMemo(
    () =>
      newRelDirection === 'parent' && selectedTargetId
        ? personsMap.get(selectedTargetId) ?? null
        : null,
    [newRelDirection, selectedTargetId, personsMap]
  )
  const selectedParentSpouses = useMemo(
    () =>
      selectedParentPerson
        ? buildCoParentSpouseInputs(
            selectedParentPerson.id,
            relationships,
            personsMap
          )
        : [],
    [selectedParentPerson, relationships, personsMap]
  )
  const coParentRule = useMemo(
    () =>
      resolveCoParentRule({
        anchor: person,
        spouses: anchorSpouses,
        childKind,
        selectedValue: otherParentId,
        allPersons: persons
      }),
    [person, anchorSpouses, childKind, otherParentId, persons]
  )
  const parentDirectionRule = useMemo(() => {
    if (
      newRelDirection !== 'parent' ||
      selfHasAnyParent ||
      !selectedParentPerson
    ) {
      return null
    }
    return resolveCoParentRule({
      anchor: selectedParentPerson,
      spouses: selectedParentSpouses,
      childKind,
      selectedValue: otherParentId,
      allPersons: persons
    })
  }, [
    newRelDirection,
    selfHasAnyParent,
    selectedParentPerson,
    selectedParentSpouses,
    childKind,
    otherParentId,
    persons
  ])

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
    setShowCoParentError(false)
    if (newRelDirection === 'parent' && !selfHasAnyParent) {
      const fullTarget = personsMap.get(p.id)
      if (fullTarget) {
        const targetSpouses = buildCoParentSpouseInputs(
          fullTarget.id,
          relationships,
          personsMap
        )
        const rule = resolveCoParentRule({
          anchor: fullTarget,
          spouses: targetSpouses,
          childKind: 'ruot',
          selectedValue: '',
          allPersons: persons
        })
        setChildKind('ruot')
        setOtherParentId(rule.defaultValue)
      }
    }
  }

  const handleDirectionChange = (next: 'parent' | 'child' | 'spouse') => {
    setNewRelDirection(next)
    setShowCoParentError(false)
    if (next === 'child') {
      const rule = resolveCoParentRule({
        anchor: person,
        spouses: anchorSpouses,
        childKind: 'ruot',
        selectedValue: '',
        allPersons: persons
      })
      setChildKind('ruot')
      setOtherParentId(rule.defaultValue)
    } else if (next === 'parent' && !selfHasAnyParent && selectedTargetId) {
      const fullTarget = personsMap.get(selectedTargetId)
      if (fullTarget) {
        const targetSpouses = buildCoParentSpouseInputs(
          fullTarget.id,
          relationships,
          personsMap
        )
        const rule = resolveCoParentRule({
          anchor: fullTarget,
          spouses: targetSpouses,
          childKind: 'ruot',
          selectedValue: '',
          allPersons: persons
        })
        setChildKind('ruot')
        setOtherParentId(rule.defaultValue)
      }
    }
  }

  const handleSave = async (acceptWarnings = false) => {
    if (!selectedTargetId) return

    if (newRelDirection === 'child') {
      // Nếu người con đã có cha/mẹ khác rồi thì không chặn; nếu chưa có cha/mẹ thì bắt theo H1
      const targetHasOtherParent = relationships.some(
        (r) =>
          (r.type === 'biological_child' || r.type === 'adopted_child') &&
          r.person_b === selectedTargetId &&
          r.person_a !== personId
      )
      if (
        !targetHasOtherParent &&
        coParentRule.mode === 'required' &&
        coParentRule.error
      ) {
        setShowCoParentError(true)
        coParentSelectRef.current?.focus()
        return
      }
    } else if (
      newRelDirection === 'parent' &&
      !selfHasAnyParent &&
      parentDirectionRule
    ) {
      if (
        parentDirectionRule.mode === 'required' &&
        parentDirectionRule.error
      ) {
        setShowCoParentError(true)
        coParentSelectRef.current?.focus()
        return
      }
    }

    setProcessing(true)
    setError(null)
    setPendingWarning(null)

    try {
      const activeRule =
        newRelDirection === 'child'
          ? coParentRule
          : newRelDirection === 'parent' && !selfHasAnyParent
          ? parentDirectionRule
          : null
      const childPayload = activeRule
        ? buildChildRelationPayload(childKind, activeRule, otherParentId)
        : null
      const parsedEndedYear =
        newRelDirection === 'spouse' &&
        marriageStatus !== 'active' &&
        marriageEndedYear.trim() !== ''
          ? Number(marriageEndedYear.trim())
          : null

      const {
        createdRelationship,
        createdRelationships,
        coParentSkipped,
        targetUpdateError
      } = await addRelationshipWithTargetSync(persons, relationships, {
        personId,
        selectedTargetId,
        direction: newRelDirection,
        relType: childPayload ? childPayload.type : newRelType,
        note: childPayload?.note ?? newRelNote,
        status: newRelDirection === 'spouse' ? marriageStatus : undefined,
        endedYear:
          parsedEndedYear && Number.isInteger(parsedEndedYear)
            ? parsedEndedYear
            : null,
        childKind: childPayload?.child_kind,
        otherParentId: childPayload?.other_parent_id ?? null,
        otherParentUnknown: childPayload?.other_parent_unknown ?? false,
        person,
        acceptWarnings
      })

      const addedRels =
        createdRelationships && createdRelationships.length > 0
          ? createdRelationships
          : createdRelationship
          ? [createdRelationship]
          : []
      const nextRels =
        addedRels.length > 0 ? [...relationships, ...addedRels] : relationships
      const syncRes = await syncGenerations(persons, nextRels)

      const warnings: string[] = []
      if (coParentSkipped) {
        warnings.push(__('Chưa nối mẹ vì ngoài chi bạn quản lý.', 'laca'))
      }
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
        anchorPerson={person}
        anchorSpouses={anchorSpouses}
        selfHasAnyParent={selfHasAnyParent}
        selectedParentPerson={selectedParentPerson}
        selectedParentSpouses={selectedParentSpouses}
        allPersons={allPersons}
        newRelNote={newRelNote}
        onNoteChange={setNewRelNote}
        newRelDirection={newRelDirection}
        onDirectionChange={handleDirectionChange}
        newRelType={newRelType}
        onTypeChange={setNewRelType}
        childKind={childKind}
        onChildKindChange={(nextKind, nextDefault) => {
          setChildKind(nextKind)
          setOtherParentId(nextDefault)
          setShowCoParentError(false)
        }}
        otherParentId={otherParentId}
        onOtherParentChange={(val) => {
          setOtherParentId(val)
          setShowCoParentError(false)
        }}
        showCoParentError={showCoParentError}
        coParentSelectRef={coParentSelectRef}
        marriageStatus={marriageStatus}
        onMarriageStatusChange={setMarriageStatus}
        marriageEndedYear={marriageEndedYear}
        onMarriageEndedYearChange={setMarriageEndedYear}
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
          setChildKind('ruot')
          setOtherParentId('')
          setShowCoParentError(false)
          setMarriageStatus('active')
          setMarriageEndedYear('')
        }}
      />
    </>
  )
}
