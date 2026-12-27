'use client'

import { __ } from '@wordpress/i18n'
import { Calendar, List, Network, Search } from 'lucide-react'
import Link from 'next/link'

import { usePathname, useSearchParams } from '@/shims/next/navigation'
import { parseViewMode } from '@/utils/viewMode'

/**
 * Thanh điều hướng dưới cùng trên điện thoại (≤ md) cho người lớn tuổi (GP-10 E.7):
 * 4 nút có chữ rõ ràng: Danh sách, Sơ đồ, Tìm người, Lịch giỗ.
 */
export default function MobileBottomNav() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const view = parseViewMode(searchParams.get('view'))
  const isMembers =
    pathname === '/dashboard' ||
    pathname === '/dashboard/members' ||
    pathname === '/members' ||
    pathname === '/'
  const isList = isMembers && view === 'list'
  const isTree = isMembers && (view === 'tree' || view === 'mindmap')
  const isEvents =
    pathname.startsWith('/dashboard/events') || pathname.startsWith('/events')

  const openSearch = () => {
    window.dispatchEvent(new CustomEvent('gp:open-global-search'))
  }

  return (
    <nav
      aria-label={__('Điều hướng nhanh trên điện thoại', 'laca')}
      data-testid='mobile-bottom-nav'
      className='fixed inset-x-0 bottom-0 z-40 border-t border-line bg-raised/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-sm md:hidden print:hidden'>
      <div className='grid grid-cols-4'>
        <Link
          href='/dashboard/members?view=list'
          aria-current={isList ? 'page' : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-semibold transition-colors ${
            isList ? 'text-primary' : 'text-ink-muted hover:text-ink'
          }`}>
          <List className='size-5' aria-hidden='true' />
          <span>{__('Danh sách', 'laca')}</span>
        </Link>

        <Link
          href='/dashboard/members?view=mindmap'
          aria-current={isTree ? 'page' : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-semibold transition-colors ${
            isTree ? 'text-primary' : 'text-ink-muted hover:text-ink'
          }`}>
          <Network className='size-5' aria-hidden='true' />
          <span>{__('Sơ đồ', 'laca')}</span>
        </Link>

        <button
          type='button'
          onClick={openSearch}
          className='flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:text-ink'>
          <Search className='size-5' aria-hidden='true' />
          <span>{__('Tìm người', 'laca')}</span>
        </button>

        <Link
          href='/dashboard/events'
          aria-current={isEvents ? 'page' : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-semibold transition-colors ${
            isEvents ? 'text-primary' : 'text-ink-muted hover:text-ink'
          }`}>
          <Calendar className='size-5' aria-hidden='true' />
          <span>{__('Lịch giỗ', 'laca')}</span>
        </Link>
      </div>
    </nav>
  )
}
