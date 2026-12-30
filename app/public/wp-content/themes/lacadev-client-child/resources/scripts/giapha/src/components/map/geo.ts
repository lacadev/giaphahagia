import type { Person } from '@/types'

export interface Coordinates {
  lat: number
  lng: number
}

function round7(val: number): number {
  return Math.round(val * 1e7) / 1e7
}

function buildCoords(lat: number, lng: number): Coordinates | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat: round7(lat), lng: round7(lng) }
}

/**
 * Kiểm tra xem người đã có cặp toạ độ mộ hợp lệ hay chưa.
 */
export function hasCoords<T extends Pick<Person, 'grave_lat' | 'grave_lng'>>(
  person: T
): person is T & { grave_lat: number; grave_lng: number } {
  const lat = person.grave_lat
  const lng = person.grave_lng
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

/**
 * Tạo liên kết chỉ đường Google Maps mở trên điện thoại / máy tính.
 */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

/**
 * Phân tích chuỗi toạ độ hoặc liên kết Google Maps dạng dài thành { lat, lng }.
 * Không gọi mạng (link rút gọn maps.app.goo.gl trả về null).
 * Luật khớp đồng bộ với PHP App\GiaPha\Services\GeoParse::parse().
 */
export function parseCoordinateInput(input: string): Coordinates | null {
  const raw = input.trim()
  if (!raw) return null

  if (/(?:^|\/\/)(?:maps\.app\.goo\.gl|goo\.gl\/maps)(?:\/|$|\?)/i.test(raw)) {
    return null
  }

  // 1. Cặp toạ độ trực tiếp: "16.0544, 108.2022" hoặc "16.0544 108.2022"
  const plainMatch =
    /^\s*([+-]?\d{1,3}(?:\.\d+)?)\s*(?:,\s*|\s+)([+-]?\d{1,3}(?:\.\d+)?)\s*$/.exec(
      raw
    )
  if (plainMatch) {
    return buildCoords(Number(plainMatch[1]), Number(plainMatch[2]))
  }

  // 2. Ghim thực trong URL Google Maps: !3d<lat>!4d<lng> (lấy cặp cuối)
  const dataMatches = Array.from(
    raw.matchAll(/!3d([+-]?\d{1,3}(?:\.\d+)?)!4d([+-]?\d{1,3}(?:\.\d+)?)/gi)
  )
  if (dataMatches.length > 0) {
    const last = dataMatches[dataMatches.length - 1]
    const res = buildCoords(Number(last[1]), Number(last[2]))
    if (res) return res
  }

  // 3. Tham số truy vấn: destination=, query=, q=, ll=
  try {
    const parsedUrl = new URL(raw)
    for (const key of ['destination', 'query', 'q', 'll']) {
      const val = parsedUrl.searchParams.get(key)
      if (!val) continue
      const cleaned = val.trim().replace(/^loc:/i, '')
      const m =
        /^\s*([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)(?:\s|$)/.exec(
          cleaned
        )
      if (m) {
        const res = buildCoords(Number(m[1]), Number(m[2]))
        if (res) return res
      }
    }
  } catch {
    // Không phải URL chuẩn — tiếp tục kiểm tra mẫu @lat,lng bên dưới
  }

  // 4. Tâm bản đồ trong URL: /@16.0544,108.2022,17z
  const atMatch =
    /@([+-]?\d{1,3}(?:\.\d+)?),([+-]?\d{1,3}(?:\.\d+)?)(?:[,/?&#]|$)/.exec(raw)
  if (atMatch) {
    return buildCoords(Number(atMatch[1]), Number(atMatch[2]))
  }

  return null
}
