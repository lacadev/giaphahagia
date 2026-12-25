import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

import LoadingComponent from '@/components/LoadingComponent'
import MemberForm from '@/components/MemberForm'
import { buttonProps } from '@/components/ui/vui'
import { useUser } from '@/components/UserProvider'
import { AvatarUrlProvider } from '@/context/AvatarUrlContext'
import { ApiError } from '@/lib/api/client'
import { fetchPerson } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import NotFoundPage from '@/pages/NotFoundPage'
import type { Person } from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'
import { isUuid } from '@/utils/uuid'

interface MemberEditPageProps {
  id: string
}

export default function MemberEditPage({ id }: MemberEditPageProps) {
  const { t } = useI18n()
  const { isAdmin, isEditor } = useUser()
  const [person, setPerson] = useState<Person | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFoundState, setNotFoundState] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latestRef = useRef(createLatestGuard())

  const validId = isUuid(id)

  const load = useCallback(async () => {
    if (!validId || !isEditor) return
    const token = latestRef.current.begin()
    setLoading(true)
    setError(null)
    setNotFoundState(false)
    try {
      const data = await fetchPerson(id)
      if (!latestRef.current.isCurrent(token)) return
      setPerson(data)
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      if (err instanceof ApiError && err.status === 404) {
        setNotFoundState(true)
      } else {
        setError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setLoading(false)
      }
    }
  }, [id, validId, isEditor])

  useEffect(() => {
    void load()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [load])

  if (!validId || notFoundState) {
    return <NotFoundPage />
  }

  if (!isEditor) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-canvas'>
        <div className='text-center'>
          <h1 className='font-display text-title font-semibold text-ink'>
            {t('accessDenied')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>
            {t('noEditMemberPermission')}
          </p>
        </div>
      </div>
    )
  }

  if (loading && !person) {
    return <LoadingComponent />
  }

  if (error && !person) {
    return (
      <div className='mx-auto max-w-md px-4 py-12 text-center'>
        <div className='vui-card p-6'>
          <h1 className='font-display text-lg font-semibold text-ink'>
            {t('pageErrorTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>{error}</p>
          <button
            type='button'
            onClick={() => void load()}
            className='vui-btn mt-4'
            data-variant='primary'>
            {t('tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  if (!person) {
    return <NotFoundPage />
  }

  return (
    <AvatarUrlProvider>
      <div className='flex w-full flex-1 flex-col pb-8'>
        <div className='mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8'>
          <div className='flex items-center gap-3'>
            <Link
              href={`/dashboard/members/${id}`}
              {...buttonProps({ variant: 'quiet', iconOnly: true })}
              className='vui-btn -ml-2'
              title={t('backToMembers')}
              aria-label={t('backToMembers')}>
              <ArrowLeft className='size-5' aria-hidden='true' />
            </Link>
            <h1 className='font-display text-title font-semibold text-ink'>
              {t('editMember')}
            </h1>
          </div>
        </div>

        <main className='mx-auto w-full max-w-3xl flex-1 px-4 py-4 sm:px-6 sm:py-6 lg:px-8'>
          <MemberForm
            initialData={person}
            isEditing={true}
            isAdmin={isAdmin}
            privateLoaded={true}
          />
        </main>
      </div>
    </AvatarUrlProvider>
  )
}
