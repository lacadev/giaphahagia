import { ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { type ReactNode, useEffect } from 'react'

import { useUser } from '@/components/UserProvider'
import { buildLoginUrl } from '@/lib/config'
import { useI18n } from '@/lib/i18n/useI18n'

export default function RequireCap({
  cap,
  children
}: {
  cap: 'edit' | 'manage'
  children: ReactNode
}) {
  const { isGuest, isEditor, isAdmin } = useUser()
  const { t } = useI18n()
  const allowed = cap === 'manage' ? isAdmin : isEditor

  useEffect(() => {
    if (isGuest && typeof window !== 'undefined') {
      window.location.href = buildLoginUrl(window.location.href)
    }
  }, [isGuest])

  if (isGuest) {
    return (
      <main className='flex flex-1 flex-col items-center justify-center p-4'>
        <div className='vui-card w-full max-w-md p-8 text-center'>
          <p className='text-sm text-ink-muted'>{t('redirectingToLogin')}</p>
        </div>
      </main>
    )
  }

  if (!allowed) {
    return (
      <main className='flex flex-1 flex-col items-center justify-center p-4'>
        <div className='vui-card w-full max-w-md p-8 text-center'>
          <div className='mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger'>
            <ShieldAlert className='size-7' aria-hidden='true' />
          </div>
          <h1 className='mb-2 font-display text-xl font-semibold text-ink'>
            {t('accessDenied')}
          </h1>
          <div className='mt-6'>
            <Link
              href='/dashboard'
              className='vui-btn'
              data-variant='secondary'>
              {t('dashboard')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  return <>{children}</>
}
