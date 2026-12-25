import { __ } from '@wordpress/i18n'
import Link from 'next/link'

import config from '@/app/config'
import Footer from '@/components/Footer'
import LogoutButton from '@/components/LogoutButton'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { useI18n } from '@/lib/i18n/useI18n'
import type { AccountStatusType } from '@/types'

export function PublicStatusBanner({
  status
}: {
  status: Exclude<AccountStatusType, 'active'>
}) {
  const { t } = useI18n()
  const isLocked = status === 'locked'
  return (
    <div
      role='status'
      className={`border-b border-line px-4 py-2 text-center text-sm font-medium print:hidden ${
        isLocked ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-ink'
      }`}>
      <div className='mx-auto max-w-7xl'>
        {isLocked ? t('lockedPublicBanner') : t('pendingPublicBanner')}
      </div>
    </div>
  )
}

export default function PendingLockedScreen({
  status
}: {
  status: Exclude<AccountStatusType, 'active'>
}) {
  const { t } = useI18n()
  const isLocked = status === 'locked'

  return (
    <div className='flex min-h-screen flex-col bg-canvas font-sans text-ink'>
      <header className='sticky top-0 z-30 border-b border-line bg-raised'>
        <div className='mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8'>
          <div className='flex items-center gap-4'>
            <Link href='/' className='group flex items-center gap-2'>
              <span className='font-display text-xl font-semibold text-ink transition-colors group-hover:text-primary sm:text-2xl'>
                {config.siteName}
              </span>
            </Link>
          </div>
          <div className='flex items-center gap-3'>
            <ThemeToggle
              data-size={undefined}
              toDarkLabel={t('themeToDark')}
              toLightLabel={t('themeToLight')}
            />
            <div className='w-32'>
              <LogoutButton />
            </div>
          </div>
        </div>
      </header>
      <main className='flex flex-1 flex-col items-center justify-center p-4'>
        <div className='vui-card w-full max-w-md p-8 text-center'>
          <div
            className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${
              isLocked
                ? 'bg-danger-soft text-danger'
                : 'bg-accent-soft text-accent'
            }`}>
            <svg
              aria-hidden='true'
              className='size-8'
              fill='none'
              stroke='currentColor'
              viewBox='0 0 24 24'>
              <path
                strokeLinecap='round'
                strokeLinejoin='round'
                strokeWidth={2}
                d='M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z'
              />
            </svg>
          </div>
          <h1 className='mb-2 font-display text-title font-semibold text-ink'>
            {isLocked ? __('Tài khoản đã bị khoá', 'laca') : t('pendingTitle')}
          </h1>
          <p className='text-sm text-ink-muted'>
            {isLocked
              ? __(
                  'Tài khoản của bạn hiện đang bị khoá bởi quản trị viên.',
                  'laca'
                )
              : t('pendingDescription')}
          </p>
          <p className='mt-4 text-sm text-ink-muted italic'>
            {isLocked
              ? __(
                  'Nếu cho rằng đây là nhầm lẫn, vui lòng liên hệ quản trị viên dòng họ.',
                  'laca'
                )
              : t('pendingNote')}
          </p>
        </div>
      </main>
      <Footer className='mt-auto border-t border-line bg-raised' />
    </div>
  )
}
