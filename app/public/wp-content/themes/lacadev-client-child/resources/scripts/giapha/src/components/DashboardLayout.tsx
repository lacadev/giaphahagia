import type { ReactNode } from 'react'

import { OfflineBanner } from '@/components/AppA11yAndOfflineBar'
import DashboardHeader from '@/components/DashboardHeader'
import Footer from '@/components/Footer'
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
    <div className='flex min-h-screen flex-col bg-canvas font-sans text-ink print:bg-transparent'>
      <DashboardHeader />
      <OfflineBanner />
      {statusBanner && <PublicStatusBanner status={statusBanner} />}
      <div key={routeKey} className='page-enter flex w-full flex-1 flex-col'>
        {children}
      </div>
      <Footer className='mt-auto border-t border-line bg-raised' />
    </div>
  )
}
