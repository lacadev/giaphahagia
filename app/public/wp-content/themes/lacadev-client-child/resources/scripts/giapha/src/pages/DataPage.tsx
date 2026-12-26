import AutoBackupAndSettingsPanel from '@/components/AutoBackupAndSettingsPanel'
import DataCheck from '@/components/DataCheck'
import DataImportExport from '@/components/DataImportExport'
import DuplicateScan from '@/components/DuplicateScan'
import LunarRecompute from '@/components/LunarRecompute'
import { useI18n } from '@/lib/i18n/useI18n'

export default function DataPage() {
  const { t } = useI18n()

  return (
    <main className='flex w-full flex-1 flex-col overflow-auto pt-8'>
      <div className='mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8'>
        <div className='mb-8 flex flex-col items-start justify-between sm:flex-row sm:items-center'>
          <div>
            <h1 className='font-display text-title font-semibold text-ink'>
              {t('backupTitle')}
            </h1>
            <p className='mt-2 max-w-2xl text-sm text-ink-muted'>
              {t('backupDescription')}
            </p>
          </div>
        </div>

        <div className='space-y-6'>
          <AutoBackupAndSettingsPanel />
          <DataImportExport restoreMaxBytes={null} />
          <LunarRecompute />
          <DuplicateScan />
          <DataCheck />
        </div>
      </div>
    </main>
  )
}
