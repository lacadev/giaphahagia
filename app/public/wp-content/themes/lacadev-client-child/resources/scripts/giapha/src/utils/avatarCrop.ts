/**
 * Tiện ích tính toán vùng cắt và xuất ảnh đại diện vuông 512×512 (GP-17 K2).
 */

export interface PixelCropArea {
  x: number
  y: number
  width: number
  height: number
}

export const AVATAR_CROP_OUTPUT_SIZE = 512

/**
 * Đọc Blob/File thành data URL (tương thích CSP `img-src 'self' data:` vốn chặn `blob:`).
 */
export function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('READ_DATA_URL_FAILED'))
      }
    }
    reader.onerror = () => reject(new Error('READ_DATA_URL_FAILED'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Chuẩn hoá góc xoay về khoảng [0, 360).
 */
export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  const mod = deg % 360
  return mod < 0 ? mod + 360 : mod
}

/**
 * Tính kích thước hộp bao (bounding box) sau khi xoay ảnh góc `rotationDeg`.
 */
export function computeRotatedBounds(
  width: number,
  height: number,
  rotationDeg: number
): { width: number; height: number } {
  const w = Math.max(0, width)
  const h = Math.max(0, height)
  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  return {
    width: Math.round(w * cos + h * sin),
    height: Math.round(w * sin + h * cos)
  }
}

export interface CropDrawParams {
  rotatedWidth: number
  rotatedHeight: number
  cropX: number
  cropY: number
  cropWidth: number
  cropHeight: number
  outputSize: number
}

/**
 * Tính tham số vẽ vùng cắt từ ảnh gốc (có thể đã xoay) ra canvas vuông `outputSize × outputSize`.
 * Hàm thuần, kiểm chứng được trong Jest mà không cần DOM canvas.
 */
export function computeCropDrawParams(
  naturalWidth: number,
  naturalHeight: number,
  crop: PixelCropArea,
  rotationDeg: number,
  outputSize = AVATAR_CROP_OUTPUT_SIZE
): CropDrawParams {
  const bounds = computeRotatedBounds(naturalWidth, naturalHeight, rotationDeg)
  const rotatedWidth = Math.max(1, bounds.width)
  const rotatedHeight = Math.max(1, bounds.height)

  const rawW = Number.isFinite(crop.width)
    ? Math.round(crop.width)
    : rotatedWidth
  const rawH = Number.isFinite(crop.height)
    ? Math.round(crop.height)
    : rotatedHeight
  const cropWidth = Math.max(1, Math.min(rotatedWidth, rawW))
  const cropHeight = Math.max(1, Math.min(rotatedHeight, rawH))

  const rawX = Number.isFinite(crop.x) ? Math.round(crop.x) : 0
  const rawY = Number.isFinite(crop.y) ? Math.round(crop.y) : 0
  const cropX = Math.max(0, Math.min(rotatedWidth - cropWidth, rawX))
  const cropY = Math.max(0, Math.min(rotatedHeight - cropHeight, rawY))

  return {
    rotatedWidth,
    rotatedHeight,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    outputSize: Math.max(1, Math.round(outputSize))
  }
}

function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'))
    img.src = src
  })
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality)
    } catch (err) {
      reject(err)
    }
  })
}

/**
 * Vẽ vùng cắt (có hỗ trợ xoay) ra ảnh vuông 512×512:
 * ưu tiên WebP chất lượng 0.85, rơi về JPEG 0.88 nếu trình duyệt không xuất được WebP.
 */
export async function renderCroppedAvatarToFile(
  imageSrc: string,
  crop: PixelCropArea,
  rotationDeg: number,
  baseName = 'avatar',
  outputSize = AVATAR_CROP_OUTPUT_SIZE
): Promise<File> {
  const image = await loadImageForCanvas(imageSrc)
  const params = computeCropDrawParams(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    crop,
    rotationDeg,
    outputSize
  )

  const rotCanvas = document.createElement('canvas')
  rotCanvas.width = params.rotatedWidth
  rotCanvas.height = params.rotatedHeight
  const rotCtx = rotCanvas.getContext('2d')
  if (!rotCtx) {
    throw new Error('CANVAS_UNAVAILABLE')
  }

  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180
  rotCtx.translate(params.rotatedWidth / 2, params.rotatedHeight / 2)
  rotCtx.rotate(rad)
  rotCtx.translate(
    -(image.naturalWidth || image.width) / 2,
    -(image.naturalHeight || image.height) / 2
  )
  rotCtx.drawImage(image, 0, 0)

  const outCanvas = document.createElement('canvas')
  outCanvas.width = params.outputSize
  outCanvas.height = params.outputSize
  const outCtx = outCanvas.getContext('2d')
  if (!outCtx) {
    throw new Error('CANVAS_UNAVAILABLE')
  }
  outCtx.imageSmoothingEnabled = true
  outCtx.imageSmoothingQuality = 'high'
  outCtx.drawImage(
    rotCanvas,
    params.cropX,
    params.cropY,
    params.cropWidth,
    params.cropHeight,
    0,
    0,
    params.outputSize,
    params.outputSize
  )

  let blob: Blob | null = null
  try {
    const webp = await canvasToBlob(outCanvas, 'image/webp', 0.85)
    if (webp && webp.type === 'image/webp' && webp.size > 0) {
      blob = webp
    } else {
      blob = await canvasToBlob(outCanvas, 'image/jpeg', 0.88)
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new Error('CORS_TAINTED')
    }
    throw err
  }

  if (!blob || blob.size === 0) {
    throw new Error('CROP_EXPORT_FAILED')
  }

  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const cleanBase = baseName.replace(/\.[^.]+$/, '') || 'avatar'
  return new File([blob], `${cleanBase}.${ext}`, { type: blob.type })
}
