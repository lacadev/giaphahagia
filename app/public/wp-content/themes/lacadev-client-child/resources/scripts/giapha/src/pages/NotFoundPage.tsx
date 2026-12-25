import { __ } from '@wordpress/i18n'
import Link from 'next/link'

import { useI18n } from '@/lib/i18n/useI18n'

export default function NotFoundPage() {
  const { t } = useI18n()

  return (
    <main className='flex flex-1 flex-col items-center justify-center p-4'>
      <div className='vui-card w-full max-w-md p-8 text-center'>
        <h1 className='font-display text-title font-semibold text-ink'>
          {__('Không tìm thấy trang', 'laca')}
        </h1>
        <p className='mt-2 text-sm text-ink-muted'>
          {__(
            'Đường dẫn bạn truy cập không tồn tại trong ứng dụng gia phả.',
            'laca'
          )}
        </p>
        <div className='mt-6'>
          <Link href='/dashboard' className='vui-btn' data-variant='primary'>
            {t('dashboard')}
          </Link>
        </div>
      </div>
    </main>
  )
}
