import { getAppConfig } from '@/lib/config'

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly data?: Record<string, unknown>

  constructor(
    code: string,
    message: string,
    status: number,
    data?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.data = data
  }
}

let activeNonce: string | null = null

function getCurrentNonce(): string {
  if (activeNonce === null) {
    activeNonce = getAppConfig().nonce
  }
  return activeNonce
}

async function refreshRestNonce(): Promise<string | null> {
  const { ajaxUrl } = getAppConfig()
  try {
    const res = await fetch(`${ajaxUrl}?action=rest-nonce`, {
      method: 'GET',
      credentials: 'same-origin'
    })
    if (!res.ok) return null
    const fresh = (await res.text()).trim()
    if (!fresh || fresh === '0' || fresh === '-1') return null
    activeNonce = fresh
    return fresh
  } catch {
    return null
  }
}

export interface ApiFetchResult<T> {
  status: number
  data: T
  headers: Headers
}

export async function apiFetchWithMeta<T>(
  path: string,
  init: RequestInit = {},
  retryOnNonceError = true
): Promise<ApiFetchResult<T>> {
  const { restUrl } = getAppConfig()
  const cleanRest = restUrl.replace(/\/+$/, '')
  const cleanPath = path.replace(/^\/+/, '')
  const url = `${cleanRest}/${cleanPath}`

  const headers = new Headers(init.headers)
  const nonce = getCurrentNonce()
  if (nonce) {
    headers.set('X-WP-Nonce', nonce)
  }
  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin'
  })

  if (response.status === 304) {
    return {
      status: 304,
      data: undefined as T,
      headers: response.headers
    }
  }

  let parsed: unknown = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      parsed = await response.json()
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    const errObj =
      parsed && typeof parsed === 'object'
        ? (parsed as {
            code?: string
            message?: string
            data?: Record<string, unknown>
          })
        : {}
    const code = errObj.code || 'giapha_server'

    if (
      response.status === 403 &&
      code === 'rest_cookie_invalid_nonce' &&
      retryOnNonceError
    ) {
      const fresh = await refreshRestNonce()
      if (fresh) {
        return apiFetchWithMeta<T>(path, init, false)
      }
    }

    throw new ApiError(
      code,
      errObj.message || response.statusText || 'Request failed',
      response.status,
      errObj.data
    )
  }

  return {
    status: response.status,
    data: parsed as T,
    headers: response.headers
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await apiFetchWithMeta<T>(path, init)
  return res.data
}
