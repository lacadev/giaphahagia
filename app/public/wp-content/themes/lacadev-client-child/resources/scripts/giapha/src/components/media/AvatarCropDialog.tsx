'use client'

import { __ } from '@wordpress/i18n'
import { RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useId, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'

import { useModalA11y } from '@/hooks/useModalA11y'
import {
  normalizeRotation,
  renderCroppedAvatarToFile,
  type PixelCropArea
} from '@/utils/avatarCrop'

export interface AvatarCropDialogProps {
  imageSrc: string
  fileName?: string
  onConfirm: (croppedFile: File) => void
  onCancel: () => void
}

/**
 * Hộp thoại cắt ảnh đại diện khung tròn 1:1 (GP-17 K2).
 * Hỗ trợ kéo chuột/cảm ứng, phóng to 1×–3× (thanh trượt, con lăn, chụm hai ngón),
 * xoay 90°, xuất ảnh vuông 512×512.
 */
export default function AvatarCropDialog({
  imageSrc,
  fileName = 'avatar',
  onConfirm,
  onCancel
}: AvatarCropDialogProps) {
  const titleId = useId()
  const zoomId = useId()
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [croppedPixels, setCroppedPixels] = useState<PixelCropArea | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleClose = useCallback(() => {
    if (!busy) {
      onCancel()
    }
  }, [busy, onCancel])

  const dialogRef = useModalA11y(handleClose)

  const handleCropComplete = useCallback(
    (_croppedArea: Area, croppedAreaPixels: Area) => {
      setCroppedPixels({
        x: croppedAreaPixels.x,
        y: croppedAreaPixels.y,
        width: croppedAreaPixels.width,
        height: croppedAreaPixels.height
      })
    },
    []
  )

  const handleRotate = () => {
    setRotation((prev) => normalizeRotation(prev + 90))
  }

  const handleConfirm = async () => {
    if (!croppedPixels || busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const file = await renderCroppedAvatarToFile(
        imageSrc,
        croppedPixels,
        rotation,
        fileName
      )
      onConfirm(file)
    } catch (err) {
      const code = err instanceof Error ? err.message : ''
      if (code === 'CORS_TAINTED' || code === 'IMAGE_LOAD_FAILED') {
        setErrorMsg(
          __(
            'Không thể cắt ảnh này do hạn chế bảo mật trình duyệt. Vui lòng chọn lại tệp ảnh từ máy.',
            'laca'
          )
        )
      } else {
        setErrorMsg(__('Không thể xử lý ảnh đã cắt. Vui lòng thử lại.', 'laca'))
      }
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className='items-center justify-center bg-scrim/70 p-3 outline-none open:flex sm:p-4'>
      <div className='w-full max-w-[460px] overflow-hidden rounded-2xl border border-line-strong bg-raised text-ink shadow-xl'>
        <div className='flex items-center justify-between border-b border-line px-4 py-3 sm:px-5'>
          <h2
            id={titleId}
            className='font-display text-base font-semibold text-ink'>
            {__('Cắt ảnh đại diện', 'laca')}
          </h2>
          <button
            type='button'
            onClick={handleClose}
            disabled={busy}
            aria-label={__('Đóng', 'laca')}
            className='rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-fill hover:text-ink disabled:opacity-50'>
            <X className='size-5' aria-hidden='true' />
          </button>
        </div>

        <div className='p-4 sm:p-5'>
          <div
            className='relative h-[min(320px,50vh)] w-full overflow-hidden rounded-xl bg-scrim'
            data-testid='avatar-crop-stage'>
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              aspect={1}
              cropShape='round'
              showGrid={false}
              minZoom={1}
              maxZoom={3}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onRotationChange={setRotation}
              onCropComplete={handleCropComplete}
            />
          </div>

          <p className='mt-2.5 text-center text-xs text-ink-muted'>
            {__(
              'Kéo ảnh để căn giữa khuôn mặt, cuộn hoặc kéo thanh để phóng to.',
              'laca'
            )}
          </p>

          <div className='mt-3 flex flex-wrap items-center gap-3'>
            <div className='flex min-w-0 flex-1 items-center gap-2'>
              <ZoomOut
                className='size-4 shrink-0 text-ink-muted'
                aria-hidden='true'
              />
              <label htmlFor={zoomId} className='sr-only'>
                {__('Phóng to ảnh', 'laca')}
              </label>
              <input
                id={zoomId}
                type='range'
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                disabled={busy}
                onChange={(e) => setZoom(Number(e.target.value))}
                className='w-full accent-accent'
                data-testid='avatar-crop-zoom'
              />
              <ZoomIn
                className='size-4 shrink-0 text-ink-muted'
                aria-hidden='true'
              />
              <span className='w-10 shrink-0 text-right text-xs font-medium text-ink-muted tabular-nums'>
                {`${zoom.toFixed(1)}×`}
              </span>
            </div>

            <button
              type='button'
              onClick={handleRotate}
              disabled={busy}
              className='vui-btn shrink-0'
              data-variant='secondary'
              data-size='sm'
              data-testid='avatar-crop-rotate'>
              <RotateCw className='size-4' aria-hidden='true' />
              {__('Xoay 90°', 'laca')}
            </button>
          </div>

          {errorMsg && (
            <p
              role='alert'
              className='mt-3 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger'>
              {errorMsg}
            </p>
          )}
        </div>

        <div className='flex items-center justify-end gap-2.5 border-t border-line bg-fill/60 px-4 py-3 sm:px-5'>
          <button
            type='button'
            onClick={handleClose}
            disabled={busy}
            className='vui-btn'
            data-variant='ghost'>
            {__('Huỷ', 'laca')}
          </button>
          <button
            type='button'
            onClick={() => void handleConfirm()}
            disabled={busy || !croppedPixels}
            className='vui-btn'
            data-variant='primary'
            data-autofocus
            data-testid='avatar-crop-confirm'>
            {busy && (
              <span className='vui-spinner' data-size='sm' aria-hidden='true' />
            )}
            {__('Dùng ảnh này', 'laca')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
