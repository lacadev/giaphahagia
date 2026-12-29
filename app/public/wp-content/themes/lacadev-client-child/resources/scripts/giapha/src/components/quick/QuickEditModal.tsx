'use client'

import { __, sprintf } from '@wordpress/i18n'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Users,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import PersonSelector from '@/components/PersonSelector'
import ChildCoParentFields from '@/components/relationship/ChildCoParentFields'
import MarriageStatusFields from '@/components/relationship/MarriageStatusFields'
import {
  MemberListContext,
  type QuickEditTab
} from '@/context/memberListViewContext'
import {
  createRelationship,
  deleteRelationship,
  reorderChildren,
  replaceRelationship,
  updatePerson,
  updateRelationship
} from '@/lib/api/endpoints'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type {
  ChildKind,
  Gender,
  MarriageStatus,
  Person,
  Relationship
} from '@/types'
import { compareBirth } from '@/utils/compareBirth'
import {
  formatBirthOrderHint,
  formatHouseholdRankLabel
} from '@/utils/kinship/householdRank'
import { solarToLunar } from '@/utils/lunarCalendar'
import { memberSearchCache } from '@/utils/memberSearchCache'
import {
  buildQuickInfoPatch,
  personToQuickInfoFormValues,
  suggestNextSpouseOrder,
  type QuickInfoFormValues,
  type QuickUndoDescriptor
} from '@/utils/quickEditHelpers'
import {
  buildChildRelationPayload,
  buildCoParentSpouseInputs,
  resolveCoParentRule
} from '@/utils/relationships/coParent'
import {
  isDivorcedOrFormer,
  SPOUSE_ORDER_PRESETS,
  spouseRoleLabel
} from '@/utils/spouseLabel'
import { compareSpouses } from '@/utils/treeHelpers'

interface QuickEditModalProps {
  /** Dùng khi mở trực tiếp từ trang chi tiết ngoài MemberListContext. */
  personOverride?: Person | null
  initialTabOverride?: QuickEditTab
  onCloseOverride?: () => void
  onUndoToastOverride?: (message: string, undo?: QuickUndoDescriptor) => void
  onHighlightOverride?: (personId: string) => void
  canGlobalEdit?: boolean
}

type AddExistingKind = 'child_of' | 'spouse_of' | 'parent_of'

const PRESET_SET = new Set<string>(SPOUSE_ORDER_PRESETS)

