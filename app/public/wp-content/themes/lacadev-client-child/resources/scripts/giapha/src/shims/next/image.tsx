import type { CSSProperties, ImgHTMLAttributes } from 'react'

import { getAppConfig } from '@/lib/config'

export interface ImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | { src: string }
  alt: string
  width?: number
  height?: number
  fill?: boolean
  priority?: boolean
  unoptimized?: boolean
  quality?: number
  sizes?: string
}

function resolveSrc(src: ImageProps['src']): string {
  const raw = typeof src === 'string' ? src : src.src
  if (!raw || /^(https?:|data:|blob:)/i.test(raw) || raw.startsWith('//')) {
    return raw
  }
  if (raw.startsWith('/icon.png') || raw.startsWith('/avatar/')) {
    const base = getAppConfig().assetsUrl.replace(/\/+$/, '')
    return `${base}${raw}`
  }
  return raw
}

export default function Image({
  src,
  alt,
  width,
  height,
  fill,
  priority,
  unoptimized: _unoptimized,
  quality: _quality,
  sizes,
  loading,
  decoding,
  style,
  className,
  ...rest
}: ImageProps) {
  const resolvedSrc = resolveSrc(src)
  const mergedStyle: CSSProperties | undefined = fill
    ? {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        ...style
      }
    : style

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      sizes={sizes}
      loading={loading ?? (priority ? 'eager' : 'lazy')}
      decoding={decoding ?? 'async'}
      style={mergedStyle}
      className={className}
      {...rest}
    />
  )
}
