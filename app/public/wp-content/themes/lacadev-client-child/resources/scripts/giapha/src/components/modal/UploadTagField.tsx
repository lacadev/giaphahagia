'use client'

import AlbumPersonsPicker from '@/components/AlbumPersonsPicker'
import { useI18n } from '@/lib/i18n/useI18n'
import { useSnapshot } from '@/lib/store/SnapshotProvider'
import type { Person } from '@/types'

interface UploadTagFieldProps {
  persons: Person[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
}

export default function UploadTagField({
  persons,
  selectedIds,
  onChange
}: UploadTagFieldProps) {
  const { t } = useI18n()
  const { relationships } = useSnapshot()

  if (persons.length === 0) return null

  return (
    <div className='vui-field'>
      <AlbumPersonsPicker
        persons={persons}
        relationships={relationships}
        selectedIds={selectedIds}
        onChange={onChange}
        label={t('galleryTagMembers')}
        placeholder={t('galleryTagAdd')}
      />
    </div>
  )
}
