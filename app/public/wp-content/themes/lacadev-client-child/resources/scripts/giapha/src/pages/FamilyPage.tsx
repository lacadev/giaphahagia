import FamilyIntroduction from '@/components/FamilyIntroduction'
import { useUser } from '@/components/UserProvider'
import { useI18n } from '@/lib/i18n/useI18n'

export default function FamilyPage() {
  const { t } = useI18n()
  const { isAdmin, settings } = useUser()

  return (
    <main className='mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 lg:px-8'>
      <h1 className='font-display text-title font-semibold text-ink'>
        {t('familyIntroTitle')}
      </h1>
      <p className='mt-1 mb-6 text-sm text-ink-muted'>
        {t('familyIntroDescription')}
      </p>
      <FamilyIntroduction
        introduction={settings.introduction}
        status='ok'
        isAdmin={isAdmin}
      />
    </main>
  )
}
