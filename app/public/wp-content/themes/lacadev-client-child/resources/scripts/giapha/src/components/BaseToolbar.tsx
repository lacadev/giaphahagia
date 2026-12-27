'use client'

import { __ } from '@wordpress/i18n'
import { AnimatePresence, m } from 'framer-motion'
import { GitMerge, SlidersHorizontal, X } from 'lucide-react'
import Link from 'next/link'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import TreeSearchBox from '@/components/tree/TreeSearchBox'
import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import { disclosureButtonProps } from '@/utils/a11y'

import ExportButton from './ExportButton'

export interface BaseToolbarProps {
  hideDaughtersInLaw: boolean
  setHideDaughtersInLaw: (val: boolean) => void
  hideSonsInLaw: boolean
  setHideSonsInLaw: (val: boolean) => void
  hideDaughters: boolean
  setHideDaughters: (val: boolean) => void
  hideSons: boolean
  setHideSons: (val: boolean) => void
  hideMales: boolean
  setHideMales: (val: boolean) => void
  hideFemales: boolean
  setHideFemales: (val: boolean) => void
  hideExpandButtons?: boolean
  setHideExpandButtons?: (val: boolean) => void
  autoCollapseLevel?: number
  setAutoCollapseLevel?: (val: number) => void
  canEdit?: boolean
  mobileExtraControls?: ReactNode
  children?: ReactNode
}

