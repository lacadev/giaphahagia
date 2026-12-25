import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Preview a chosen image using FileReader.readAsDataURL() instead of
 * URL.createObjectURL(), so strict CSP img-src without `blob:` never blocks it.
 */
export function useFilePreview() {
  const [selected, setSelected] = useState<{ file: File; url: string } | null>(
    null
  )
  const reqIdRef = useRef(0)

  const setFile = useCallback((file: File | null) => {
    const token = ++reqIdRef.current
    if (!file) {
      setSelected(null)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (reqIdRef.current !== token) return
      const result = typeof reader.result === 'string' ? reader.result : ''
      setSelected(result ? { file, url: result } : null)
    }
    reader.onerror = () => {
      if (reqIdRef.current !== token) return
      setSelected(null)
    }
    reader.readAsDataURL(file)
  }, [])

  useEffect(
    () => () => {
      reqIdRef.current += 1
    },
    []
  )

  return {
    file: selected?.file ?? null,
    previewUrl: selected?.url ?? null,
    setFile
  }
}
