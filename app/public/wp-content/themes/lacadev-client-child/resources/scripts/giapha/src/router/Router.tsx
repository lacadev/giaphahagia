import { lazy, Suspense, type ReactNode } from 'react'

import DashboardLayout from '@/components/DashboardLayout'
import ErrorBoundary from '@/components/ErrorBoundary'
import LoadingComponent from '@/components/LoadingComponent'
import PendingLockedScreen from '@/components/PendingLockedScreen'
import RequireCap from '@/components/RequireCap'
import { useUser } from '@/components/UserProvider'
import { useI18n } from '@/lib/i18n/useI18n'
import { usePathname } from '@/shims/next/navigation'

const AboutPage = lazy(() => import('@/pages/AboutPage'))
const AuditLogPage = lazy(() => import('@/pages/AuditLogPage'))
const BranchesPage = lazy(() => import('@/pages/BranchesPage'))
const CompletenessPage = lazy(() => import('@/pages/CompletenessPage'))
const ContributeMemberPage = lazy(() => import('@/pages/ContributeMemberPage'))
const DashboardHomePage = lazy(() => import('@/pages/DashboardHomePage'))
const DataPage = lazy(() => import('@/pages/DataPage'))
const DocumentsPage = lazy(() => import('@/pages/DocumentsPage'))
const DocumentViewerPage = lazy(() => import('@/pages/DocumentViewerPage'))
const EventsPage = lazy(() => import('@/pages/EventsPage'))
const FamilyPage = lazy(() => import('@/pages/FamilyPage'))
const GalleryPage = lazy(() => import('@/pages/GalleryPage'))
const GravesPage = lazy(() => import('@/pages/GravesPage'))
const KinshipPage = lazy(() => import('@/pages/KinshipPage'))
const LineageBookPage = lazy(() => import('@/pages/LineageBookPage'))
const LineagePage = lazy(() => import('@/pages/LineagePage'))
const LineagePrintPage = lazy(() => import('@/pages/LineagePrintPage'))
const LongevityPage = lazy(() => import('@/pages/LongevityPage'))
const MemberDetailPage = lazy(() => import('@/pages/MemberDetailPage'))
const MemberEditPage = lazy(() => import('@/pages/MemberEditPage'))
const MemberNewPage = lazy(() => import('@/pages/MemberNewPage'))
const MembersPage = lazy(() => import('@/pages/MembersPage'))
const ModerationPage = lazy(() => import('@/pages/ModerationPage'))
const StatsPage = lazy(() => import('@/pages/StatsPage'))
const UsersPage = lazy(() => import('@/pages/UsersPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

function matchDashboardContent(pathname: string): ReactNode {
  if (pathname === '/dashboard') {
    return <DashboardHomePage />
  }
  if (pathname === '/dashboard/members') {
    return <MembersPage />
  }
  if (pathname === '/dashboard/members/new') {
    return (
      <RequireCap cap='edit'>
        <MemberNewPage />
      </RequireCap>
    )
  }

  const editMatch = /^\/dashboard\/members\/([^/]+)\/edit$/.exec(pathname)
  if (editMatch) {
    const targetId = decodeURIComponent(editMatch[1])
    return (
      <RequireCap cap='edit_person' personId={targetId}>
        <MemberEditPage id={targetId} />
      </RequireCap>
    )
  }

  const detailMatch = /^\/dashboard\/members\/([^/]+)$/.exec(pathname)
  if (detailMatch) {
    return <MemberDetailPage id={decodeURIComponent(detailMatch[1])} />
  }

  if (pathname === '/dashboard/family') {
    return <FamilyPage />
  }
  if (pathname === '/dashboard/kinship') {
    return <KinshipPage />
  }
  if (pathname === '/dashboard/stats') {
    return <StatsPage />
  }
  if (pathname === '/dashboard/events') {
    return <EventsPage />
  }
  if (pathname === '/dashboard/gallery') {
    return <GalleryPage />
  }
  if (pathname === '/dashboard/lineage') {
    return (
      <RequireCap cap='manage'>
        <LineagePage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/lineage/book') {
    return <LineageBookPage />
  }
  if (pathname === '/dashboard/lineage/print') {
    return <LineagePrintPage />
  }
  if (pathname === '/dashboard/users') {
    return (
      <RequireCap cap='manage'>
        <UsersPage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/data') {
    return (
      <RequireCap cap='manage'>
        <DataPage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/cho-duyet') {
    return (
      <RequireCap cap='review'>
        <ModerationPage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/lich-su') {
    return (
      <RequireCap cap='manage'>
        <AuditLogPage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/chi-ho') {
    return (
      <RequireCap cap='manage'>
        <BranchesPage />
      </RequireCap>
    )
  }
  if (pathname === '/dashboard/tu-lieu') {
    return <DocumentsPage />
  }
  const docMatch = /^\/dashboard\/tu-lieu\/([^/]+)$/.exec(pathname)
  if (docMatch) {
    return <DocumentViewerPage id={decodeURIComponent(docMatch[1])} />
  }
  if (pathname === '/dashboard/con-thieu') {
    return <CompletenessPage />
  }
  if (pathname === '/dashboard/mung-tho') {
    return <LongevityPage />
  }
  if (pathname === '/dashboard/dong-gop') {
    return <ContributeMemberPage />
  }
  if (pathname === '/dashboard/mo-phan') {
    return <GravesPage />
  }

  return <NotFoundPage />
}

export default function Router() {
  const pathname = usePathname()
  const { loading, error, isActive, isGuest, canView, status, refresh } =
    useUser()
  const { t } = useI18n()

  if (loading) {
    return (
      <div className='flex min-h-screen flex-col bg-canvas font-sans text-ink'>
        <LoadingComponent />
      </div>
    )
  }

  if (error) {
    return (
      <div className='flex min-h-screen flex-col bg-canvas font-sans text-ink'>
        <main className='flex flex-1 flex-col items-center justify-center p-4'>
          <div className='vui-card w-full max-w-md p-8 text-center'>
            <h1 className='mb-2 font-display text-xl font-semibold text-ink'>
              {t('pageErrorTitle')}
            </h1>
            <p className='text-sm text-ink-muted'>{error}</p>
            <div className='mt-6'>
              <button
                type='button'
                onClick={() => void refresh()}
                className='vui-btn'
                data-variant='primary'>
                {t('tryAgain')}
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!canView) {
    return (
      <PendingLockedScreen
        status={status === 'locked' ? 'locked' : 'pending'}
      />
    )
  }

  const statusBanner =
    !isActive && !isGuest ? (status === 'locked' ? 'locked' : 'pending') : null

  if (pathname === '/about') {
    return (
      <ErrorBoundary resetKey={pathname}>
        <Suspense
          fallback={
            <div className='flex min-h-screen flex-col bg-canvas font-sans text-ink'>
              <LoadingComponent />
            </div>
          }>
          <AboutPage />
        </Suspense>
      </ErrorBoundary>
    )
  }

  return (
    <DashboardLayout routeKey={pathname} statusBanner={statusBanner}>
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<LoadingComponent />}>
          {matchDashboardContent(pathname)}
        </Suspense>
      </ErrorBoundary>
    </DashboardLayout>
  )
}
