'use client'

import { LogOut } from 'lucide-react'
import { useState } from 'react'

import { getAppConfig } from '@/lib/config'
import { useI18n } from '@/lib/i18n/useI18n'
import { memberSearchCache } from '@/utils/memberSearchCache'
import { clearRecentMembers } from '@/utils/recentMembers'

export default function LogoutButton() {
  const { t } = useI18n()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const handleLogout = () => {
    setIsLoggingOut(true)
    // The next account on this browser must not see this tree's names or SW cache.
    memberSearchCache.clear()
    clearRecentMembers()
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker.controller
    ) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' })
    }
    window.location.assign(getAppConfig().logoutUrl)
  }

  return (
    <button
      type='button'
      onClick={handleLogout}
      disabled={isLoggingOut}
      className='vui-menu-item'>
      <LogOut className='size-4' aria-hidden='true' />
      {isLoggingOut ? t('processing') : t('logout')}
    </button>
  )
}