export default function QuickEditModal({
  personOverride,
  initialTabOverride = 'info',
  onCloseOverride,
  onUndoToastOverride,
  onHighlightOverride,
  canGlobalEdit = false
}: QuickEditModalProps) {
  const listCtx = useContext(MemberListContext)
  const { persons, relationships, refresh, canEditPerson, isBranchFounder } =
    useSnapshot()

  const isStandalone = personOverride !== undefined
  const activePersonId = isStandalone
    ? personOverride?.id ?? null
    : listCtx?.quickEditModal?.person.id ?? null
  const requestedTab: QuickEditTab = isStandalone
    ? initialTabOverride
    : listCtx?.quickEditModal?.tab ?? 'info'

  const close = () => {
    if (isStandalone) {
      onCloseOverride?.()
    } else {
      listCtx?.closeQuickEdit()
    }
  }

  const notifyUndo = (msg: string, undo?: QuickUndoDescriptor) => {
    if (onUndoToastOverride) {
      onUndoToastOverride(msg, undo)
    } else {
      listCtx?.showUndoToast(msg, undo)
    }
  }

  const notifyHighlight = (pid: string) => {
    if (onHighlightOverride) {
      onHighlightOverride(pid)
    } else {
      listCtx?.highlightPerson(pid)
    }
  }

  const personsById = useMemo(
    () => new Map(persons.map((p) => [p.id, p])),
    [persons]
  )

  const person = useMemo(() => {
    if (!activePersonId) return null
    return (
      personsById.get(activePersonId) ??
      (isStandalone
        ? personOverride ?? null
        : listCtx?.quickEditModal?.person ?? null)
    )
  }, [
    activePersonId,
    personsById,
    isStandalone,
    personOverride,
    listCtx?.quickEditModal
  ])

  const [tab, setTab] = useState<QuickEditTab>(requestedTab)
  const [form, setForm] = useState<QuickInfoFormValues>(() =>
    person
      ? personToQuickInfoFormValues(person)
      : {
          fullName: '',
          otherNames: '',
          gender: 'male',
          birthOrder: '',
          birthYear: '',
          birthMonth: '',
          birthDay: '',
          isDeceased: false,
          deathYear: '',
          deathMonth: '',
          deathDay: '',
          isInLaw: false,
          note: ''
        }
  )
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [relError, setRelError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Relation inline controls
  const [confirmUnlinkRelId, setConfirmUnlinkRelId] = useState<string | null>(
    null
  )
  const [replacingRelId, setReplacingRelId] = useState<string | null>(null)
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null)
  const [customNoteRelId, setCustomNoteRelId] = useState<string | null>(null)
  const [customNoteText, setCustomNoteText] = useState('')

  // Add existing relationship controls
  const [showAddExisting, setShowAddExisting] = useState(false)
  const [addKind, setAddKind] = useState<AddExistingKind>('spouse_of')
  const [addTargetId, setAddTargetId] = useState<string | null>(null)
  const [addSpouseNote, setAddSpouseNote] = useState('')
  const [addMarriageStatus, setAddMarriageStatus] =
    useState<MarriageStatus>('active')
  const [addMarriageEndedYear, setAddMarriageEndedYear] = useState('')
  const [addChildKind, setAddChildKind] = useState<ChildKind>('ruot')
  const [addOtherParentId, setAddOtherParentId] = useState('')
  const [showAddCoParentError, setShowAddCoParentError] = useState(false)
  const [endedYearDrafts, setEndedYearDrafts] = useState<
    Record<string, string>
  >({})

  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const addCoParentRef = useRef<HTMLSelectElement | null>(null)

  useEffect(() => {
    if (!person) return
    setTab(requestedTab)
    setForm(personToQuickInfoFormValues(person))
    setFieldErrors({})
    setFormError(null)
    setRelError(null)
    setConfirmUnlinkRelId(null)
    setReplacingRelId(null)
    setReplaceTargetId(null)
    setCustomNoteRelId(null)
    setCustomNoteText('')
    setShowAddExisting(false)
    setAddTargetId(null)
    setAddSpouseNote('')
    setAddMarriageStatus('active')
    setAddMarriageEndedYear('')
    setAddChildKind('ruot')
    setAddOtherParentId('')
    setShowAddCoParentError(false)
    setEndedYearDrafts({})
    if (requestedTab === 'info') {
      const tmr = window.setTimeout(() => nameInputRef.current?.focus(), 30)
      return () => window.clearTimeout(tmr)
    }
    // Reset only when modal opens or switches person/tab request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePersonId, requestedTab])

  // Keep form in sync when person is refreshed externally while on relations tab
  useEffect(() => {
    if (person && tab === 'relations') {
      setForm(personToQuickInfoFormValues(person))
    }
  }, [person, tab])

  useEffect(() => {
    if (!person) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person, busy])

  const { parentLinks, spouseLinks, childLinks } = useMemo(() => {
    if (!person) {
      return {
        parentLinks: [] as Array<{ rel: Relationship; other: Person }>,
        spouseLinks: [] as Array<{ rel: Relationship; other: Person }>,
        childLinks: [] as Array<{ rel: Relationship; other: Person }>
      }
    }
    const pLinks: Array<{ rel: Relationship; other: Person }> = []
    const sLinks: Array<{ rel: Relationship; other: Person }> = []
    const cLinks: Array<{ rel: Relationship; other: Person }> = []

    for (const r of relationships) {
      if (r.type === 'marriage') {
        if (r.person_a === person.id) {
          const o = personsById.get(r.person_b)
          if (o) sLinks.push({ rel: r, other: o })
        } else if (r.person_b === person.id) {
          const o = personsById.get(r.person_a)
          if (o) sLinks.push({ rel: r, other: o })
        }
      } else if (r.type === 'biological_child' || r.type === 'adopted_child') {
        if (r.person_b === person.id) {
          const o = personsById.get(r.person_a)
          if (o) pLinks.push({ rel: r, other: o })
        } else if (r.person_a === person.id) {
          const o = personsById.get(r.person_b)
          if (o) cLinks.push({ rel: r, other: o })
        }
      }
    }

    pLinks.sort((a, b) => {
      const ga =
        a.other.gender === 'male' ? 0 : a.other.gender === 'female' ? 1 : 2
      const gb =
        b.other.gender === 'male' ? 0 : b.other.gender === 'female' ? 1 : 2
      return ga - gb || compareBirth(a.other, b.other)
    })

    sLinks.sort((a, b) =>
      compareSpouses(
        {
          person: a.other,
          note: a.rel.note ?? null,
          status: a.rel.status ?? 'active',
          createdAt: a.rel.created_at ?? '',
          relId: a.rel.id
        },
        {
          person: b.other,
          note: b.rel.note ?? null,
          status: b.rel.status ?? 'active',
          createdAt: b.rel.created_at ?? '',
          relId: b.rel.id
        }
      )
    )

    cLinks.sort((a, b) => compareBirth(a.other, b.other))

    return { parentLinks: pLinks, spouseLinks: sLinks, childLinks: cLinks }
  }, [person, relationships, personsById])

  const selectableOtherPersons = useMemo(() => {
    if (!person) return persons
    return persons.filter((p) => p.id !== person.id)
  }, [persons, person])

  const anchorSpousesForAdd = useMemo(
    () =>
      person
        ? buildCoParentSpouseInputs(person.id, relationships, personsById)
        : [],
    [person, relationships, personsById]
  )
  const addTargetPerson = useMemo(
    () => (addTargetId ? personsById.get(addTargetId) ?? null : null),
    [addTargetId, personsById]
  )
  const targetSpousesForChildOf = useMemo(
    () =>
      addKind === 'child_of' && addTargetPerson
        ? buildCoParentSpouseInputs(
            addTargetPerson.id,
            relationships,
            personsById
          )
        : [],
    [addKind, addTargetPerson, relationships, personsById]
  )
  const addChildRule = useMemo(() => {
    if (!person) return null
    if (addKind === 'parent_of') {
      return resolveCoParentRule({
        anchor: person,
        spouses: anchorSpousesForAdd,
        childKind: addChildKind,
        selectedValue: addOtherParentId,
        allPersons: persons
      })
    }
    if (addKind === 'child_of' && parentLinks.length === 0 && addTargetPerson) {
      return resolveCoParentRule({
        anchor: addTargetPerson,
        spouses: targetSpousesForChildOf,
        childKind: addChildKind,
        selectedValue: addOtherParentId,
        allPersons: persons
      })
    }
    return null
  }, [
    person,
    addKind,
    anchorSpousesForAdd,
    parentLinks.length,
    addTargetPerson,
    targetSpousesForChildOf,
    addChildKind,
    addOtherParentId,
    persons
  ])

  if (typeof document === 'undefined' || !person) {
    return null
  }

  const canEditRel = (rel: Relationship) =>
    canGlobalEdit ||
    (canEditPerson(rel.person_a) && canEditPerson(rel.person_b))

  const canAddParentForSelf = canGlobalEdit || !isBranchFounder(person.id)

  const deathLunarPreview = (() => {
    if (!form.isDeceased) return null
    const dy = Number(form.deathYear)
    const dm = Number(form.deathMonth)
    const dd = Number(form.deathDay)
    if (
      Number.isInteger(dy) &&
      dy >= 1000 &&
      Number.isInteger(dm) &&
      dm >= 1 &&
      dm <= 12 &&
      Number.isInteger(dd) &&
      dd >= 1 &&
      dd <= 31
    ) {
      return solarToLunar(dy, dm, dd)
    }
    return null
  })()

  const orderHint = formatBirthOrderHint(
    form.birthOrder.trim() ? Number(form.birthOrder) : ''
  )

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setFormError(null)
    const { patch, previous, errors } = buildQuickInfoPatch(person, form)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    if (Object.keys(patch).length === 0) {
      close()
      return
    }

    setBusy(true)
    try {
      const updated = await updatePerson(person.id, patch)
      memberSearchCache.clear()
      await refresh()
      const nextName = updated.full_name || person.full_name
      notifyHighlight(person.id)
      close()
      notifyUndo(
        sprintf(
          /* translators: %s: họ tên thành viên vừa cập nhật */
          __('Đã cập nhật thông tin "%s".', 'laca'),
          nextName
        ),
        {
          type: 'restore_person_patch',
          personId: person.id,
          fullName: nextName,
          previous
        }
      )
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : __('Không thể lưu thay đổi. Vui lòng thử lại.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleUnlinkRelationship = async (rel: Relationship, other: Person) => {
    if (busy) return
    setBusy(true)
    setRelError(null)
    try {
      await deleteRelationship(rel.id)
      memberSearchCache.clear()
      await refresh()
      setConfirmUnlinkRelId(null)
      notifyHighlight(person.id)
      notifyUndo(
        sprintf(
          /* translators: 1: tên người 1, 2: tên người 2 */
          __('Đã gỡ quan hệ giữa %1$s và %2$s.', 'laca'),
          person.full_name,
          other.full_name
        ),
        {
          type: 'restore_deleted_relationship',
          relationship: {
            type: rel.type,
            person_a: rel.person_a,
            person_b: rel.person_b,
            note: rel.note ?? null
          }
        }
      )
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể gỡ mối quan hệ này.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleReplaceRelationship = async (
    rel: Relationship,
    role: 'parent' | 'spouse',
    newOtherId: string
  ) => {
    if (busy || !newOtherId) return
    const nextA = role === 'parent' ? newOtherId : person.id
    const nextB = role === 'parent' ? person.id : newOtherId
    setBusy(true)
    setRelError(null)
    try {
      const res = await replaceRelationship({
        old_id: rel.id,
        type: rel.type,
        person_a: nextA,
        person_b: nextB,
        note: rel.note ?? null
      })
      memberSearchCache.clear()
      await refresh()
      setReplacingRelId(null)
      setReplaceTargetId(null)
      notifyHighlight(person.id)
      notifyUndo(__('Đã đổi người liên kết trong quan hệ.', 'laca'), {
        type: 'restore_replaced_relationship',
        newId: res.relationship.id,
        oldRelationship: {
          type: rel.type,
          person_a: rel.person_a,
          person_b: rel.person_b,
          note: rel.note ?? null
        }
      })
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể đổi người trong quan hệ.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleUpdateSpouseNote = async (
    rel: Relationship,
    nextNote: string
  ) => {
    if (busy) return
    const cleaned = nextNote.trim() || null
    const prevNote = rel.note?.trim() || null
    if (cleaned === prevNote) {
      setCustomNoteRelId(null)
      return
    }
    setBusy(true)
    setRelError(null)
    try {
      await updateRelationship(rel.id, { note: cleaned })
      memberSearchCache.clear()
      await refresh()
      setCustomNoteRelId(null)
      notifyHighlight(person.id)
      notifyUndo(__('Đã cập nhật thứ bậc hôn nhân.', 'laca'), {
        type: 'restore_relationship_note',
        relId: rel.id,
        previousNote: prevNote
      })
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật thứ bậc.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleUpdateMarriageStatus = async (
    rel: Relationship,
    nextStatus: MarriageStatus,
    rawYear?: string
  ) => {
    if (busy) return
    const parsedYear =
      nextStatus !== 'active' && rawYear && rawYear.trim() !== ''
        ? Number(rawYear.trim())
        : null
    if (
      rawYear &&
      rawYear.trim() !== '' &&
      nextStatus !== 'active' &&
      (!Number.isInteger(parsedYear) ||
        (parsedYear ?? 0) < 1000 ||
        (parsedYear ?? 0) > new Date().getFullYear())
    ) {
      setRelError(__('Năm kết thúc hôn nhân không hợp lệ.', 'laca'))
      return
    }
    setBusy(true)
    setRelError(null)
    try {
      await updateRelationship(rel.id, {
        status: nextStatus,
        ended_year: nextStatus === 'active' ? null : parsedYear
      })
      memberSearchCache.clear()
      await refresh()
      notifyHighlight(person.id)
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể cập nhật tình trạng hôn nhân.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleMoveChild = async (index: number, delta: -1 | 1) => {
    if (busy) return
    const targetIdx = index + delta
    if (targetIdx < 0 || targetIdx >= childLinks.length) return
    const ids = childLinks.map((c) => c.other.id)
    const swapped = [...ids]
    const tmp = swapped[index]
    swapped[index] = swapped[targetIdx]
    swapped[targetIdx] = tmp

    setBusy(true)
    setRelError(null)
    try {
      const res = await reorderChildren({ ordered_ids: swapped })
      memberSearchCache.clear()
      await refresh()
      notifyHighlight(person.id)
      notifyUndo(__('Đã đổi thứ tự các con.', 'laca'), {
        type: 'restore_children_order',
        previous: res.previous
      })
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể đổi thứ tự con.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const findChildOtherParentRel = (childId: string): Relationship | null => {
    const spouseIdSet = new Set(spouseLinks.map((s) => s.other.id))
    return (
      relationships.find(
        (r) =>
          (r.type === 'biological_child' || r.type === 'adopted_child') &&
          r.person_b === childId &&
          r.person_a !== person.id &&
          spouseIdSet.has(r.person_a)
      ) ?? null
    )
  }

  const handleChangeChildOtherParent = async (
    child: Person,
    nextSpouseId: string
  ) => {
    if (busy) return
    const currentOtherRel = findChildOtherParentRel(child.id)
    const currentSpouseId = currentOtherRel?.person_a ?? ''
    if (nextSpouseId === currentSpouseId) return

    setBusy(true)
    setRelError(null)
    try {
      if (currentOtherRel && nextSpouseId) {
        const res = await replaceRelationship({
          old_id: currentOtherRel.id,
          type: currentOtherRel.type,
          person_a: nextSpouseId,
          person_b: child.id,
          note: currentOtherRel.note ?? null
        })
        memberSearchCache.clear()
        await refresh()
        notifyHighlight(child.id)
        notifyUndo(
          sprintf(
            /* translators: %s: tên người con */
            __('Đã đổi cha/mẹ còn lại cho "%s".', 'laca'),
            child.full_name
          ),
          {
            type: 'restore_replaced_relationship',
            newId: res.relationship.id,
            oldRelationship: {
              type: currentOtherRel.type,
              person_a: currentOtherRel.person_a,
              person_b: currentOtherRel.person_b,
              note: currentOtherRel.note ?? null
            }
          }
        )
      } else if (currentOtherRel && !nextSpouseId) {
        await deleteRelationship(currentOtherRel.id)
        memberSearchCache.clear()
        await refresh()
        notifyHighlight(child.id)
        notifyUndo(
          sprintf(
            /* translators: %s: tên người con */
            __('Đã gỡ cha/mẹ còn lại của "%s".', 'laca'),
            child.full_name
          ),
          {
            type: 'restore_deleted_relationship',
            relationship: {
              type: currentOtherRel.type,
              person_a: currentOtherRel.person_a,
              person_b: currentOtherRel.person_b,
              note: currentOtherRel.note ?? null
            }
          }
        )
      } else if (!currentOtherRel && nextSpouseId) {
        const created = await createRelationship({
          type: 'biological_child',
          person_a: nextSpouseId,
          person_b: child.id
        })
        memberSearchCache.clear()
        await refresh()
        notifyHighlight(child.id)
        notifyUndo(
          sprintf(
            /* translators: %s: tên người con */
            __('Đã gắn cha/mẹ còn lại cho "%s".', 'laca'),
            child.full_name
          ),
          {
            type: 'delete_created_relationship',
            relId: created.id
          }
        )
      }
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể đổi cha/mẹ cho người con này.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleAddExistingRelationship = async () => {
    if (busy || !addTargetId) return

    if (addKind === 'parent_of' && addChildRule) {
      const targetHasOtherParent = relationships.some(
        (r) =>
          (r.type === 'biological_child' || r.type === 'adopted_child') &&
          r.person_b === addTargetId &&
          r.person_a !== person.id
      )
      if (
        !targetHasOtherParent &&
        addChildRule.mode === 'required' &&
        addChildRule.error
      ) {
        setShowAddCoParentError(true)
        addCoParentRef.current?.focus()
        return
      }
    } else if (
      addKind === 'child_of' &&
      parentLinks.length === 0 &&
      addChildRule
    ) {
      if (addChildRule.mode === 'required' && addChildRule.error) {
        setShowAddCoParentError(true)
        addCoParentRef.current?.focus()
        return
      }
    }

    setBusy(true)
    setRelError(null)
    try {
      let payload: Record<string, unknown>
      if (addKind === 'spouse_of') {
        const parsedEnded =
          addMarriageStatus !== 'active' && addMarriageEndedYear.trim() !== ''
            ? Number(addMarriageEndedYear.trim())
            : null
        payload = {
          type: 'marriage',
          person_a: person.id,
          person_b: addTargetId,
          note: addSpouseNote.trim() || null,
          status: addMarriageStatus,
          ended_year:
            parsedEnded && Number.isInteger(parsedEnded) ? parsedEnded : null
        }
      } else if (addKind === 'child_of') {
        const childPayload =
          parentLinks.length === 0 && addChildRule
            ? buildChildRelationPayload(
                addChildKind,
                addChildRule,
                addOtherParentId
              )
            : null
        payload = {
          type: childPayload?.type ?? 'biological_child',
          person_a: addTargetId,
          person_b: person.id,
          ...(childPayload
            ? {
                note: childPayload.note ?? null,
                child_kind: childPayload.child_kind,
                ...(childPayload.other_parent_id
                  ? { other_parent_id: childPayload.other_parent_id }
                  : {}),
                ...(childPayload.other_parent_unknown
                  ? { other_parent_unknown: true }
                  : {})
              }
            : {})
        }
      } else {
        const childPayload = addChildRule
          ? buildChildRelationPayload(
              addChildKind,
              addChildRule,
              addOtherParentId
            )
          : null
        payload = {
          type: childPayload?.type ?? 'biological_child',
          person_a: person.id,
          person_b: addTargetId,
          note: childPayload?.note ?? null,
          child_kind: childPayload?.child_kind ?? 'ruot',
          ...(childPayload?.other_parent_id
            ? { other_parent_id: childPayload.other_parent_id }
            : {}),
          ...(childPayload?.other_parent_unknown
            ? { other_parent_unknown: true }
            : {})
        }
      }

      const created = await createRelationship(payload)
      const extraRelIds = Array.isArray(created.created_relationships)
        ? created.created_relationships
            .map((r) => r.id)
            .filter((id) => id !== created.id)
        : []
      memberSearchCache.clear()
      await refresh()
      setShowAddExisting(false)
      setAddTargetId(null)
      setAddSpouseNote('')
      setAddMarriageStatus('active')
      setAddMarriageEndedYear('')
      setAddChildKind('ruot')
      setAddOtherParentId('')
      setShowAddCoParentError(false)
      notifyHighlight(person.id)
      notifyUndo(
        created.co_parent_skipped
          ? `${__('Đã nối quan hệ mới.', 'laca')} ${__(
              'Chưa nối mẹ vì ngoài chi bạn quản lý.',
              'laca'
            )}`
          : __('Đã nối quan hệ mới.', 'laca'),
        {
          type: 'delete_created_relationship',
          relId: created.id,
          ...(extraRelIds.length > 0 ? { extraRelIds } : {})
        }
      )
    } catch (err) {
      setRelError(
        err instanceof Error
          ? err.message
          : __('Không thể tạo mối quan hệ này.', 'laca')
      )
    } finally {
      setBusy(false)
    }
  }

  const allChildrenEditable =
    childLinks.length > 1 &&
    childLinks.every((c) => canGlobalEdit || canEditPerson(c.other.id))

  return createPortal(
    <div className='fixed inset-0 z-60 flex items-end justify-center p-0 sm:items-center sm:p-4'>
      <button
        type='button'
        tabIndex={-1}
        aria-label={__('Đóng hộp sửa nhanh', 'laca')}
        disabled={busy}
        onClick={close}
        className='fixed inset-0 cursor-default border-0 bg-black/50'
      />
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='quick-edit-modal-title'
        data-testid='quick-edit-modal'
        className='vui-card relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-raised shadow-2xl sm:rounded-xl'>
        {/* Header + Tabs */}
        <div className='shrink-0 border-b border-line px-5 pt-4 pb-3'>
          <div className='flex items-start justify-between gap-3'>
            <div className='min-w-0'>
              <h2
                id='quick-edit-modal-title'
                className='flex items-center gap-2 font-display text-lg font-bold text-ink'>
                <Pencil
                  className='size-4 shrink-0 text-primary'
                  aria-hidden='true'
                />
                <span className='truncate'>
                  {sprintf(
                    /* translators: %s: họ tên thành viên */
                    __('Sửa nhanh: %s', 'laca'),
                    person.full_name
                  )}
                </span>
              </h2>
            </div>
            <button
              type='button'
              onClick={close}
              disabled={busy}
              aria-label={__('Đóng', 'laca')}
              className='vui-btn shrink-0'
              data-variant='quiet'
              data-size='sm'
              data-icon>
              <X className='size-4' aria-hidden='true' />
            </button>
          </div>

          <div
            role='tablist'
            aria-label={__('Mục chỉnh sửa nhanh', 'laca')}
            className='mt-3 flex gap-2'>
            <button
              type='button'
              role='tab'
              aria-selected={tab === 'info'}
              data-testid='quick-edit-tab-info'
              onClick={() => setTab('info')}
              className={`vui-btn min-h-11 flex-1 justify-center text-sm ${
                tab === 'info' ? '' : 'opacity-80'
              }`}
              data-variant={tab === 'info' ? 'primary' : 'secondary'}>
              <Pencil className='size-4' aria-hidden='true' />
              <span>{__('Thông tin', 'laca')}</span>
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={tab === 'relations'}
              data-testid='quick-edit-tab-relations'
              onClick={() => setTab('relations')}
              className={`vui-btn min-h-11 flex-1 justify-center text-sm ${
                tab === 'relations' ? '' : 'opacity-80'
              }`}
              data-variant={tab === 'relations' ? 'primary' : 'secondary'}>
              <Users className='size-4' aria-hidden='true' />
              <span>
                {sprintf(
                  /* translators: %d: tổng số quan hệ */
                  __('Quan hệ (%d)', 'laca'),
                  parentLinks.length + spouseLinks.length + childLinks.length
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className='min-h-0 flex-1 overflow-y-auto px-5 py-4'>
          {tab === 'info' ? (
            <form
              id='gp-quick-edit-info-form'
              onSubmit={(e) => void handleSaveInfo(e)}
              className='space-y-4'>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <div className='sm:col-span-2'>
                  <label
                    htmlFor='qe-fullname'
                    className='mb-1 block text-sm font-medium text-ink'>
                    {__('Họ và tên', 'laca')}{' '}
                    <span className='text-danger'>*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id='qe-fullname'
                    data-testid='qe-fullname'
                    type='text'
                    value={form.fullName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, fullName: e.target.value }))
                    }
                    className='vui-input min-h-11 w-full text-base'
                  />
                  {fieldErrors.fullName && (
                    <p role='alert' className='mt-1 text-xs text-danger'>
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor='qe-other-names'
                    className='mb-1 block text-sm font-medium text-ink'>
                    {__('Tên khác / Tự / Huý', 'laca')}
                  </label>
                  <input
                    id='qe-other-names'
                    type='text'
                    value={form.otherNames}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, otherNames: e.target.value }))
                    }
                    className='vui-input min-h-11 w-full text-sm'
                  />
                </div>

                <div>
                  <label
                    htmlFor='qe-gender'
                    className='mb-1 block text-sm font-medium text-ink'>
                    {__('Giới tính', 'laca')}
                  </label>
                  <select
                    id='qe-gender'
                    value={form.gender}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        gender: e.target.value as Gender
                      }))
                    }
                    className='vui-select min-h-11 w-full text-sm'>
                    <option value='male'>{__('Nam', 'laca')}</option>
                    <option value='female'>{__('Nữ', 'laca')}</option>
                    <option value='other'>{__('Khác', 'laca')}</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor='qe-birth-order'
                    className='mb-1 block text-sm font-medium text-ink'>
                    {__('Thứ tự trong nhà', 'laca')}
                  </label>
                  <input
                    id='qe-birth-order'
                    data-testid='qe-birth-order'
                    type='number'
                    min={1}
                    max={100}
                    value={form.birthOrder}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, birthOrder: e.target.value }))
                    }
                    className='vui-input min-h-11 w-full text-sm'
                  />
                  {orderHint && (
                    <p className='mt-1 text-xs text-ink-muted'>{orderHint}</p>
                  )}
                  {fieldErrors.birthOrder && (
                    <p role='alert' className='mt-1 text-xs text-danger'>
                      {fieldErrors.birthOrder}
                    </p>
                  )}
                </div>

                <div className='flex items-center pt-5'>
                  <label className='vui-check min-h-11 text-sm'>
                    <input
                      type='checkbox'
                      checked={form.isInLaw}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, isInLaw: e.target.checked }))
                      }
                      className='vui-checkbox size-5'
                    />
                    <span>{__('Là dâu/rể', 'laca')}</span>
                  </label>
                </div>
              </div>

              {/* Ngày/năm sinh */}
              <div>
                <p className='mb-1 text-sm font-medium text-ink'>
                  {__('Ngày / Tháng / Năm sinh (dương lịch)', 'laca')}
                </p>
                <div className='grid grid-cols-3 gap-2'>
                  <div>
                    <input
                      aria-label={__('Ngày sinh', 'laca')}
                      type='number'
                      min={1}
                      max={31}
                      placeholder={__('Ngày', 'laca')}
                      value={form.birthDay}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, birthDay: e.target.value }))
                      }
                      className='vui-input min-h-11 w-full text-sm'
                    />
                    {fieldErrors.birthDay && (
                      <p role='alert' className='mt-1 text-xs text-danger'>
                        {fieldErrors.birthDay}
                      </p>
                    )}
                  </div>
                  <div>
                    <input
                      aria-label={__('Tháng sinh', 'laca')}
                      type='number'
                      min={1}
                      max={12}
                      placeholder={__('Tháng', 'laca')}
                      value={form.birthMonth}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, birthMonth: e.target.value }))
                      }
                      className='vui-input min-h-11 w-full text-sm'
                    />
                    {fieldErrors.birthMonth && (
                      <p role='alert' className='mt-1 text-xs text-danger'>
                        {fieldErrors.birthMonth}
                      </p>
                    )}
                  </div>
                  <div>
                    <input
                      aria-label={__('Năm sinh', 'laca')}
                      data-testid='qe-birth-year'
                      type='number'
                      min={1000}
                      max={2100}
                      placeholder={__('Năm', 'laca')}
                      value={form.birthYear}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, birthYear: e.target.value }))
                      }
                      className='vui-input min-h-11 w-full text-sm'
                    />
                    {fieldErrors.birthYear && (
                      <p role='alert' className='mt-1 text-xs text-danger'>
                        {fieldErrors.birthYear}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Đã mất + ngày mất */}
              <div className='rounded-lg border border-line bg-fill/40 p-3'>
                <label className='vui-check min-h-10 text-sm font-medium'>
                  <input
                    data-testid='qe-is-deceased'
                    type='checkbox'
                    checked={form.isDeceased}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, isDeceased: e.target.checked }))
                    }
                    className='vui-checkbox size-5'
                  />
                  <span>{__('Đã mất', 'laca')}</span>
                </label>

                {form.isDeceased && (
                  <div className='mt-2.5'>
                    <p className='mb-1 text-xs font-medium text-ink-muted'>
                      {__('Ngày / Tháng / Năm mất (dương lịch)', 'laca')}
                    </p>
                    <div className='grid grid-cols-3 gap-2'>
                      <div>
                        <input
                          aria-label={__('Ngày mất', 'laca')}
                          type='number'
                          min={1}
                          max={31}
                          placeholder={__('Ngày', 'laca')}
                          value={form.deathDay}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              deathDay: e.target.value
                            }))
                          }
                          className='vui-input min-h-11 w-full text-sm'
                        />
                        {fieldErrors.deathDay && (
                          <p role='alert' className='mt-1 text-xs text-danger'>
                            {fieldErrors.deathDay}
                          </p>
                        )}
                      </div>
                      <div>
                        <input
                          aria-label={__('Tháng mất', 'laca')}
                          type='number'
                          min={1}
                          max={12}
                          placeholder={__('Tháng', 'laca')}
                          value={form.deathMonth}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              deathMonth: e.target.value
                            }))
                          }
                          className='vui-input min-h-11 w-full text-sm'
                        />
                        {fieldErrors.deathMonth && (
                          <p role='alert' className='mt-1 text-xs text-danger'>
                            {fieldErrors.deathMonth}
                          </p>
                        )}
                      </div>
                      <div>
                        <input
                          aria-label={__('Năm mất', 'laca')}
                          data-testid='qe-death-year'
                          type='number'
                          min={1000}
                          max={2100}
                          placeholder={__('Năm', 'laca')}
                          value={form.deathYear}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              deathYear: e.target.value
                            }))
                          }
                          className='vui-input min-h-11 w-full text-sm'
                        />
                        {fieldErrors.deathYear && (
                          <p role='alert' className='mt-1 text-xs text-danger'>
                            {fieldErrors.deathYear}
                          </p>
                        )}
                      </div>
                    </div>
                    {deathLunarPreview && (
                      <p className='mt-1.5 text-xs text-ink-muted'>
                        {sprintf(
                          /* translators: 1: ngày âm, 2: tháng âm, 3: năm âm */
                          __('Âm lịch tự tính: %1$d/%2$d/%3$d', 'laca'),
                          deathLunarPreview.day,
                          deathLunarPreview.month,
                          deathLunarPreview.year
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor='qe-note'
                  className='mb-1 block text-sm font-medium text-ink'>
                  {__('Ghi chú', 'laca')}
                </label>
                <textarea
                  id='qe-note'
                  rows={2}
                  value={form.note}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, note: e.target.value }))
                  }
                  className='vui-input w-full text-sm'
                />
              </div>

              {formError && (
                <p
                  role='alert'
                  className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
                  {formError}
                </p>
              )}
            </form>
          ) : (
            <div className='space-y-5' data-testid='quick-relations-panel'>
              {relError && (
                <p
                  role='alert'
                  className='rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'>
                  {relError}
                </p>
              )}

              {/* 1. Cha / Mẹ */}
              <section>
                <h3 className='mb-2 text-sm font-semibold text-ink'>
                  {__('Cha / Mẹ', 'laca')}
                </h3>
                {parentLinks.length === 0 ? (
                  <p className='text-sm text-ink-muted italic'>
                    {__('Chưa ghi nhận cha mẹ.', 'laca')}
                  </p>
                ) : (
                  <ul className='space-y-2'>
                    {parentLinks.map(({ rel, other }) => {
                      const editable = canEditRel(rel)
                      const isConfirming = confirmUnlinkRelId === rel.id
                      const isReplacing = replacingRelId === rel.id
                      return (
                        <li
                          key={rel.id}
                          data-testid={`quick-rel-parent-${other.id}`}
                          className='rounded-lg border border-line bg-fill/40 p-3'>
                          <div className='flex flex-wrap items-center justify-between gap-2'>
                            <div className='min-w-0'>
                              <span className='mr-1.5 rounded bg-raised px-1.5 py-0.5 text-xs font-medium text-ink-muted'>
                                {other.gender === 'female'
                                  ? __('Mẹ', 'laca')
                                  : other.gender === 'male'
                                  ? __('Cha', 'laca')
                                  : __('Cha/Mẹ', 'laca')}
                              </span>
                              <span className='text-sm font-semibold text-ink'>
                                {other.full_name}
                              </span>
                              {other.generation != null && (
                                <span className='ml-1.5 text-xs text-ink-muted'>
                                  {sprintf(
                                    /* translators: %d: số đời */
                                    __('Đời %d', 'laca'),
                                    other.generation
                                  )}
                                </span>
                              )}
                            </div>
                            {editable && (
                              <div className='flex items-center gap-1.5'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`replace-rel-btn-${rel.id}`}
                                  onClick={() => {
                                    setReplacingRelId(
                                      isReplacing ? null : rel.id
                                    )
                                    setReplaceTargetId(null)
                                    setConfirmUnlinkRelId(null)
                                  }}
                                  className='vui-btn min-h-11 px-2.5 text-xs'
                                  data-variant='secondary'>
                                  <ArrowLeftRight
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Đổi người', 'laca')}</span>
                                </button>
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`unlink-rel-btn-${rel.id}`}
                                  onClick={() => {
                                    setConfirmUnlinkRelId(
                                      isConfirming ? null : rel.id
                                    )
                                    setReplacingRelId(null)
                                  }}
                                  className='vui-btn min-h-11 px-2.5 text-xs text-danger'
                                  data-variant='quiet'>
                                  <Trash2
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Gỡ', 'laca')}</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {isConfirming && (
                            <div
                              data-testid={`confirm-unlink-${rel.id}`}
                              className='mt-2.5 rounded-lg border border-danger/30 bg-danger-soft/60 p-2.5 text-sm'>
                              <p className='text-ink'>
                                {sprintf(
                                  /* translators: 1: tên cha/mẹ, 2: tên con */
                                  __(
                                    'Gỡ quan hệ cha/mẹ – con giữa %1$s và %2$s? Hai người vẫn còn trong gia phả.',
                                    'laca'
                                  ),
                                  other.full_name,
                                  person.full_name
                                )}
                              </p>
                              <div className='mt-2 flex justify-end gap-2'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  onClick={() => setConfirmUnlinkRelId(null)}
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='secondary'>
                                  {__('Huỷ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`confirm-unlink-ok-${rel.id}`}
                                  onClick={() =>
                                    void handleUnlinkRelationship(rel, other)
                                  }
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='danger'>
                                  {__('Xác nhận gỡ', 'laca')}
                                </button>
                              </div>
                            </div>
                          )}

                          {isReplacing && (
                            <div className='mt-2.5 space-y-2 border-t border-line pt-2.5'>
                              <PersonSelector
                                persons={selectableOtherPersons}
                                selectedId={replaceTargetId}
                                onSelect={setReplaceTargetId}
                                placeholder={__('Chọn cha/mẹ mới…', 'laca')}
                                className='w-full'
                              />
                              <div className='flex justify-end gap-2'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  onClick={() => {
                                    setReplacingRelId(null)
                                    setReplaceTargetId(null)
                                  }}
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='secondary'>
                                  {__('Huỷ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  disabled={busy || !replaceTargetId}
                                  data-testid={`replace-rel-save-${rel.id}`}
                                  onClick={() =>
                                    replaceTargetId &&
                                    void handleReplaceRelationship(
                                      rel,
                                      'parent',
                                      replaceTargetId
                                    )
                                  }
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='primary'>
                                  {__('Lưu đổi', 'laca')}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {/* 2. Vợ / Chồng */}
              <section>
                <h3 className='mb-2 text-sm font-semibold text-ink'>
                  {__('Vợ / Chồng', 'laca')}
                </h3>
                {spouseLinks.length === 0 ? (
                  <p className='text-sm text-ink-muted italic'>
                    {__('Chưa ghi nhận vợ/chồng.', 'laca')}
                  </p>
                ) : (
                  <ul className='space-y-2'>
                    {spouseLinks.map(({ rel, other }, idx) => {
                      const editable = canEditRel(rel)
                      const isConfirming = confirmUnlinkRelId === rel.id
                      const isReplacing = replacingRelId === rel.id
                      const currentNote = rel.note?.trim() ?? ''
                      const isCustomNote =
                        customNoteRelId === rel.id ||
                        (currentNote !== '' && !PRESET_SET.has(currentNote))
                      const selectVal = isCustomNote
                        ? '__custom__'
                        : currentNote
                      const hasDivorcedSpouse = spouseLinks.some((s) =>
                        isDivorcedOrFormer(s.rel.status)
                      )
                      const displayLabel = spouseRoleLabel({
                        note: rel.note,
                        spouseGender: other.gender,
                        spouseCount: spouseLinks.length,
                        orderIndex: idx,
                        status: rel.status,
                        hasDivorcedSpouse
                      })
                      const currentMarriageStatus: MarriageStatus =
                        rel.status === 'widowed' || rel.status === 'divorced'
                          ? rel.status
                          : 'active'
                      const yearDraft =
                        endedYearDrafts[rel.id] ??
                        (rel.ended_year != null ? String(rel.ended_year) : '')

                      return (
                        <li
                          key={rel.id}
                          data-testid={`quick-rel-spouse-${other.id}`}
                          className='rounded-lg border border-line bg-fill/40 p-3'>
                          <div className='flex flex-wrap items-center justify-between gap-2'>
                            <div className='min-w-0'>
                              <span className='mr-1.5 rounded bg-raised px-1.5 py-0.5 text-xs font-medium text-ink-muted'>
                                {displayLabel}
                              </span>
                              <span className='text-sm font-semibold text-ink'>
                                {other.full_name}
                              </span>
                            </div>
                            {editable && (
                              <div className='flex flex-wrap items-center gap-1.5'>
                                <select
                                  aria-label={sprintf(
                                    /* translators: %s: tên vợ/chồng */
                                    __('Thứ bậc của %s', 'laca'),
                                    other.full_name
                                  )}
                                  data-testid={`spouse-note-select-${rel.id}`}
                                  disabled={busy}
                                  value={selectVal}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    if (val === '__custom__') {
                                      setCustomNoteRelId(rel.id)
                                      setCustomNoteText(currentNote)
                                    } else {
                                      setCustomNoteRelId(null)
                                      void handleUpdateSpouseNote(rel, val)
                                    }
                                  }}
                                  className='vui-select min-h-11 text-xs'>
                                  <option value=''>
                                    {__('— Không ghi —', 'laca')}
                                  </option>
                                  <option value='Vợ cả'>
                                    {__('Vợ cả', 'laca')}
                                  </option>
                                  <option value='Vợ hai'>
                                    {__('Vợ hai', 'laca')}
                                  </option>
                                  <option value='Vợ ba'>
                                    {__('Vợ ba', 'laca')}
                                  </option>
                                  <option value='Vợ kế'>
                                    {__('Vợ kế', 'laca')}
                                  </option>
                                  <option value='Chồng'>
                                    {__('Chồng', 'laca')}
                                  </option>
                                  <option value='__custom__'>
                                    {__('Tự ghi…', 'laca')}
                                  </option>
                                </select>

                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`replace-rel-btn-${rel.id}`}
                                  onClick={() => {
                                    setReplacingRelId(
                                      isReplacing ? null : rel.id
                                    )
                                    setReplaceTargetId(null)
                                    setConfirmUnlinkRelId(null)
                                  }}
                                  className='vui-btn min-h-11 px-2.5 text-xs'
                                  data-variant='secondary'>
                                  <ArrowLeftRight
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Đổi người', 'laca')}</span>
                                </button>

                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`unlink-rel-btn-${rel.id}`}
                                  onClick={() => {
                                    setConfirmUnlinkRelId(
                                      isConfirming ? null : rel.id
                                    )
                                    setReplacingRelId(null)
                                  }}
                                  className='vui-btn min-h-11 px-2.5 text-xs text-danger'
                                  data-variant='quiet'>
                                  <Trash2
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Gỡ', 'laca')}</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {editable && (
                            <div className='mt-2 flex flex-wrap items-center gap-2 border-t border-line/60 pt-2'>
                              <MarriageStatusFields
                                idPrefix={`qe-marriage-${rel.id}`}
                                status={currentMarriageStatus}
                                endedYear={yearDraft}
                                onStatusChange={(nextStatus) => {
                                  if (nextStatus === 'active') {
                                    setEndedYearDrafts((prev) => ({
                                      ...prev,
                                      [rel.id]: ''
                                    }))
                                  }
                                  void handleUpdateMarriageStatus(
                                    rel,
                                    nextStatus,
                                    nextStatus === 'active' ? '' : yearDraft
                                  )
                                }}
                                onEndedYearChange={(val) =>
                                  setEndedYearDrafts((prev) => ({
                                    ...prev,
                                    [rel.id]: val
                                  }))
                                }
                                disabled={busy}
                                compact
                              />
                              {currentMarriageStatus !== 'active' &&
                                yearDraft !==
                                  (rel.ended_year != null
                                    ? String(rel.ended_year)
                                    : '') && (
                                  <button
                                    type='button'
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateMarriageStatus(
                                        rel,
                                        currentMarriageStatus,
                                        yearDraft
                                      )
                                    }
                                    className='vui-btn min-h-10 px-2.5 text-xs'
                                    data-variant='primary'>
                                    {__('Lưu năm', 'laca')}
                                  </button>
                                )}
                            </div>
                          )}

                          {editable && isCustomNote && (
                            <div className='mt-2 flex items-center gap-2'>
                              <input
                                type='text'
                                value={
                                  customNoteRelId === rel.id
                                    ? customNoteText
                                    : currentNote
                                }
                                onFocus={() => {
                                  if (customNoteRelId !== rel.id) {
                                    setCustomNoteRelId(rel.id)
                                    setCustomNoteText(currentNote)
                                  }
                                }}
                                onChange={(e) => {
                                  setCustomNoteRelId(rel.id)
                                  setCustomNoteText(e.target.value)
                                }}
                                placeholder={__(
                                  'VD: Chồng trước, Đã ly hôn…',
                                  'laca'
                                )}
                                className='vui-input min-h-10 flex-1 text-xs'
                              />
                              <button
                                type='button'
                                disabled={busy}
                                onClick={() =>
                                  void handleUpdateSpouseNote(
                                    rel,
                                    customNoteRelId === rel.id
                                      ? customNoteText
                                      : currentNote
                                  )
                                }
                                className='vui-btn min-h-10 text-xs'
                                data-variant='primary'>
                                {__('Lưu', 'laca')}
                              </button>
                            </div>
                          )}

                          {isConfirming && (
                            <div
                              data-testid={`confirm-unlink-${rel.id}`}
                              className='mt-2.5 rounded-lg border border-danger/30 bg-danger-soft/60 p-2.5 text-sm'>
                              <p className='text-ink'>
                                {sprintf(
                                  /* translators: 1: tên người 1, 2: tên người 2 */
                                  __(
                                    'Gỡ quan hệ vợ chồng giữa %1$s và %2$s? Hai người vẫn còn trong gia phả.',
                                    'laca'
                                  ),
                                  person.full_name,
                                  other.full_name
                                )}
                              </p>
                              <div className='mt-2 flex justify-end gap-2'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  onClick={() => setConfirmUnlinkRelId(null)}
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='secondary'>
                                  {__('Huỷ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`confirm-unlink-ok-${rel.id}`}
                                  onClick={() =>
                                    void handleUnlinkRelationship(rel, other)
                                  }
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='danger'>
                                  {__('Xác nhận gỡ', 'laca')}
                                </button>
                              </div>
                            </div>
                          )}

                          {isReplacing && (
                            <div className='mt-2.5 space-y-2 border-t border-line pt-2.5'>
                              <PersonSelector
                                persons={selectableOtherPersons}
                                selectedId={replaceTargetId}
                                onSelect={setReplaceTargetId}
                                placeholder={__('Chọn vợ/chồng mới…', 'laca')}
                                className='w-full'
                              />
                              <div className='flex justify-end gap-2'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  onClick={() => {
                                    setReplacingRelId(null)
                                    setReplaceTargetId(null)
                                  }}
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='secondary'>
                                  {__('Huỷ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  disabled={busy || !replaceTargetId}
                                  data-testid={`replace-rel-save-${rel.id}`}
                                  onClick={() =>
                                    replaceTargetId &&
                                    void handleReplaceRelationship(
                                      rel,
                                      'spouse',
                                      replaceTargetId
                                    )
                                  }
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='primary'>
                                  {__('Lưu đổi', 'laca')}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {/* 3. Con (kèm ↑/↓ thứ tự & chọn mẹ nếu >= 2 vợ/chồng) */}
              <section>
                <h3 className='mb-2 text-sm font-semibold text-ink'>
                  {__('Con cái', 'laca')}
                </h3>
                {childLinks.length === 0 ? (
                  <p className='text-sm text-ink-muted italic'>
                    {__('Chưa ghi nhận người con nào.', 'laca')}
                  </p>
                ) : (
                  <ul className='space-y-2'>
                    {childLinks.map(({ rel, other }, idx) => {
                      const editable = canEditRel(rel)
                      const isConfirming = confirmUnlinkRelId === rel.id
                      const rankText = formatHouseholdRankLabel(
                        other.birth_order
                      )
                      const otherParentRel =
                        spouseLinks.length >= 2
                          ? findChildOtherParentRel(other.id)
                          : null

                      return (
                        <li
                          key={rel.id}
                          data-testid={`quick-rel-child-${other.id}`}
                          className='rounded-lg border border-line bg-fill/40 p-3'>
                          <div className='flex flex-wrap items-center justify-between gap-2'>
                            <div className='min-w-0'>
                              <span className='mr-1.5 rounded bg-raised px-1.5 py-0.5 text-xs font-medium text-ink-muted'>
                                {rankText || `#${idx + 1}`}
                              </span>
                              <span className='text-sm font-semibold text-ink'>
                                {other.full_name}
                              </span>
                            </div>

                            <div className='flex flex-wrap items-center gap-1.5'>
                              {allChildrenEditable && (
                                <>
                                  <button
                                    type='button'
                                    disabled={busy || idx === 0}
                                    data-testid={`reorder-child-up-${other.id}`}
                                    aria-label={sprintf(
                                      /* translators: %s: tên người con */
                                      __('Đưa %s lên trước', 'laca'),
                                      other.full_name
                                    )}
                                    onClick={() =>
                                      void handleMoveChild(idx, -1)
                                    }
                                    className='vui-btn min-h-11 min-w-11 px-2'
                                    data-variant='secondary'
                                    data-icon>
                                    <ArrowUp
                                      className='size-4'
                                      aria-hidden='true'
                                    />
                                  </button>
                                  <button
                                    type='button'
                                    disabled={
                                      busy || idx === childLinks.length - 1
                                    }
                                    data-testid={`reorder-child-down-${other.id}`}
                                    aria-label={sprintf(
                                      /* translators: %s: tên người con */
                                      __('Đưa %s xuống sau', 'laca'),
                                      other.full_name
                                    )}
                                    onClick={() => void handleMoveChild(idx, 1)}
                                    className='vui-btn min-h-11 min-w-11 px-2'
                                    data-variant='secondary'
                                    data-icon>
                                    <ArrowDown
                                      className='size-4'
                                      aria-hidden='true'
                                    />
                                  </button>
                                </>
                              )}

                              {editable && (
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`unlink-rel-btn-${rel.id}`}
                                  onClick={() => {
                                    setConfirmUnlinkRelId(
                                      isConfirming ? null : rel.id
                                    )
                                    setReplacingRelId(null)
                                  }}
                                  className='vui-btn min-h-11 px-2.5 text-xs text-danger'
                                  data-variant='quiet'>
                                  <Trash2
                                    className='size-3.5'
                                    aria-hidden='true'
                                  />
                                  <span>{__('Gỡ', 'laca')}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Khi có >= 2 vợ/chồng: chọn lại "Con của bà/ông …" */}
                          {spouseLinks.length >= 2 && editable && (
                            <div className='mt-2 flex flex-wrap items-center gap-2 border-t border-line/70 pt-2'>
                              <label
                                htmlFor={`qe-child-mother-${other.id}`}
                                className='text-xs font-medium text-ink-muted'>
                                {person.gender === 'female'
                                  ? __('Con của ông:', 'laca')
                                  : person.gender === 'male'
                                  ? __('Con của bà:', 'laca')
                                  : __('Con của:', 'laca')}
                              </label>
                              <select
                                id={`qe-child-mother-${other.id}`}
                                data-testid={`child-other-parent-${other.id}`}
                                disabled={busy}
                                value={otherParentRel?.person_a ?? ''}
                                onChange={(e) =>
                                  void handleChangeChildOtherParent(
                                    other,
                                    e.target.value
                                  )
                                }
                                className='vui-select min-h-10 flex-1 text-xs'>
                                <option value=''>
                                  {__('— Chưa rõ —', 'laca')}
                                </option>
                                {spouseLinks.map((s, sIdx) => (
                                  <option key={s.other.id} value={s.other.id}>
                                    {`${s.other.full_name} (${spouseRoleLabel({
                                      note: s.rel.note,
                                      spouseGender: s.other.gender,
                                      spouseCount: spouseLinks.length,
                                      orderIndex: sIdx
                                    })})`}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {isConfirming && (
                            <div
                              data-testid={`confirm-unlink-${rel.id}`}
                              className='mt-2.5 rounded-lg border border-danger/30 bg-danger-soft/60 p-2.5 text-sm'>
                              <p className='text-ink'>
                                {sprintf(
                                  /* translators: 1: tên cha/mẹ, 2: tên con */
                                  __(
                                    'Gỡ quan hệ cha/mẹ – con giữa %1$s và %2$s? Hai người vẫn còn trong gia phả.',
                                    'laca'
                                  ),
                                  person.full_name,
                                  other.full_name
                                )}
                              </p>
                              <div className='mt-2 flex justify-end gap-2'>
                                <button
                                  type='button'
                                  disabled={busy}
                                  onClick={() => setConfirmUnlinkRelId(null)}
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='secondary'>
                                  {__('Huỷ', 'laca')}
                                </button>
                                <button
                                  type='button'
                                  disabled={busy}
                                  data-testid={`confirm-unlink-ok-${rel.id}`}
                                  onClick={() =>
                                    void handleUnlinkRelationship(rel, other)
                                  }
                                  className='vui-btn min-h-10 text-xs'
                                  data-variant='danger'>
                                  {__('Xác nhận gỡ', 'laca')}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {/* 4. + Thêm quan hệ có sẵn */}
              <section className='border-t border-line pt-3'>
                {!showAddExisting ? (
                  <button
                    type='button'
                    data-testid='quick-rel-add-existing-toggle'
                    onClick={() => {
                      setShowAddExisting(true)
                      setAddKind('spouse_of')
                      setAddTargetId(null)
                      setAddSpouseNote('')
                    }}
                    className='vui-btn min-h-11 w-full justify-center text-sm'
                    data-variant='secondary'>
                    <Plus className='size-4' aria-hidden='true' />
                    <span>{__('Thêm quan hệ có sẵn', 'laca')}</span>
                  </button>
                ) : (
                  <div
                    data-testid='quick-rel-add-existing-form'
                    className='space-y-3 rounded-lg border border-line bg-fill/50 p-3.5'>
                    <div className='flex items-center justify-between'>
                      <p className='flex items-center gap-1.5 text-sm font-semibold text-ink'>
                        <Link2
                          className='size-4 text-primary'
                          aria-hidden='true'
                        />
                        <span>
                          {__('Nối với người đã có trong gia phả', 'laca')}
                        </span>
                      </p>
                      <button
                        type='button'
                        onClick={() => setShowAddExisting(false)}
                        className='vui-btn'
                        data-variant='quiet'
                        data-size='sm'
                        data-icon
                        aria-label={__('Đóng', 'laca')}>
                        <X className='size-4' aria-hidden='true' />
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor='qe-add-rel-kind'
                        className='mb-1 block text-xs font-medium text-ink-muted'>
                        {sprintf(
                          /* translators: %s: tên thành viên đang sửa */
                          __('%s là…', 'laca'),
                          person.full_name
                        )}
                      </label>
                      <select
                        id='qe-add-rel-kind'
                        data-testid='quick-rel-add-kind'
                        value={addKind}
                        onChange={(e) => {
                          const nextKind = e.target.value as AddExistingKind
                          setAddKind(nextKind)
                          setAddSpouseNote('')
                          setAddMarriageStatus('active')
                          setAddMarriageEndedYear('')
                          setShowAddCoParentError(false)
                          if (nextKind === 'parent_of') {
                            const initRule = resolveCoParentRule({
                              anchor: person,
                              spouses: anchorSpousesForAdd,
                              childKind: 'ruot',
                              selectedValue: '',
                              allPersons: persons
                            })
                            setAddChildKind('ruot')
                            setAddOtherParentId(initRule.defaultValue)
                          } else if (
                            nextKind === 'child_of' &&
                            parentLinks.length === 0 &&
                            addTargetId
                          ) {
                            const targetP = personsById.get(addTargetId)
                            if (targetP) {
                              const targetSp = buildCoParentSpouseInputs(
                                targetP.id,
                                relationships,
                                personsById
                              )
                              const initRule = resolveCoParentRule({
                                anchor: targetP,
                                spouses: targetSp,
                                childKind: 'ruot',
                                selectedValue: '',
                                allPersons: persons
                              })
                              setAddChildKind('ruot')
                              setAddOtherParentId(initRule.defaultValue)
                            }
                          }
                        }}
                        className='vui-select min-h-11 w-full text-sm'>
                        <option value='spouse_of'>
                          {__('Vợ / Chồng của…', 'laca')}
                        </option>
                        <option value='parent_of'>
                          {__('Cha / Mẹ của…', 'laca')}
                        </option>
                        {canAddParentForSelf && (
                          <option value='child_of'>
                            {__('Con của…', 'laca')}
                          </option>
                        )}
                      </select>
                    </div>

                    <PersonSelector
                      persons={selectableOtherPersons}
                      selectedId={addTargetId}
                      onSelect={(id) => {
                        setAddTargetId(id)
                        setShowAddCoParentError(false)
                        if (addKind === 'spouse_of' && id) {
                          const target = personsById.get(id)
                          setAddSpouseNote(
                            suggestNextSpouseOrder(
                              spouseLinks.length,
                              target?.gender ?? 'female'
                            )
                          )
                        } else if (
                          addKind === 'child_of' &&
                          parentLinks.length === 0 &&
                          id
                        ) {
                          const targetP = personsById.get(id)
                          if (targetP) {
                            const targetSp = buildCoParentSpouseInputs(
                              targetP.id,
                              relationships,
                              personsById
                            )
                            const initRule = resolveCoParentRule({
                              anchor: targetP,
                              spouses: targetSp,
                              childKind: 'ruot',
                              selectedValue: '',
                              allPersons: persons
                            })
                            setAddChildKind('ruot')
                            setAddOtherParentId(initRule.defaultValue)
                          }
                        }
                      }}
                      placeholder={__('Chọn thành viên đã có…', 'laca')}
                      className='w-full'
                    />

                    {addKind === 'spouse_of' && (
                      <div className='space-y-3'>
                        <div>
                          <label
                            htmlFor='qe-add-spouse-note'
                            className='mb-1 block text-xs font-medium text-ink-muted'>
                            {__('Thứ bậc hôn nhân (tuỳ chọn)', 'laca')}
                          </label>
                          <select
                            id='qe-add-spouse-note'
                            value={addSpouseNote}
                            onChange={(e) => setAddSpouseNote(e.target.value)}
                            className='vui-select min-h-11 w-full text-sm'>
                            <option value=''>
                              {__('— Không ghi —', 'laca')}
                            </option>
                            <option value='Vợ cả'>{__('Vợ cả', 'laca')}</option>
                            <option value='Vợ hai'>
                              {__('Vợ hai', 'laca')}
                            </option>
                            <option value='Vợ ba'>{__('Vợ ba', 'laca')}</option>
                            <option value='Vợ kế'>{__('Vợ kế', 'laca')}</option>
                            <option value='Chồng'>{__('Chồng', 'laca')}</option>
                          </select>
                        </div>
                        <MarriageStatusFields
                          idPrefix='qe-add-marriage'
                          status={addMarriageStatus}
                          endedYear={addMarriageEndedYear}
                          onStatusChange={setAddMarriageStatus}
                          onEndedYearChange={setAddMarriageEndedYear}
                          disabled={busy}
                        />
                      </div>
                    )}

                    {addKind === 'parent_of' && (
                      <ChildCoParentFields
                        ref={addCoParentRef}
                        idPrefix='qe-add-child'
                        anchor={person}
                        spouses={anchorSpousesForAdd}
                        allPersons={persons}
                        childKind={addChildKind}
                        selectedValue={addOtherParentId}
                        onChildKindChange={(nextKind, nextDefault) => {
                          setAddChildKind(nextKind)
                          setAddOtherParentId(nextDefault)
                          setShowAddCoParentError(false)
                        }}
                        onSelectedValueChange={(val) => {
                          setAddOtherParentId(val)
                          setShowAddCoParentError(false)
                        }}
                        showError={showAddCoParentError}
                        disabled={busy}
                      />
                    )}

                    {addKind === 'child_of' &&
                      parentLinks.length === 0 &&
                      addTargetPerson && (
                        <ChildCoParentFields
                          ref={addCoParentRef}
                          idPrefix='qe-add-parent'
                          anchor={addTargetPerson}
                          spouses={targetSpousesForChildOf}
                          allPersons={persons}
                          childKind={addChildKind}
                          selectedValue={addOtherParentId}
                          onChildKindChange={(nextKind, nextDefault) => {
                            setAddChildKind(nextKind)
                            setAddOtherParentId(nextDefault)
                            setShowAddCoParentError(false)
                          }}
                          onSelectedValueChange={(val) => {
                            setAddOtherParentId(val)
                            setShowAddCoParentError(false)
                          }}
                          showError={showAddCoParentError}
                          disabled={busy}
                        />
                      )}

                    <div className='flex justify-end gap-2'>
                      <button
                        type='button'
                        disabled={busy}
                        onClick={() => setShowAddExisting(false)}
                        className='vui-btn min-h-10 text-xs'
                        data-variant='secondary'>
                        {__('Huỷ', 'laca')}
                      </button>
                      <button
                        type='button'
                        disabled={busy || !addTargetId}
                        data-testid='quick-rel-add-save'
                        onClick={() => void handleAddExistingRelationship()}
                        className='vui-btn min-h-10 text-xs'
                        data-variant='primary'>
                        {busy
                          ? __('Đang nối…', 'laca')
                          : __('Nối quan hệ', 'laca')}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-raised px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'>
          <Link
            href={`/dashboard/members/${person.id}/edit`}
            onClick={close}
            className='inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary hover:underline'>
            <ExternalLink className='size-3.5' aria-hidden='true' />
            <span>{__('Mở form đầy đủ', 'laca')}</span>
          </Link>

          <div className='flex items-center gap-2'>
            <button
              type='button'
              disabled={busy}
              onClick={close}
              className='vui-btn min-h-11 text-sm'
              data-variant='secondary'>
              {__('Đóng', 'laca')}
            </button>
            {tab === 'info' && (
              <button
                type='submit'
                form='gp-quick-edit-info-form'
                disabled={busy}
                data-testid='qe-save-btn'
                className='vui-btn min-h-11 text-sm'
                data-variant='primary'>
                {busy ? __('Đang lưu…', 'laca') : __('Lưu thay đổi', 'laca')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
