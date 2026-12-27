import type { ReactNode } from 'react'

import { OfflineBanner } from '@/components/AppA11yAndOfflineBar'
import DashboardHeader from '@/components/DashboardHeader'
import Footer from '@/components/Footer'
import MobileBottomNav from '@/components/MobileBottomNav'
import { PublicStatusBanner } from '@/components/PendingLockedScreen'

export default function DashboardLayout({
  children,
  routeKey,
  statusBanner = null
}: {
  children: ReactNode
  routeKey: string
  statusBanner?: 'pending' | 'locked' | null
}) {
  return (
    <div className='flex min-h-screen flex-col bg-canvas pb-[calc(4rem+env(safe-area-inset-bottom))] font-sans text-ink md:pb-0 print:bg-transparent print:pb-0'>
      <DashboardHeader />
      <OfflineBanner />
      {statusBanner && <PublicStatusBanner status={statusBanner} />}
      <div key={routeKey} className='page-enter flex w-full flex-1 flex-col'>
        {children}
      </div>
      <Footer className='mt-auto border-t border-line bg-raised' />
      <MobileBottomNav />
    </div>
  )
}
