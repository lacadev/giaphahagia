'use client'

import { List, ListTree, Network } from 'lucide-react'

import { useMemberListView } from '@/context/useMemberListView'
import { useI18n } from '@/lib/i18n/useI18n'
import { toggleButtonProps } from '@/utils/a11y'
import type { ViewMode } from '@/utils/viewMode'

export default function ViewToggle() {
  const { t } = useI18n()
  const { view: currentView, setView } = useMemberListView()

  const tabs = [
    {
      id: 'list',
      label: t('viewList'),
      icon: <List className='size-4' />
    },
    {
      id: 'tree',
      label: t('viewTree'),
      icon: <Network className='size-4' />
    },
    {
      id: 'mindmap',
      label: t('viewMindmap'),
      icon: <ListTree className='size-4' />
    }
  ] as const

  return (
    <div className='mt-4 mb-2 flex justify-center px-3 sm:px-4'>
      <div
        className='gp-views flex w-full max-w-md sm:inline-flex sm:w-auto sm:max-w-none'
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
              className='gp-views-btn gp-focus flex-1 sm:flex-none'>
              <span aria-hidden='true'>{tab.icon}</span>
              <span className='truncate'>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
