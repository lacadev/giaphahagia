'use client'

import { __ } from '@wordpress/i18n'
import { ChevronLeft, ChevronRight, Plus, Upload, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import config from '@/app/config'
import GalleryAlbumGridAndViewer from '@/components/GalleryAlbumGridAndViewer'
import { EmptyState } from '@/components/ui/empty-state'
import type { GalleryAlbumApiItem } from '@/lib/api/endpoints'
import { useI18n } from '@/lib/i18n/useI18n'
import { Person } from '@/types'

import UploadModal from './modal/UploadModal'
import PersonSelector from './PersonSelector'

export default function GalleryClient({
  items: pageAlbums,
  page,
  pageCount,
  total,
  isAdmin,
  persons,
  memberId,
  categories = [],
  years = [],
  activeCategory = '',
  activeYear = null,
  activeMonth = null
}: {
  items: GalleryAlbumApiItem[]
  page: number
  pageCount: number
  total: number
  isAdmin: boolean
  persons: Person[]
  memberId: string | null
  photoId: string | null
  categories?: string[]
  years?: number[]
  activeCategory?: string
  activeYear?: number | null
  activeMonth?: number | null
}) {
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set())
  const albums = pageAlbums.filter((a) => !deletedIds.has(a.id))
  const [isModalOpen, setIsModalOpen] = useState(false)
  const router = useRouter()
  const { t } = useI18n()
  const member = memberId ? persons.find((p) => p.id === memberId) : undefined

  const buildFilterHref = (overrides: {
    page?: number
    member?: string | null
    category?: string
    year?: number | null
    month?: number | null
  }) => {
    const sp = new URLSearchParams()
    const nextMember =
      overrides.member !== undefined ? overrides.member : memberId
    const nextCat =
      overrides.category !== undefined ? overrides.category : activeCategory
    const nextYear = overrides.year !== undefined ? overrides.year : activeYear
    const nextMonth =
      overrides.month !== undefined ? overrides.month : activeMonth
    const nextPage = overrides.page ?? 1
    if (nextMember) sp.set('member', nextMember)
    if (nextCat) sp.set('category', nextCat)
    if (nextYear) sp.set('year', String(nextYear))
    if (nextMonth) sp.set('month', String(nextMonth))
    if (nextPage > 1) sp.set('page', String(nextPage))
    const qs = sp.toString()
    return qs ? `/dashboard/gallery?${qs}` : '/dashboard/gallery'
  }

  const handleUploadSuccess = () => {
    setIsModalOpen(false)
    router.refresh()
  }

  const handleAlbumDeleted = (albumId: string) => {
    setDeletedIds((prev) => new Set(prev).add(albumId))
    router.refresh()
  }

  return (
    <>
      <div className='mb-6 flex flex-col items-stretch justify-between gap-4 sm:mb-8 sm:flex-row sm:items-center'>
        <div>
          <h1 className='font-display text-title font-semibold text-ink'>
            {t('galleryTitle')}
          </h1>
          <p className='mt-2 text-sm text-ink-muted'>
            {t('galleryDescription')}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-3'>
          {persons.length > 0 && (
            <PersonSelector
              persons={persons}
              selectedId={memberId}
              showAllOption
              label={t('galleryFilterMember')}
              allOptionLabel={t('galleryAllMembers')}
              allOptionIcon={Users}
              onSelect={(id) =>
                router.push(buildFilterHref({ member: id, page: 1 }))
              }
              className='w-full sm:w-64'
            />
          )}

          {isAdmin ? (
            <button
              type='button'
              onClick={() => setIsModalOpen(true)}
              className='vui-btn'
              data-variant='primary'>
              <Plus className='size-4' aria-hidden='true' />
              <span>{t('addImage')}</span>
            </button>
          ) : (
            <a
              href={`${config.homeUrl.replace(/\/+$/, '')}/thu-vien-anh/`}
              className='vui-btn'
              data-variant='secondary'>
              <Upload className='size-4' aria-hidden='true' />
              <span>{__('Gửi ảnh đóng góp', 'laca')}</span>
            </a>
          )}
        </div>
      </div>

      {(categories.length > 0 || years.length > 0) && (
        <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <button
              type='button'
              onClick={() =>
                router.push(buildFilterHref({ category: '', page: 1 }))
              }
              aria-pressed={activeCategory === ''}
              className='vui-btn'
              data-variant={activeCategory === '' ? 'primary' : 'secondary'}
              data-size='sm'>
              {__('Tất cả', 'laca')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type='button'
                onClick={() =>
                  router.push(buildFilterHref({ category: cat, page: 1 }))
                }
                aria-pressed={activeCategory === cat}
                className='vui-btn'
                data-variant={activeCategory === cat ? 'primary' : 'secondary'}
                data-size='sm'>
                {cat}
              </button>
            ))}
          </div>

          {years.length > 0 && (
            <div className='flex flex-wrap items-center gap-2'>
              <div className='vui-select-wrap'>
                <select
                  aria-label={__('Lọc theo năm', 'laca')}
                  value={activeYear ?? ''}
                  onChange={(e) =>
                    router.push(
                      buildFilterHref({
                        year: e.target.value ? Number(e.target.value) : null,
                        month: e.target.value ? activeMonth : null,
                        page: 1
                      })
                    )
                  }
                  className='vui-select text-sm'>
                  <option value=''>{__('Mọi năm', 'laca')}</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              {activeYear && (
                <div className='vui-select-wrap'>
                  <select
                    aria-label={__('Lọc theo tháng', 'laca')}
                    value={activeMonth ?? ''}
                    onChange={(e) =>
                      router.push(
                        buildFilterHref({
                          month: e.target.value ? Number(e.target.value) : null,
                          page: 1
                        })
                      )
                    }
                    className='vui-select text-sm'>
                    <option value=''>{__('Cả năm', 'laca')}</option>
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                      (m) => (
                        <option key={m} value={m}>
                          {`${__('Tháng', 'laca')} ${m}`}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {albums.length === 0 ? (
        <div role='status' className='vui-card'>
          <EmptyState
            headingLevel={2}
            title={
              memberId
                ? t('galleryFilterEmpty', { name: member?.full_name ?? '' })
                : __('Chưa có album ảnh nào phù hợp bộ lọc.', 'laca')
            }
          />
        </div>
      ) : (
        <GalleryAlbumGridAndViewer
          albums={albums}
          isAdmin={isAdmin}
          onAlbumDeleted={handleAlbumDeleted}
        />
      )}

      {pageCount > 1 && (
        <nav
          aria-label={t('galleryPagination')}
          className='mt-10 flex items-center justify-center gap-3'>
          {page > 1 ? (
            <Link
              href={buildFilterHref({ page: page - 1 })}
              className='vui-btn'
              data-variant='secondary'
              data-icon
              aria-label={t('previousPage')}
              title={t('previousPage')}>
              <ChevronLeft className='size-4' aria-hidden='true' />
            </Link>
          ) : (
            <span
              aria-hidden='true'
              aria-disabled='true'
              className='vui-btn pointer-events-none'
              data-variant='secondary'
              data-icon>
              <ChevronLeft className='size-4' aria-hidden='true' />
            </span>
          )}
          <span className='text-sm text-ink-muted'>
            {t('galleryPageStatus', { page, pageCount, total })}
          </span>
          {page < pageCount ? (
            <Link
              href={buildFilterHref({ page: page + 1 })}
              className='vui-btn'
              data-variant='secondary'
              data-icon
              aria-label={t('nextPage')}
              title={t('nextPage')}>
              <ChevronRight className='size-4' aria-hidden='true' />
            </Link>
          ) : (
            <span
              aria-hidden='true'
              aria-disabled='true'
              className='vui-btn pointer-events-none'
              data-variant='secondary'
              data-icon>
              <ChevronRight className='size-4' aria-hidden='true' />
            </span>
          )}
        </nav>
      )}

      <UploadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleUploadSuccess}
        initialData={null}
        persons={persons}
      />
    </>
  )
}
