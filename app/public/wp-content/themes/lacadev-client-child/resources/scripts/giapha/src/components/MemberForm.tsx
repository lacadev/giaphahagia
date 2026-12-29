'use client'

import { m } from 'framer-motion'
import { User, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import DiscardChangesDialog from '@/components/member/DiscardChangesDialog'
import MemberAvatarField from '@/components/member/MemberAvatarField'
import MemberDeathFields from '@/components/member/MemberDeathFields'
import MemberFormFooter from '@/components/member/MemberFormFooter'
import { formSectionVariants } from '@/components/member/memberFormStyles'
import MemberGeneralFields from '@/components/member/MemberGeneralFields'
import MemberPrivateFields from '@/components/member/MemberPrivateFields'
import MemberRelationshipsField from '@/components/member/MemberRelationshipsField'
import PersonSourcesSection from '@/components/PersonSourcesSection'
import { useUser } from '@/components/UserProvider'
import { useDeathDates } from '@/hooks/useDeathDates'
import { useMemberAvatar } from '@/hooks/useMemberAvatar'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { Gender, Person } from '@/types'
import {
  finishMemberSave,
  isFormDirty,
  MemberSaveWarning,
  submitMemberForm
} from '@/utils/memberForm'
import {
  createEmptyDraftRow,
  expandDraftRelationships,
  findDraftCoParentError,
  toRelationshipCandidate,
  type DraftRelationshipRow
} from '@/utils/memberForm/relationships'
import {
  getMemberFormInitialValues,
  toNumberOrEmpty
} from '@/utils/memberFormInit'
import { predictNewMemberGeneration } from '@/utils/syncGenerations'

interface MemberFormProps {
  initialData?: Person
  isEditing?: boolean
  isAdmin?: boolean
  privateLoaded?: boolean
  onSuccess?: (personId: string) => void
  onCancel?: () => void
}

export default function MemberForm({
  initialData: initialDataProp,
  isEditing: isEditingProp = false,
  isAdmin = false,
  privateLoaded = true,
  onSuccess,
  onCancel
}: MemberFormProps) {
  const router = useRouter()
  const { persons, relationships } = useSnapshot()
  const { t } = useI18n()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [changed, setChanged] = useState(false)
  const [warning, setWarning] = useState<MemberSaveWarning | null>(null)
  const [createdPerson, setCreatedPerson] = useState<Person | null>(null)
  const [savedUpdatedAt, setSavedUpdatedAt] = useState<string | null>(null)
  const initialData =
    createdPerson ??
    (initialDataProp && savedUpdatedAt
      ? { ...initialDataProp, updated_at: savedUpdatedAt }
      : initialDataProp)
  const isEditing = isEditingProp || createdPerson !== null
  const [confirmation, setConfirmation] = useState<string | null>(null)

  const init = useMemo(
    () => getMemberFormInitialValues(initialDataProp),
    [initialDataProp]
  )
  const [fullName, setFullName] = useState(init.fullName)
  const [otherNames, setOtherNames] = useState(init.otherNames)
  const [gender, setGender] = useState<Gender>(init.gender)
  const [birthYear, setBirthYear] = useState<number | ''>(init.birthYear)
  const [birthMonth, setBirthMonth] = useState<number | ''>(init.birthMonth)
  const [birthDay, setBirthDay] = useState<number | ''>(init.birthDay)
  const [birthTime, setBirthTime] = useState(init.birthTime)

  const death = useDeathDates({
    day: init.deathDay,
    month: init.deathMonth,
    year: init.deathYear,
    lunarDay: init.deathLunarDay,
    lunarMonth: init.deathLunarMonth,
    lunarYear: init.deathLunarYear
  })
  const [deathTime, setDeathTime] = useState(init.deathTime)
  const [isDeceased, setIsDeceased] = useState<boolean>(init.isDeceased)
  const [burialPlace, setBurialPlace] = useState(init.burialPlace)
  const [graveArea, setGraveArea] = useState(init.graveArea)
  const [graveRow, setGraveRow] = useState(init.graveRow)
  const [graveNumber, setGraveNumber] = useState(init.graveNumber)
  const [graveLat, setGraveLat] = useState(init.graveLat)
  const [graveLng, setGraveLng] = useState(init.graveLng)
  const [gravePhotoFile, setGravePhotoFile] = useState<File | null>(null)
  const [removeGravePhoto, setRemoveGravePhoto] = useState(false)
  const [gravePhotoPreview, setGravePhotoPreview] = useState<string | null>(
    initialDataProp?.grave_photo_url ?? null
  )
  const [isInLaw, setIsInLaw] = useState<boolean>(init.isInLaw)
  const userTouchedInLawRef = useRef(false)

  const [birthOrder, setBirthOrder] = useState<number | ''>(init.birthOrder)
  const [draftRelationshipRows, setDraftRelationshipRows] = useState<
    DraftRelationshipRow[]
  >(() => (isEditingProp ? [] : [createEmptyDraftRow('rel-row-0')]))

  const resolvedDraftRelationships = useMemo(
    () => (isEditing ? [] : expandDraftRelationships(draftRelationshipRows)),
    [isEditing, draftRelationshipRows]
  )

  const { settings } = useUser()
  const generationStart = settings.generation_start ?? 1

  const computedGeneration = useMemo(() => {
    if (isEditing) {
      return initialData?.generation ?? generationStart
    }
    const tempId = '__draft_new__'
    const draftLinks = resolvedDraftRelationships.map((item) =>
      toRelationshipCandidate(tempId, item)
    )
    return predictNewMemberGeneration(
      { id: tempId, gender, is_in_law: isInLaw },
      draftLinks,
      persons,
      relationships,
      generationStart
    )
  }, [
    isEditing,
    initialData?.generation,
    resolvedDraftRelationships,
    gender,
    isInLaw,
    persons,
    relationships,
    generationStart
  ])

  const {
    avatarUrlRef,
    avatarFile,
    removeExistingAvatar,
    processingAvatar,
    setProcessingAvatar,
    avatarPreview,
    handleAvatarSelected,
    handleAvatarRemove
  } = useMemberAvatar(initialDataProp)

  const [note, setNote] = useState(initialData?.note || '')
  const errorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (error || warning || confirmation) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [error, warning, confirmation])

  const [phoneNumber, setPhoneNumber] = useState(init.phoneNumber)
  const [occupation, setOccupation] = useState(init.occupation)
  const [currentResidence, setCurrentResidence] = useState(
    init.currentResidence
  )
  const [residenceStreet, setResidenceStreet] = useState(init.residenceStreet)
  const [residenceOldWardCode, setResidenceOldWardCode] = useState(
    init.residenceOldWardCode
  )
  const [residenceNewWardCode, setResidenceNewWardCode] = useState(
    init.residenceNewWardCode
  )

  const dirty = isFormDirty(
    init,
    {
      fullName,
      otherNames,
      gender,
      birthYear,
      birthMonth,
      birthDay,
      birthTime,
      deathYear: death.deathYear,
      deathMonth: death.deathMonth,
      deathDay: death.deathDay,
      deathTime,
      deathLunarYear: death.deathLunarYear,
      deathLunarMonth: death.deathLunarMonth,
      deathLunarDay: death.deathLunarDay,
      isDeceased,
      burialPlace,
      graveArea,
      graveRow,
      graveNumber,
      graveLat,
      graveLng,
      isInLaw,
      birthOrder,
      note,
      phoneNumber,
      occupation,
      currentResidence,
      residenceStreet,
      residenceOldWardCode,
      residenceNewWardCode
    },
    avatarFile !== null ||
      removeExistingAvatar ||
      gravePhotoFile !== null ||
      removeGravePhoto ||
      resolvedDraftRelationships.length > 0
  )
  const [saved, setSaved] = useState(false)
  const [askDiscard, setAskDiscard] = useState(false)
  const guardLeave = dirty && !saved

  useEffect(() => {
    if (!guardLeave) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [guardLeave])

  const handleSuccess = (personId: string) => {
    setSaved(true)
    finishMemberSave({ router, onSuccess }, personId)
  }
  const leave = () => (onCancel ? onCancel() : router.back())

  const [showCoParentErrors, setShowCoParentErrors] = useState(false)
  const submit = (confirmed: boolean) => {
    if (!isEditing) {
      const coErr = findDraftCoParentError(
        draftRelationshipRows,
        persons,
        relationships
      )
      if (coErr) {
        setShowCoParentErrors(true)
        const el = document.getElementById(`member-rel-${coErr.rowId}-coparent`)
        el?.focus()
        return
      }
      setShowCoParentErrors(false)
    }
    void submitMemberForm({
      confirmed,
      persons,
      relationships,
      router,
      t,
      isEditing,
      initialData,
      fields: {
        fullName,
        gender,
        birthYear,
        birthMonth,
        birthDay,
        birthTime,
        deathYear: death.deathYear,
        deathMonth: death.deathMonth,
        deathDay: death.deathDay,
        deathTime,
        deathLunarYear: death.deathLunarYear,
        deathLunarMonth: death.deathLunarMonth,
        deathLunarDay: death.deathLunarDay,
        isDeceased,
        isInLaw,
        birthOrder,
        generation: computedGeneration,
        otherNames,
        note,
        burialPlace,
        graveArea,
        graveRow,
        graveNumber,
        graveLat,
        graveLng
      },
      draftRelationships: resolvedDraftRelationships,
      death,
      birthYear,
      birthMonth,
      birthDay,
      isDeceased,
      isInLaw,
      birthOrder,
      otherNames,
      note,
      avatarUrl: avatarUrlRef.current,
      avatarFile,
      removeExistingAvatar,
      gravePhotoFile,
      removeGravePhoto,
      isAdmin,
      privateLoaded,
      privateFields: {
        phoneNumber,
        occupation,
        currentResidence,
        residenceStreet,
        residenceOldWardCode,
        residenceNewWardCode
      },
      setLoading,
      setError,
      setWarning,
      setConfirmation,
      setChanged,
      onSuccess: handleSuccess,
      onCreated: setCreatedPerson,
      onUpdated: setSavedUpdatedAt
    })
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submit(false)
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-6 sm:space-y-8'>
      <m.div
        variants={formSectionVariants}
        initial='hidden'
        animate='show'
        className='vui-card p-5 sm:p-8'>
        <h3 className='mb-6 flex items-center gap-2 border-b border-line pb-4 font-display text-lg font-semibold text-ink sm:text-xl'>
          <User className='size-5 text-primary' aria-hidden='true' />
          {t('generalInfo')}
        </h3>
        <div className='grid grid-cols-1 gap-6 md:grid-cols-2'>
          <MemberGeneralFields
            fullName={fullName}
            onFullNameChange={setFullName}
            otherNames={otherNames}
            onOtherNamesChange={setOtherNames}
            gender={gender}
            onGenderChange={setGender}
            isInLaw={isInLaw}
            onIsInLawChange={(checked) => {
              userTouchedInLawRef.current = true
              setIsInLaw(checked)
            }}
            birthOrder={birthOrder}
            onBirthOrderChange={setBirthOrder}
            computedGeneration={computedGeneration}
            birthDay={birthDay}
            onBirthDayChange={setBirthDay}
            birthMonth={birthMonth}
            onBirthMonthChange={setBirthMonth}
            birthYear={birthYear}
            onBirthYearChange={setBirthYear}
            birthTime={birthTime}
            onBirthTimeChange={setBirthTime}
            note={note}
            onNoteChange={setNote}
          />

          <MemberAvatarField
            avatarPreview={avatarPreview}
            gender={gender}
            fullName={fullName}
            processingAvatar={processingAvatar}
            onProcessingChange={setProcessingAvatar}
            onFileSelected={handleAvatarSelected}
            onRemove={handleAvatarRemove}
            onError={setError}
          />

          <MemberDeathFields
            isDeceased={isDeceased}
            onDeceasedChange={(checked) => {
              setIsDeceased(checked)
              if (!checked) {
                death.clearAll()
                setDeathTime('')
              }
            }}
            deathDay={death.deathDay}
            deathMonth={death.deathMonth}
            deathYear={death.deathYear}
            deathTime={deathTime}
            onDeathTimeChange={setDeathTime}
            deathLunarDay={death.deathLunarDay}
            deathLunarMonth={death.deathLunarMonth}
            deathLunarYear={death.deathLunarYear}
            deathLunarLeap={death.deathLunarLeap}
            onLunarLeapChange={death.setLunarLeap}
            onSolarChange={(field, value) =>
              death.setSolarField(field, toNumberOrEmpty(value))
            }
            onLunarChange={(field, value) =>
              death.setLunarField(field, toNumberOrEmpty(value))
            }
            burialPlace={burialPlace}
            onBurialPlaceChange={setBurialPlace}
            graveArea={graveArea}
            onGraveAreaChange={setGraveArea}
            graveRow={graveRow}
            onGraveRowChange={setGraveRow}
            graveNumber={graveNumber}
            onGraveNumberChange={setGraveNumber}
            graveLat={graveLat}
            onGraveLatChange={setGraveLat}
            graveLng={graveLng}
            onGraveLngChange={setGraveLng}
            gravePhotoPreview={gravePhotoPreview}
            onGravePhotoSelected={(f) => {
              setGravePhotoFile(f)
              setRemoveGravePhoto(false)
              setGravePhotoPreview(URL.createObjectURL(f))
            }}
            onGravePhotoRemove={() => {
              setGravePhotoFile(null)
              setRemoveGravePhoto(true)
              setGravePhotoPreview(null)
            }}
          />
        </div>
      </m.div>

      {!isEditing && persons.length > 0 && (
        <MemberRelationshipsField
          gender={gender}
          persons={persons}
          relationships={relationships}
          rows={draftRelationshipRows}
          onRowsChange={(nextRows) => {
            setDraftRelationshipRows(nextRows)
            setShowCoParentErrors(false)
            // GP-14 A7: Có dòng "Vợ/Chồng của X" và không có dòng "Con của" -> mặc định isInLaw = true (người dùng vẫn bỏ tick được)
            if (!isEditing && !userTouchedInLawRef.current) {
              const hasSpouseRow = nextRows.some(
                (r) => r.role === 'spouse_of' && Boolean(r.targetId)
              )
              const hasChildOfRow = nextRows.some(
                (r) => r.role === 'child_of' && Boolean(r.targetId)
              )
              setIsInLaw(hasSpouseRow && !hasChildOfRow)
            }
          }}
          showCoParentErrors={showCoParentErrors}
        />
      )}

      {isEditing && initialData?.id && (
        <m.div
          variants={formSectionVariants}
          initial='hidden'
          animate='show'
          transition={{ delay: 0.05 }}
          className='vui-card flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 sm:py-4'>
          <p className='flex items-center gap-2 text-sm text-ink-muted'>
            <Users
              className='size-4 shrink-0 text-primary'
              aria-hidden='true'
            />
            <span>{t('memberFormEditRelationshipsHint')}</span>
          </p>
          <Link
            href={`/dashboard/members/${initialData.id}#relationships`}
            className='vui-btn shrink-0'
            data-variant='secondary'
            data-size='sm'>
            {t('memberFormManageRelationshipsLink')}
          </Link>
        </m.div>
      )}

      {isEditing && initialData?.id && (
        <PersonSourcesSection personId={initialData.id} canEdit />
      )}

      {isAdmin && (
        <MemberPrivateFields
          isDeceased={isDeceased}
          locked={!privateLoaded}
          phoneNumber={phoneNumber}
          onPhoneNumberChange={setPhoneNumber}
          occupation={occupation}
          onOccupationChange={setOccupation}
          currentResidence={currentResidence}
          residenceStreet={residenceStreet}
          residenceOldWardCode={residenceOldWardCode}
          residenceNewWardCode={residenceNewWardCode}
          onResidenceChange={(next) => {
            setCurrentResidence(next.currentResidence)
            setResidenceStreet(next.residenceStreet)
            setResidenceOldWardCode(next.residenceOldWardCode)
            setResidenceNewWardCode(next.residenceNewWardCode)
          }}
        />
      )}

      <MemberFormFooter
        error={error}
        onReload={changed ? () => window.location.reload() : undefined}
        warning={warning?.message ?? null}
        onContinue={() => {
          if (!warning) return
          setWarning(null)
          handleSuccess(warning.personId)
        }}
        confirmation={confirmation}
        onConfirm={() => submit(true)}
        errorRef={errorRef}
        loading={loading}
        processingAvatar={processingAvatar}
        isEditing={isEditing}
        onCancel={() => (guardLeave ? setAskDiscard(true) : leave())}
      />
      {askDiscard && (
        <DiscardChangesDialog
          onKeepEditing={() => setAskDiscard(false)}
          onDiscard={() => {
            setAskDiscard(false)
            setSaved(true)
            leave()
          }}
        />
      )}
    </form>
  )
}
