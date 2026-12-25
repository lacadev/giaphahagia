'use client'

import { AnimatePresence, m } from 'framer-motion'
import { ArrowLeft, Edit2, ExternalLink, GitMerge, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useState
} from 'react'

import {
  CreatePanel,
  DetailPanel,
  EditPanel,
  ErrorPanel,
  LoadingPanel
} from '@/components/modal/MemberDetailModalPanels'
import { useUser } from '@/components/UserProvider'
import { useMemberListView } from '@/context/useMemberListView'
import { useModalA11y } from '@/hooks/useModalA11y'
import { fetchPerson } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import type { Person } from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'
import { shouldCloseMemberModalOnEscape } from '@/utils/memberModalEscape'

export function ModalHeaderActions({
  isEditing,
  canEdit,
  person,
  onBack,
  onStartEdit,
  onStartTreeKinship,
  onClose
}: {
  isEditing: boolean
  canEdit: boolean
  person: Person | null
  onBack: () => void
  onStartEdit: () => void
  onStartTreeKinship?: (personId: string) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  return (
    <div className='z-20 flex shrink-0 items-center justify-end gap-2 border-b border-line bg-raised px-4 py-2.5 sm:px-5'>
      {isEditing ? (
        <button
          type='button'
          onClick={onBack}
          className='vui-btn shrink-0'
          data-variant='secondary'
          data-size='sm'
          aria-label={t('backToPrevious')}>
          <ArrowLeft className='size-4' aria-hidden='true' />
          <span className='hidden sm:inline'>{t('backToPrevious')}</span>
        </button>
      ) : (
        person && (
          <>
            {onStartTreeKinship && (
              <button
                type='button'
                onClick={() => onStartTreeKinship(person.id)}
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'
                title={t('viewKinship')}
                aria-label={t('viewKinship')}>
                <GitMerge className='size-4' aria-hidden='true' />
                <span className='hidden sm:inline'>{t('viewKinship')}</span>
              </button>
            )}
            <Link
              href={`/dashboard/members/${person.id}`}
              className='vui-btn'
              data-variant='secondary'
              data-size='sm'
              aria-label={t('view')}>
              <ExternalLink className='size-4' aria-hidden='true' />
              <span className='hidden sm:inline'>{t('view')}</span>
            </Link>
            {canEdit && (
              <button
                type='button'
                onClick={onStartEdit}
                className='vui-btn'
                data-variant='secondary'
                data-size='sm'
                aria-label={t('editMember')}>
                <Edit2 className='size-4' aria-hidden='true' />
                <span className='hidden sm:inline'>{t('editMember')}</span>
              </button>
            )}
          </>
        )
      )}
      <button
        type='button'
        onClick={onClose}
        className='vui-btn'
        data-variant='secondary'
        data-size='sm'
        data-icon
        title={t('close')}
        aria-label={t('close')}>
        <X className='size-4' aria-hidden='true' />
      </button>
    </div>
  )
}

function ModalBody({
  loading,
  error,
  isEditing,
  showCreateMember,
  person,
  privateData,
  privateLoaded,
  formInitialData,
  isAdmin,
  canEdit,
  onClose,
  onEditSuccess,
  onCreateSuccess,
  onEditCancel
}: {
  loading: boolean
  error: string | null
  isEditing: boolean
  showCreateMember: boolean
  person: Person | null
  privateData: Record<string, unknown> | null
  privateLoaded: boolean
  formInitialData: Person | undefined
  isAdmin: boolean
  canEdit: boolean
  onClose: () => void
  onEditSuccess: (personId: string) => void
  onCreateSuccess: (personId: string) => void
  onEditCancel: () => void
}) {
  let panel: ReactNode = null
  if (loading) {
    panel = <LoadingPanel />
  } else if (error) {
    panel = <ErrorPanel error={error} onClose={onClose} />
  } else if (isEditing && formInitialData) {
    panel = (
      <EditPanel
        formInitialData={formInitialData}
        isAdmin={isAdmin}
        privateLoaded={privateLoaded}
        onSuccess={onEditSuccess}
        onCancel={onEditCancel}
      />
    )
  } else if (showCreateMember) {
    panel = (
      <CreatePanel
        isAdmin={isAdmin}
        onSuccess={onCreateSuccess}
        onCancel={onClose}
      />
    )
  } else if (person) {
    panel = (
      <DetailPanel
        person={person}
        privateData={privateData}
        isAdmin={isAdmin}
        canEdit={canEdit}
      />
    )
  }
  return panel
}

export default function MemberDetailModal() {
  const { t } = useI18n()
  const {
    memberModalId: memberId,
    setMemberModalId,
    showCreateMember,
    setShowCreateMember,
    view,
    startKinship
  } = useMemberListView()
  const isTreeOrMindmap = view === 'tree' || view === 'mindmap'
  const { isAdmin, isEditor: canEdit } = useUser()
  const router = useRouter()
  const [isEditing, setIsEditing] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [person, setPerson] = useState<Person | null>(null)
  const [privateData, setPrivateData] = useState<Record<
    string,
    unknown
  > | null>(null)
  const [privateLoaded, setPrivateLoaded] = useState(true)
  const isOpen = Boolean(memberId || showCreateMember)
  const [fetchGuard] = useState(createLatestGuard)
  const shownPerson = !memberId || person?.id === memberId ? person : null

  const closeModal = useCallback(() => {
    setMemberModalId(null)
    setShowCreateMember(false)
    setIsEditing(false)
  }, [setMemberModalId, setShowCreateMember])

  const dialogRef = useModalA11y(() => {
    if (shouldCloseMemberModalOnEscape({ isEditing, showCreateMember })) {
      closeModal()
    }
  })

  let dialogLabel = t('memberDetails')
  if (showCreateMember) dialogLabel = t('addMember')
  else if (isEditing) dialogLabel = t('editMember')
  else if (shownPerson) dialogLabel = shownPerson.full_name

  const fetchData = useCallback(
    async (id: string) => {
      const token = fetchGuard.begin()
      setLoading(true)
      setError(null)
      try {
        const data = await fetchPerson(id)
        if (!fetchGuard.isCurrent(token)) return
        setPerson(data)
        setPrivateData(
          isAdmin
            ? {
                phone_number: data.phone_number ?? null,
                occupation: data.occupation ?? null,
                current_residence: data.current_residence ?? null
              }
            : null
        )
        setPrivateLoaded(true)
      } catch (err) {
        if (!fetchGuard.isCurrent(token)) return
        setError(
          err instanceof Error && err.message
            ? err.message
            : t('memberLoadError')
        )
      } finally {
        if (fetchGuard.isCurrent(token)) setLoading(false)
      }
    },
    [fetchGuard, isAdmin, t]
  )

  const syncModalState = useEffectEvent((id: string | null) => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null
    fetchGuard.invalidate()

    if (id) {
      timeoutId = setTimeout(() => {
        setIsEditing(false)
        void fetchData(id)
      }, 0)
    } else if (showCreateMember) {
      timeoutId = setTimeout(() => {
        setIsEditing(false)
        setPerson(null)
        setPrivateData(null)
        setError(null)
      }, 0)
    } else {
      timeoutId = setTimeout(() => {
        setPerson(null)
        setPrivateData(null)
        setError(null)
        setIsEditing(false)
      }, 300)
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
    }
  })

  useEffect(() => {
    return syncModalState(memberId)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useEffectEvent (React 19) ổn định, plugin ESLint cũ chưa nhận diện
  }, [memberId, showCreateMember])

  const handleEditSuccess = (savedPersonId: string) => {
    setIsEditing(false)
    setPerson(null)
    setPrivateData(null)
    void fetchData(savedPersonId)
    router.refresh()
  }

  const handleCreateSuccess = (savedPersonId: string) => {
    setShowCreateMember(false)
    setMemberModalId(savedPersonId)
    setTimeout(() => {
      router.refresh()
    }, 100)
  }

  const formInitialData = shownPerson
    ? { ...shownPerson, ...(privateData ?? {}) }
    : undefined

  return (
    <AnimatePresence>
      {isOpen && (
        <m.dialog
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          ref={dialogRef}
          aria-label={dialogLabel}
          className='items-center justify-center outline-none open:flex sm:p-6'>
          <div className='absolute inset-0 bg-scrim/60' aria-hidden='true' />
          {!isEditing && !showCreateMember && (
            <button
              type='button'
              aria-label={t('close')}
              className='absolute inset-0 cursor-pointer bg-transparent'
              onClick={closeModal}
            />
          )}

          <m.div
            initial={{ scale: 0.98, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.98, opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className='relative flex h-full w-full max-w-4xl flex-col overflow-hidden bg-raised shadow-md [--vui-focus-gap:var(--vui-color-bg-raised)] sm:h-[90dvh] sm:rounded-lg'>
            <ModalHeaderActions
              isEditing={isEditing}
              canEdit={canEdit}
              person={shownPerson}
              onBack={() => setIsEditing(false)}
              onStartEdit={() => setIsEditing(true)}
              onStartTreeKinship={isTreeOrMindmap ? startKinship : undefined}
              onClose={closeModal}
            />

            <ModalBody
              loading={loading}
              error={error}
              isEditing={isEditing}
              showCreateMember={showCreateMember}
              person={shownPerson}
              privateData={privateData}
              privateLoaded={privateLoaded}
              formInitialData={formInitialData}
              isAdmin={isAdmin}
              canEdit={canEdit}
              onClose={closeModal}
              onEditSuccess={handleEditSuccess}
              onCreateSuccess={handleCreateSuccess}
              onEditCancel={() => setIsEditing(false)}
            />
          </m.div>
        </m.dialog>
      )}
    </AnimatePresence>
  )
}
