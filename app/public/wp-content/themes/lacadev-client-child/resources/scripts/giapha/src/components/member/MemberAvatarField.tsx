'use client'

import { __ } from '@wordpress/i18n'
import { Crop, Image as ImageIcon, Trash2 } from 'lucide-react'
import { useState } from 'react'

import AvatarCropDialog from '@/components/media/AvatarCropDialog'
import { useAvatarUrl } from '@/context/AvatarUrlContext'
import { useI18n } from '@/lib/i18n/useI18n'
import { Gender } from '@/types'
import { readBlobAsDataUrl } from '@/utils/avatarCrop'
import { resizeAvatar } from '@/utils/image'
import { IMAGE_ACCEPT, readImageType } from '@/utils/imageUpload'

interface MemberAvatarFieldProps {
  avatarPreview: string | null
  gender: Gender
  fullName: string
  processingAvatar: boolean
  onProcessingChange: (value: boolean) => void
  onFileSelected: (file: File) => void
  onRemove: () => void
  onError: (message: string) => void
}

interface PendingCropSource {
  src: string
  fileName: string
}

export default function MemberAvatarField({
  avatarPreview,
  gender,
  fullName,
  processingAvatar,
  onProcessingChange,
  onFileSelected,
  onRemove,
  onError
}: MemberAvatarFieldProps) {
  const avatarUrl = useAvatarUrl()
  const { t } = useI18n()
  const [cropSource, setCropSource] = useState<PendingCropSource | null>(null)
  const [loadingRecrop, setLoadingRecrop] = useState(false)

  const closeCropDialog = () => {
    setCropSource(null)
  }

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (file.size > 20 * 1024 * 1024) {
      onError(t('imageTooLarge'))
      return
    }
    if (!(await readImageType(file))) {
      onError(t('invalidImageType'))
      return
    }
    onError('')
    try {
      const dataUrl = await readBlobAsDataUrl(file)
      setCropSource({
        src: dataUrl,
        fileName: file.name || 'avatar'
      })
    } catch {
      onError(t('invalidImageType'))
    }
  }

  const handleRecropCurrent = async () => {
    if (!avatarPreview || processingAvatar || loadingRecrop) return
    onError('')
    if (avatarPreview.startsWith('data:')) {
      setCropSource({
        src: avatarPreview,
        fileName: 'avatar'
      })
      return
    }
    const resolved = avatarPreview.startsWith('blob:')
      ? avatarPreview
      : avatarUrl(avatarPreview)
    if (!resolved) {
      onError(
        __(
          'Không thể mở lại ảnh hiện tại để cắt. Vui lòng chọn lại tệp ảnh từ máy.',
          'laca'
        )
      )
      return
    }
    setLoadingRecrop(true)
    try {
      const resp = await fetch(resolved, { credentials: 'same-origin' })
      if (!resp.ok) {
        throw new Error('FETCH_FAILED')
      }
      const blob = await resp.blob()
      if (!blob.size) {
        throw new Error('EMPTY_BLOB')
      }
      const dataUrl = await readBlobAsDataUrl(blob)
      setCropSource({
        src: dataUrl,
        fileName: 'avatar'
      })
    } catch {
      onError(
        __(
          'Không thể mở lại ảnh hiện tại để cắt. Vui lòng chọn lại tệp ảnh từ máy.',
          'laca'
        )
      )
    } finally {
      setLoadingRecrop(false)
    }
  }

  const handleCropConfirm = async (croppedFile: File) => {
    closeCropDialog()
    onError('')
    onProcessingChange(true)
    try {
      const finalFile =
        croppedFile.size > 2 * 1024 * 1024
          ? await resizeAvatar(croppedFile)
          : croppedFile
      if (finalFile.size > 2 * 1024 * 1024) {
        onError(t('imageTooLarge'))
        return
      }
      onFileSelected(finalFile)
    } finally {
      onProcessingChange(false)
    }
  }

  const resolvedPreviewSrc = avatarPreview
    ? avatarPreview.startsWith('data:') || avatarPreview.startsWith('blob:')
      ? avatarPreview
      : avatarUrl(avatarPreview) || undefined
    : undefined

  return (
    <div className='mt-2 md:col-span-2'>
      <label htmlFor='member-avatar' className='vui-label mb-2 block'>
        {t('avatar')}
      </label>
      <div className='flex flex-col items-start gap-5 rounded-lg border border-line bg-fill p-4 sm:flex-row sm:items-center'>
        <div
          className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-raised text-sm font-medium sm:h-24 sm:w-24 ${
            !avatarPreview
              ? gender === 'male'
                ? 'bg-info text-canvas'
                : gender === 'female'
                ? 'bg-highlight text-canvas'
                : 'bg-raised text-ink-muted'
              : ''
          }`}>
          {resolvedPreviewSrc ? (
            <img
              src={resolvedPreviewSrc}
              alt={t('avatar')}
              className='gp-av-img h-full w-full object-cover'
            />
          ) : (
            <span>{fullName ? fullName.charAt(0).toUpperCase() : '?'}</span>
          )}
        </div>
        <div className='w-full flex-1'>
          <div className='flex flex-wrap items-center gap-3'>
            <div className='relative'>
              <input
                id='member-avatar'
                type='file'
                accept={IMAGE_ACCEPT}
                disabled={processingAvatar || loadingRecrop}
                onChange={handleFile}
                className='absolute inset-0 h-full w-full cursor-pointer opacity-0'
              />
              <button
                type='button'
                className='vui-btn'
                data-variant='secondary'>
                {processingAvatar ? (
                  <span
                    className='vui-spinner'
                    data-size='sm'
                    aria-hidden='true'
                  />
                ) : (
                  <ImageIcon className='size-4' aria-hidden='true' />
                )}
                {t('chooseNewPhoto')}
              </button>
            </div>
            {avatarPreview && (
              <>
                <button
                  type='button'
                  onClick={() => void handleRecropCurrent()}
                  disabled={processingAvatar || loadingRecrop}
                  className='vui-btn'
                  data-variant='secondary'
                  data-testid='avatar-recrop-btn'>
                  {loadingRecrop ? (
                    <span
                      className='vui-spinner'
                      data-size='sm'
                      aria-hidden='true'
                    />
                  ) : (
                    <Crop className='size-4' aria-hidden='true' />
                  )}
                  {__('Cắt lại', 'laca')}
                </button>
                <button
                  type='button'
                  onClick={onRemove}
                  className='vui-btn'
                  data-variant='danger'>
                  <Trash2 className='size-4' aria-hidden='true' />
                  {t('removePhoto')}
                </button>
              </>
            )}
          </div>
          <p className='vui-hint mt-2'>{t('imageSupport')}</p>
        </div>
      </div>

      {cropSource && (
        <AvatarCropDialog
          imageSrc={cropSource.src}
          fileName={cropSource.fileName}
          onConfirm={(file) => void handleCropConfirm(file)}
          onCancel={closeCropDialog}
        />
      )}
    </div>
  )
}