export default function BaseToolbar({
  hideDaughtersInLaw,
  setHideDaughtersInLaw,
  hideSonsInLaw,
  setHideSonsInLaw,
  hideDaughters,
  setHideDaughters,
  hideSons,
  setHideSons,
  hideMales,
  setHideMales,
  hideFemales,
  setHideFemales,
  hideExpandButtons,
  setHideExpandButtons,
  autoCollapseLevel,
  setAutoCollapseLevel,
  mobileExtraControls,
  children
}: BaseToolbarProps) {
  const { showAvatar, setShowAvatar } = useMemberListView()
  const { persons } = useSnapshot()
  const { t } = useI18n()
  const [showDesktopTools, setShowDesktopTools] = useState(false)
  const [showMobileTools, setShowMobileTools] = useState(false)
  const toolsPanelId = useId()
  const fieldId = useId()
  const mobileFieldId = useId()
  const toolsRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0)

    const handleClickOutside = (event: MouseEvent) => {
      if (
        toolsRef.current &&
        !toolsRef.current.contains(event.target as Node)
      ) {
        setShowDesktopTools(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowDesktopTools(false)
        setShowMobileTools(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  if (!mounted || typeof document === 'undefined') return null

  const searchPortalNode = document.getElementById('tree-toolbar-search-portal')
  const desktopToolsPortalNode = document.getElementById(
    'tree-toolbar-tools-portal'
  )
  const mobileToolsPortalNode = document.getElementById(
    'tree-toolbar-mobile-portal'
  )

  const renderFilterFields = (prefix: string) => (
    <>
      <div className='text-sm font-medium text-ink-muted'>{t('display')}</div>
      <label
        htmlFor={`${prefix}-minimal`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-minimal`}
          type='checkbox'
          checked={!showAvatar}
          onChange={(e) => setShowAvatar(!e.target.checked)}
          className='vui-checkbox'
        />
        {t('minimal')}
      </label>
      {setHideExpandButtons && (
        <label
          htmlFor={`${prefix}-hide-expand`}
          className='vui-check text-sm select-none'>
          <input
            id={`${prefix}-hide-expand`}
            type='checkbox'
            checked={!!hideExpandButtons}
            onChange={(e) => setHideExpandButtons(e.target.checked)}
            className='vui-checkbox'
          />
          {t('hideExpandCollapse')}
        </label>
      )}
      {setAutoCollapseLevel && (
        <label
          htmlFor={`${prefix}-generations`}
          className='flex cursor-pointer items-center justify-between gap-2 text-sm text-ink select-none'>
          <span>{t('generations')}</span>
          <input
            id={`${prefix}-generations`}
            type='number'
            min={0}
            max={99}
            value={autoCollapseLevel ?? 0}
            onChange={(e) => {
              const val = e.target.valueAsNumber
              setAutoCollapseLevel(Number.isFinite(val) ? val : 0)
            }}
            className='vui-input w-16 text-center text-sm'
          />
        </label>
      )}

      <div className='h-px w-full bg-line' aria-hidden='true' />
      <div className='text-sm font-medium text-ink-muted'>{t('filters')}</div>
      <label
        htmlFor={`${prefix}-hide-dil`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-dil`}
          type='checkbox'
          checked={hideDaughtersInLaw}
          onChange={(e) => setHideDaughtersInLaw(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideDaughtersInLaw')}
      </label>
      <label
        htmlFor={`${prefix}-hide-sil`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-sil`}
          type='checkbox'
          checked={hideSonsInLaw}
          onChange={(e) => setHideSonsInLaw(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideSonsInLaw')}
      </label>
      <label
        htmlFor={`${prefix}-hide-daughters`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-daughters`}
          type='checkbox'
          checked={hideDaughters}
          onChange={(e) => setHideDaughters(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideDaughters')}
      </label>
      <label
        htmlFor={`${prefix}-hide-sons`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-sons`}
          type='checkbox'
          checked={hideSons}
          onChange={(e) => setHideSons(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideSons')}
      </label>
      <label
        htmlFor={`${prefix}-hide-males`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-males`}
          type='checkbox'
          checked={hideMales}
          onChange={(e) => setHideMales(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideMales')}
      </label>
      <label
        htmlFor={`${prefix}-hide-females`}
        className='vui-check text-sm select-none'>
        <input
          id={`${prefix}-hide-females`}
          type='checkbox'
          checked={hideFemales}
          onChange={(e) => setHideFemales(e.target.checked)}
          className='vui-checkbox'
        />
        {t('hideFemales')}
      </label>
    </>
  )

  return (
    <>
      {searchPortalNode &&
        createPortal(<TreeSearchBox persons={persons} />, searchPortalNode)}

      {desktopToolsPortalNode &&
        createPortal(
          <div ref={toolsRef} className='relative'>
            <button
              type='button'
              data-testid='desktop-tools-btn'
              {...disclosureButtonProps(
                __('Công cụ', 'laca'),
                showDesktopTools,
                toolsPanelId
              )}
              onClick={() => setShowDesktopTools((v) => !v)}
              className='vui-btn min-h-10 shrink-0 whitespace-nowrap aria-expanded:bg-primary-soft aria-expanded:text-primary'
              data-variant='secondary'>
              <SlidersHorizontal
                className='size-4 shrink-0'
                aria-hidden='true'
              />
              <span>{__('Công cụ', 'laca')}</span>
            </button>

            <AnimatePresence>
              {showDesktopTools && (
                <m.div
                  id={toolsPanelId}
                  data-testid='desktop-tools-popover'
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className='vui-menu absolute top-full right-0 z-50 mt-2 flex max-h-[75vh] w-[22rem] flex-col gap-3 overflow-y-auto p-4 shadow-xl'>
                  <div className='flex flex-wrap items-center gap-2'>
                    {children}
                  </div>
                  <div className='flex flex-wrap items-center gap-2'>
                    <ExportButton />
                    <Link
                      href='/dashboard/kinship'
                      onClick={() => setShowDesktopTools(false)}
                      className='vui-btn'
                      data-variant='secondary'
                      title={t('kinshipShort')}
                      aria-label={t('kinshipShort')}>
                      <GitMerge className='size-4' aria-hidden='true' />
                      <span>{t('kinshipShort')}</span>
                    </Link>
                  </div>
                  <div className='h-px w-full bg-line' aria-hidden='true' />
                  <div className='flex flex-col gap-3'>
                    {renderFilterFields(fieldId)}
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          </div>,
          desktopToolsPortalNode
        )}

      {mobileToolsPortalNode &&
        createPortal(
          <button
            type='button'
            data-testid='mobile-tools-btn'
            aria-expanded={showMobileTools}
            onClick={() => setShowMobileTools(true)}
            className='vui-btn min-h-11 shrink-0 px-2.5 text-xs whitespace-nowrap'
            data-variant='secondary'>
            <SlidersHorizontal className='size-4 shrink-0' aria-hidden='true' />
            <span>{__('Công cụ', 'laca')}</span>
          </button>,
          mobileToolsPortalNode
        )}

      {/* Bảng trượt "Công cụ" trên điện thoại */}
      {showMobileTools &&
        createPortal(
          <div className='fixed inset-0 z-55 flex items-end justify-center md:hidden'>
            <button
              type='button'
              tabIndex={-1}
              aria-label={__('Đóng bảng công cụ', 'laca')}
              onClick={() => setShowMobileTools(false)}
              className='fixed inset-0 cursor-default border-0 bg-black/45'
            />
            <div
              role='dialog'
              aria-modal='true'
              aria-label={__('Công cụ sơ đồ', 'laca')}
              data-testid='mobile-tools-sheet'
              className='vui-card relative z-10 max-h-[82vh] w-full overflow-y-auto rounded-t-2xl border-t border-line-strong bg-raised p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl'>
              <div className='mb-3 flex items-center justify-between gap-2 border-b border-line pb-2.5'>
                <h2 className='font-display text-base font-bold text-ink'>
                  {__('Công cụ sơ đồ', 'laca')}
                </h2>
                <button
                  type='button'
                  onClick={() => setShowMobileTools(false)}
                  aria-label={__('Đóng', 'laca')}
                  className='vui-btn'
                  data-variant='quiet'
                  data-size='sm'
                  data-icon>
                  <X className='size-4' aria-hidden='true' />
                </button>
              </div>

              <div className='space-y-4'>
                <TreeSearchBox persons={persons} />

                {mobileExtraControls}

                <div className='h-px w-full bg-line' aria-hidden='true' />

                <div className='flex flex-wrap items-center gap-2'>
                  {children}
                  <ExportButton />
                  <Link
                    href='/dashboard/kinship'
                    onClick={() => setShowMobileTools(false)}
                    className='vui-btn'
                    data-variant='secondary'>
                    <GitMerge className='size-4' aria-hidden='true' />
                    <span>{t('kinshipShort')}</span>
                  </Link>
                </div>

                <div className='h-px w-full bg-line' aria-hidden='true' />

                <div className='flex flex-col gap-3'>
                  {renderFilterFields(mobileFieldId)}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
