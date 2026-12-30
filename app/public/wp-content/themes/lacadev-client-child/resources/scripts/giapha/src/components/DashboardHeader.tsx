'use client'

import { __ } from '@wordpress/i18n'
import { Home, LogIn, UserPlus } from 'lucide-react'
import Link from 'next/link'

import config from '@/app/config'
import AdminNotificationBell from '@/components/AdminNotificationBell'
import { AppA11yControl } from '@/components/AppA11yAndOfflineBar'
import GlobalMemberSearch from '@/components/GlobalMemberSearch'
import HeaderMenu from '@/components/HeaderMenu'
import SealMark from '@/components/motifs/SealMark'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { useUser } from '@/components/UserProvider'
import { buildLoginUrl } from '@/lib/config'
import { useI18n } from '@/lib/i18n/useI18n'
import { usePathname, useSearchParams } from '@/shims/next/navigation'

export default function DashboardHeader() {
  const { t } = useI18n()
  const { isGuest, isEditor } = useUser()
  // Đăng ký theo dõi đường dẫn để redirect_to luôn khớp URL hiện tại khi khách bấm Đăng nhập.
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentHref =
    typeof window !== 'undefined' && (pathname || searchParams)
      ? window.location.href
      : undefined
  const loginHref = buildLoginUrl(currentHref)

  return (
    <header className='sticky top-0 z-30 border-b border-line bg-raised print:hidden'>
      <div className='mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6 lg:px-8'>
        <div className='flex min-w-0 items-center gap-2 sm:gap-3'>
          <a
            href={config.homeUrl}
            className='gp-focus inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold text-primary transition-colors hover:bg-fill sm:px-3'
            aria-label={t('siteHome')}
            title={t('siteHome')}>
            <Home className='size-[18px] shrink-0' aria-hidden='true' />
            <span className='hidden sm:inline'>{t('siteHome')}</span>
          </a>
          <span
            className='h-6 shrink-0 border-l border-line'
            aria-hidden='true'
          />
          <Link
            href='/dashboard'
            aria-label={config.siteName}
            title={config.siteName}
            className='gp-focus group flex min-w-0 items-center gap-2.5 rounded-lg py-1'>
            <SealMark size={34} className='shrink-0' />
            <span className='hidden truncate font-display text-xl font-bold text-ink transition-colors group-hover:text-primary sm:inline'>
              {config.siteName}
            </span>
          </Link>
        </div>
        <div className='flex shrink-0 items-center gap-1.5 sm:gap-2.5'>
          <AdminNotificationBell />
          <GlobalMemberSearch />
          <AppA11yControl />
          <div className='hidden items-center sm:flex'>
            <ThemeToggle
              data-size={undefined}
              toDarkLabel={t('themeToDark')}
              toLightLabel={t('themeToLight')}
            />
          </div>
          {!isEditor && (
            <Link
              href='/dashboard/dong-gop'
              className='vui-btn hidden shrink-0 md:inline-flex'
              data-variant='secondary'
              data-size='sm'>
              <UserPlus className='size-4' aria-hidden='true' />
              <span>{__('Đóng góp thành viên', 'laca')}</span>
            </Link>
          )}
          {isGuest && (
            <a
              href={loginHref}
              className='vui-btn shrink-0'
              data-variant='primary'
              data-size='sm'>
              <LogIn className='size-4' aria-hidden='true' />
              <span className='hidden sm:inline'>{t('guestLogin')}</span>
            </a>
          )}
          <HeaderMenu />
        </div>
      </div>
    </header>
  )
}
