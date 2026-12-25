import { useCallback, useEffect, useRef, useState } from 'react'

import AdminUserList from '@/components/AdminUserList'
import LoadingComponent from '@/components/LoadingComponent'
import { buttonProps } from '@/components/ui/vui'
import { useUser } from '@/components/UserProvider'
import { fetchUsers } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { registerRefreshHandler } from '@/router/history'
import type { AdminUserData } from '@/types'
import { createLatestGuard } from '@/utils/latestOnly'

export default function UsersPage() {
  const { t } = useI18n()
  const { user } = useUser()
  const [users, setUsers] = useState<AdminUserData[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latestRef = useRef(createLatestGuard())

  const load = useCallback(async () => {
    const token = latestRef.current.begin()
    setLoading(true)
    setError(null)
    try {
      const res = await fetchUsers()
      if (!latestRef.current.isCurrent(token)) return
      setUsers(res.users as AdminUserData[])
      setLoaded(true)
    } catch (err) {
      if (!latestRef.current.isCurrent(token)) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (latestRef.current.isCurrent(token)) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void load()
    const guard = latestRef.current
    return () => {
      guard.invalidate()
    }
  }, [load])

  useEffect(() => registerRefreshHandler(load), [load])

  if (!loaded && loading) {
    return <LoadingComponent />
  }

  return (
    <main className='flex w-full flex-1 flex-col overflow-auto pt-8'>
      <div className='mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8'>
        <div className='mb-8 flex flex-col items-start justify-between sm:flex-row sm:items-center'>
          <div>
            <h1 className='font-display text-title font-semibold text-ink'>
              {t('manageUsers')}
            </h1>
            <p className='mt-2 text-sm text-ink-muted'>
              {t('manageUsersDescription')}
            </p>
          </div>
        </div>
        {error ? (
          <div role='alert' className='vui-alert' data-tone='danger'>
            <p className='vui-alert-text'>{t('manageUsersLoadError')}</p>
            <div className='vui-alert-actions'>
              <button
                type='button'
                onClick={() => void load()}
                {...buttonProps({ variant: 'secondary', size: 'sm' })}>
                {t('tryAgain')}
              </button>
            </div>
          </div>
        ) : (
          <AdminUserList initialUsers={users} currentUserId={user?.id ?? ''} />
        )}
      </div>
    </main>
  )
}
