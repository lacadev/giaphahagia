'use client'

import { __ } from '@wordpress/i18n'
import { List, ListTree, Network } from 'lucide-react'

import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { toggleButtonProps } from '@/utils/a11y'
import type { ViewMode } from '@/utils/viewMode'

interface ViewToggleProps {
  compact?: boolean
}

export default function ViewToggle({ compact = false }: ViewToggleProps) {
  const { t } = useI18n()
  const { view: currentView, setView } = useMemberListView()

  const tabs = [
    {
      id: 'list',
      label: t('viewList'),
      shortLabel: __('Danh sách', 'laca'),
      icon: <List className='size-4' />
    },
    {
      id: 'tree',
      label: t('viewTree'),
      shortLabel: __('Cây', 'laca'),
      icon: <Network className='size-4' />
    },
    {
      id: 'mindmap',
      label: t('viewMindmap'),
      shortLabel: __('Mindmap', 'laca'),
      icon: <ListTree className='size-4' />
    }
  ] as const

  const group = (
    <div
      className={
        compact
          ? 'gp-views inline-flex shrink-0 flex-nowrap'
          : 'gp-views flex w-full max-w-md sm:inline-flex sm:w-auto sm:max-w-none'
      }
      role='group'
      aria-label={t('viewList')}>
      {tabs.map((tab) => {
        const isActive = currentView === tab.id
        return (
          <button
            key={tab.id}
            type='button'
            {...toggleButtonProps(tab.label, isActive)}
            onClick={() => setView(tab.id as ViewMode)}
            className={
              compact
                ? 'gp-views-btn gp-focus min-h-11 flex-col gap-0.5 px-2 py-1 text-[11px] leading-tight whitespace-nowrap md:min-h-9 md:flex-row md:gap-1.5 md:px-2.5 md:py-0 md:text-sm'
                : 'gp-views-btn gp-focus flex-1 sm:flex-none'
            }>
            <span aria-hidden='true'>{tab.icon}</span>
            {compact ? (
              <>
                <span className='md:hidden'>{tab.shortLabel}</span>
                <span className='hidden truncate md:inline'>{tab.label}</span>
              </>
            ) : (
              <span className='truncate'>{tab.label}</span>
            )}
          </button>
        )
      })}
    </div>
  )

  if (compact) {
    return group
  }

  return (
    <div className='mt-4 mb-2 flex justify-center px-3 sm:px-4'>{group}</div>
  )
}
