'use client'

import { __ } from '@wordpress/i18n'
import { AnimatePresence, m } from 'framer-motion'
import {
  Award,
  BookMarked,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  GitBranch,
  History,
  Home,
  Info,
  MapPin,
  Menu,
  UserCircle,
  UserPlus
} from 'lucide-react'
import Link from 'next/link'

import config from '@/app/config'
import {
  ADMIN_LINKS,
  MENU_LINKS,
  SEARCH_LINKS
} from '@/components/dashboardLinks'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { usePopupMenu } from '@/hooks/usePopupMenu'
import { getAppConfig } from '@/lib/config'
import { useI18n } from '@/lib/i18n/useI18n'

import LogoutButton from './LogoutButton'
import { useUser } from './UserProvider'

export default function HeaderMenu() {
  const { user, isGuest, isAdmin, canReviewSubmissions, pendingCounts } =
    useUser()
  const { t } = useI18n()
  const appConfig = getAppConfig()
  const userEmail = user?.email
  const navLinks = isGuest ? SEARCH_LINKS : MENU_LINKS
  const pendingTotal = pendingCounts?.total ?? 0
  const {
    isOpen,
    close,
    toggle,
    containerRef,
    buttonRef,
    menuId,
    buttonProps
  } = usePopupMenu()

  return (
    <div className='relative' ref={containerRef}>
      <button
        type='button'
        ref={buttonRef}
        {...buttonProps}
        aria-label={isGuest ? t('guestMenuLabel') : t('account')}
        onClick={toggle}
        className={isGuest ? 'vui-btn' : 'vui-btn px-1.5'}
        data-variant='quiet'
        data-icon={isGuest ? '' : undefined}>
        {isGuest ? (
          <Menu className='size-5' aria-hidden='true' />
        ) : (
          <>
            <span className='vui-avatar' data-size='sm' aria-hidden='true'>
              {userEmail ? (
                userEmail.charAt(0).toUpperCase()
              ) : (
                <UserCircle className='size-5' aria-hidden='true' />
              )}
            </span>
            <ChevronDown
              aria-hidden='true'
              className={`size-4 text-ink-muted transition-transform duration-300 ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            id={menuId}
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className='vui-menu absolute right-0 z-50 mt-2 max-h-[calc(100dvh-5rem)] w-64 overflow-y-auto'>
            {!isGuest && (
              <div className='border-b border-line px-3 py-3'>
                <p className='mb-0.5 text-sm font-medium text-ink-muted'>
                  {t('account')}
                </p>
                <p className='truncate text-sm font-medium text-ink'>
                  {userEmail}
                </p>
              </div>
            )}
            {/* Phones: the header has no room for this */}
            <div className='flex items-center gap-2 border-b border-line px-3 py-3 sm:hidden'>
              <ThemeToggle
                data-size={undefined}
                toDarkLabel={t('themeToDark')}
                toLightLabel={t('themeToLight')}
              />
            </div>
            <div className='pt-1'>
              {navLinks.map(({ href, icon: Icon, labelKey }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={close}
                  className='vui-menu-item'>
                  <Icon className='size-4' aria-hidden='true' />
                  {t(labelKey)}
                </Link>
              ))}
              <Link
                href='/dashboard/tu-lieu'
                onClick={close}
                className='vui-menu-item'>
                <BookMarked className='size-4' aria-hidden='true' />
                {__('Tư liệu gốc', 'laca')}
              </Link>
              <Link
                href='/dashboard/con-thieu'
                onClick={close}
                className='vui-menu-item'>
                <ClipboardList className='size-4' aria-hidden='true' />
                {__('Thông tin còn thiếu', 'laca')}
              </Link>
              <Link
                href='/dashboard/mung-tho'
                onClick={close}
                className='vui-menu-item'>
                <Award className='size-4' aria-hidden='true' />
                {__('Mừng thọ', 'laca')}
              </Link>
              <Link
                href='/dashboard/mo-phan'
                onClick={close}
                className='vui-menu-item'>
                <MapPin className='size-4' aria-hidden='true' />
                {__('Mộ phần', 'laca')}
              </Link>
              <Link
                href='/dashboard/dong-gop'
                onClick={close}
                className='vui-menu-item'>
                <UserPlus className='size-4' aria-hidden='true' />
                {__('Đóng góp thành viên', 'laca')}
              </Link>

              {canReviewSubmissions && !isAdmin && (
                <>
                  <p className='vui-menu-label'>{__('Quản lý chi', 'laca')}</p>
                  <Link
                    href='/dashboard/cho-duyet'
                    onClick={close}
                    className='vui-menu-item justify-between'>
                    <span className='inline-flex items-center gap-2'>
                      <ClipboardCheck className='size-4' aria-hidden='true' />
                      {__('Chờ duyệt', 'laca')}
                    </span>
                    {pendingTotal > 0 && (
                      <span className='gp-badge gp-badge--warn'>
                        {pendingTotal}
                      </span>
                    )}
                  </Link>
                </>
              )}

              {isAdmin && (
                <>
                  <p className='vui-menu-label'>{t('admin')}</p>
                  <Link
                    href='/dashboard/cho-duyet'
                    onClick={close}
                    className='vui-menu-item justify-between'>
                    <span className='inline-flex items-center gap-2'>
                      <ClipboardCheck className='size-4' aria-hidden='true' />
                      {__('Chờ duyệt', 'laca')}
                    </span>
                    {pendingTotal > 0 && (
                      <span className='gp-badge gp-badge--warn'>
                        {pendingTotal}
                      </span>
                    )}
                  </Link>
                  <Link
                    href='/dashboard/chi-ho'
                    onClick={close}
                    className='vui-menu-item'>
                    <GitBranch className='size-4' aria-hidden='true' />
                    {__('Chi họ', 'laca')}
                  </Link>
                  <Link
                    href='/dashboard/lich-su'
                    onClick={close}
                    className='vui-menu-item'>
                    <History className='size-4' aria-hidden='true' />
                    {__('Lịch sử thay đổi', 'laca')}
                  </Link>
                  {ADMIN_LINKS.map(({ href, icon: Icon, labelKey }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={close}
                      className='vui-menu-item'>
                      <Icon className='size-4' aria-hidden='true' />
                      {t(labelKey)}
                    </Link>
                  ))}
                </>
              )}

              <div className='vui-menu-separator' />
              <a
                href={config.homeUrl}
                onClick={close}
                className='vui-menu-item'>
                <Home className='size-4' aria-hidden='true' />
                {t('backToSiteHome')}
              </a>
              <Link href='/about' onClick={close} className='vui-menu-item'>
                <Info className='size-4' aria-hidden='true' />
                {t('about')}
              </Link>
              {isGuest && appConfig.registerUrl && (
                <a
                  href={appConfig.registerUrl}
                  onClick={close}
                  className='vui-menu-item'>
                  <UserPlus className='size-4' aria-hidden='true' />
                  {t('guestRegister')}
                </a>
              )}
              {!isGuest && <LogoutButton />}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
