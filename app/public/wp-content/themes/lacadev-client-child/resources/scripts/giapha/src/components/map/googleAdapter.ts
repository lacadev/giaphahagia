import { MarkerClusterer } from '@googlemaps/markerclusterer'
import { __, sprintf } from '@wordpress/i18n'

import type {
  MapAdapterHandle,
  MapAdapterOptions
} from '@/components/map/mapConfig'
import {
  createGravePinSvg,
  createHallPinSvg,
  createPickerPinSvg,
  getClusterSize,
  svgToDataUrl
} from '@/components/map/mapIcons'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any
    gm_authFailure?: () => void
    __gpGoogleMapsInitCb?: () => void
  }
}

const VIETNAM_CENTER = { lat: 16.0, lng: 107.5 }
const VIETNAM_ZOOM = 6
const LOAD_TIMEOUT_MS = 10000

let googleScriptPromise: Promise<any> | null = null
let googleAuthFailed = false
const authFailureListeners = new Set<() => void>()

function installAuthFailureHook() {
  if (typeof window === 'undefined') return
  const prev = window.gm_authFailure
  if ((prev as any)?.__gpWrapped) return
  const handler = () => {
    googleAuthFailed = true
    authFailureListeners.forEach((cb) => cb())
    if (typeof prev === 'function') {
      try {
        prev()
      } catch {
        // ignore
      }
    }
  }
  ;(handler as any).__gpWrapped = true
  window.gm_authFailure = handler
}

function loadGoogleMapsApi(apiKey: string): Promise<any> {
  if (googleAuthFailed) {
    return Promise.reject(new Error('Google Maps auth failed'))
  }
  if (typeof window !== 'undefined' && window.google?.maps?.Map) {
    return Promise.resolve(window.google.maps)
  }
  if (googleScriptPromise) {
    return googleScriptPromise
  }

  installAuthFailureHook()

  googleScriptPromise = new Promise((resolve, reject) => {
    let settled = false
    const finishError = (err: Error) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      authFailureListeners.delete(onAuthFail)
      googleScriptPromise = null
      reject(err)
    }

    const onAuthFail = () => {
      finishError(new Error('Google Maps auth failure'))
    }
    authFailureListeners.add(onAuthFail)

    const timer = window.setTimeout(() => {
      finishError(new Error('Google Maps load timeout'))
    }, LOAD_TIMEOUT_MS)

    window.__gpGoogleMapsInitCb = async () => {
      if (settled) return
      try {
        if (window.google?.maps?.importLibrary) {
          await window.google.maps.importLibrary('maps')
          await window.google.maps.importLibrary('marker')
        }
        if (googleAuthFailed || !window.google?.maps?.Map) {
          finishError(new Error('Google Maps unavailable'))
          return
        }
        settled = true
        window.clearTimeout(timer)
        authFailureListeners.delete(onAuthFail)
        resolve(window.google.maps)
      } catch (e) {
        finishError(
          e instanceof Error ? e : new Error('Google Maps importLibrary failed')
        )
      }
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&loading=async&callback=__gpGoogleMapsInitCb&libraries=marker`
    script.async = true
    script.defer = true
    script.onerror = () => {
      finishError(new Error('Google Maps script failed to load'))
    }
    document.head.appendChild(script)
  })

  return googleScriptPromise
}

function isCoarsePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}

function createClusterSvgDataUrl(count: number): string {
  const size = getClusterSize(count)
  const r = size / 2 - 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${
      size / 2
    }" r="${r}" fill="#8a1c1c" stroke="#ffffff" stroke-width="2"/>
    <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="13" font-weight="700">${count}</text>
  </svg>`
  return svgToDataUrl(svg)
}

export async function createGoogleAdapter(
  options: MapAdapterOptions
): Promise<MapAdapterHandle> {
  const {
    container,
    markers,
    hall,
    focusId,
    mode,
    initialPick,
    onPick,
    onMarkerOpen,
    onCardVisibilityChange,
    renderGraveCard,
    renderHallCard,
    onFallbackToOsm,
    googleKey = ''
  } = options

  if (!googleKey) {
    throw new Error('Missing Google Maps API key')
  }

  const gmaps = await loadGoogleMapsApi(googleKey)

  let destroyed = false
  const handleAuthFail = () => {
    if (destroyed) return
    destroy()
    onFallbackToOsm?.()
  }
  authFailureListeners.add(handleAuthFail)

  const map = new gmaps.Map(container, {
    center: VIETNAM_CENTER,
    zoom: VIETNAM_ZOOM,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false
  })

  const infoWindow = new gmaps.InfoWindow({ maxWidth: 320 })
  let activeUnmount: (() => void) | null = null
  let activeKey: string | null = null
  let pinned = false
  let openTimer: number | null = null
  let closeTimer: number | null = null

  const clearTimers = () => {
    if (openTimer !== null) {
      window.clearTimeout(openTimer)
      openTimer = null
    }
    if (closeTimer !== null) {
      window.clearTimeout(closeTimer)
      closeTimer = null
    }
  }

  const closeCard = () => {
    clearTimers()
    const wasOpen = Boolean(activeKey)
    infoWindow.close()
    if (activeUnmount) {
      activeUnmount()
      activeUnmount = null
    }
    activeKey = null
    pinned = false
    if (wasOpen) {
      map.setOptions({ zoomControl: true })
      onCardVisibilityChange?.(false)
    }
  }

  infoWindow.addListener('closeclick', () => {
    closeCard()
  })

  const openCard = (
    anchor: any,
    key: string,
    mountFn: (div: HTMLElement, onClose: () => void) => () => void,
    shouldPin: boolean
  ) => {
    clearTimers()
    if (activeKey === key) {
      if (shouldPin) pinned = true
      return
    }
    closeCard()

    const div = document.createElement('div')
    div.setAttribute('data-gp-popup-card', key)
    div.addEventListener('mouseenter', () => {
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer)
        closeTimer = null
      }
    })
    div.addEventListener('mouseleave', () => {
      if (!pinned) {
        closeTimer = window.setTimeout(() => {
          closeCard()
        }, 300)
      }
    })

    activeUnmount = mountFn(div, closeCard)
    activeKey = key
    pinned = shouldPin
    const cardWidth = Math.max(
      220,
      Math.min(300, (container.clientWidth || 332) - 32)
    )
    div.style.width = `${cardWidth}px`
    infoWindow.setOptions({ maxWidth: cardWidth })
    infoWindow.setContent(div)
    infoWindow.open({ map, anchor, shouldFocus: shouldPin })
    if (container.clientWidth > 0 && container.clientWidth < 640) {
      map.setOptions({ zoomControl: false })
    }
    onCardVisibilityChange?.(true)
    if (key.startsWith('grave:')) {
      onMarkerOpen?.(key.slice(6))
    }
  }

  const onDocumentKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && activeKey) {
      closeCard()
    }
  }
  document.addEventListener('keydown', onDocumentKeyDown)

  map.addListener('click', () => {
    if (mode === 'view' && activeKey) {
      closeCard()
    }
  })

  const graveIconUrl = svgToDataUrl(createGravePinSvg())
  const hallIconUrl = svgToDataUrl(createHallPinSvg())
  const pickerIconUrl = svgToDataUrl(createPickerPinSvg())

  const allPoints: Array<{ lat: number; lng: number }> = []
  const gMarkers: any[] = []
  const markerById = new Map<string, any>()

  const bindMarkerEvents = (
    gMarker: any,
    key: string,
    mountFn: (div: HTMLElement, onClose: () => void) => () => void
  ) => {
    gMarker.addListener('mouseover', () => {
      if (isCoarsePointer()) return
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer)
        closeTimer = null
      }
      if (activeKey === key) return
      if (openTimer !== null) window.clearTimeout(openTimer)
      openTimer = window.setTimeout(() => {
        openCard(gMarker, key, mountFn, false)
      }, 150)
    })

    gMarker.addListener('mouseout', () => {
      if (openTimer !== null) {
        window.clearTimeout(openTimer)
        openTimer = null
      }
      if (!pinned && activeKey === key) {
        closeTimer = window.setTimeout(() => {
          closeCard()
        }, 300)
      }
    })

    gMarker.addListener('click', () => {
      openCard(gMarker, key, mountFn, true)
    })
  }

  if (mode === 'view') {
    markers.forEach((m) => {
      const ariaLabel = sprintf(
        /* translators: %s: họ tên thành viên */
        __('%s — mộ phần', 'laca'),
        m.person.full_name
      )
      const gMarker = new gmaps.Marker({
        position: { lat: m.lat, lng: m.lng },
        title: ariaLabel,
        icon: {
          url: graveIconUrl,
          scaledSize: new gmaps.Size(32, 40),
          anchor: new gmaps.Point(16, 40)
        }
      })
      bindMarkerEvents(gMarker, `grave:${m.person.id}`, (div, onClose) =>
        renderGraveCard(div, m.person, onClose)
      )
      gMarkers.push(gMarker)
      markerById.set(m.person.id, gMarker)
      allPoints.push({ lat: m.lat, lng: m.lng })
    })
  }

  const clusterer =
    mode === 'view' && gMarkers.length > 0
      ? new MarkerClusterer({
          map,
          markers: gMarkers,
          renderer: {
            render: ({ count, position }) => {
              const size = getClusterSize(count)
              return new gmaps.Marker({
                position,
                icon: {
                  url: createClusterSvgDataUrl(count),
                  scaledSize: new gmaps.Size(size, size),
                  anchor: new gmaps.Point(size / 2, size / 2)
                },
                zIndex: Number(gmaps.Marker.MAX_ZINDEX) + count
              })
            }
          }
        })
      : null

  // Nhà thờ họ — không gộp vào cụm
  let hallMarker: any = null
  if (hall) {
    hallMarker = new gmaps.Marker({
      map,
      position: { lat: hall.lat, lng: hall.lng },
      title: hall.name,
      zIndex: 500,
      icon: {
        url: hallIconUrl,
        scaledSize: new gmaps.Size(40, 48),
        anchor: new gmaps.Point(20, 48)
      }
    })
    if (mode === 'view') {
      bindMarkerEvents(hallMarker, 'hall', (div, onClose) =>
        renderHallCard(div, hall, onClose)
      )
    }
    allPoints.push({ lat: hall.lat, lng: hall.lng })
  }

  // Picker mode
  let pickerMarker: any = null
  const placePickerPin = (lat: number, lng: number, emit: boolean) => {
    const roundedLat = Math.round(lat * 1e6) / 1e6
    const roundedLng = Math.round(lng * 1e6) / 1e6
    if (!pickerMarker) {
      pickerMarker = new gmaps.Marker({
        map,
        position: { lat: roundedLat, lng: roundedLng },
        draggable: true,
        zIndex: 700,
        icon: {
          url: pickerIconUrl,
          scaledSize: new gmaps.Size(36, 44),
          anchor: new gmaps.Point(18, 44)
        }
      })
      pickerMarker.addListener('dragend', () => {
        const pos = pickerMarker.getPosition()
        if (!pos) return
        onPick?.(
          Math.round(pos.lat() * 1e6) / 1e6,
          Math.round(pos.lng() * 1e6) / 1e6
        )
      })
    } else {
      pickerMarker.setPosition({ lat: roundedLat, lng: roundedLng })
    }
    if (emit) {
      onPick?.(roundedLat, roundedLng)
    }
  }

  const fitAll = () => {
    if (allPoints.length === 0) {
      map.setCenter(VIETNAM_CENTER)
      map.setZoom(VIETNAM_ZOOM)
      return
    }
    if (allPoints.length === 1) {
      map.setCenter(allPoints[0])
      map.setZoom(17)
      return
    }
    const bounds = new gmaps.LatLngBounds()
    allPoints.forEach((pt) => bounds.extend(pt))
    map.fitBounds(bounds, 40)
  }

  if (mode === 'picker') {
    markers.forEach((m) => allPoints.push({ lat: m.lat, lng: m.lng }))
    if (initialPick) {
      placePickerPin(initialPick.lat, initialPick.lng, false)
      map.setCenter(initialPick)
      map.setZoom(17)
    } else if (hall) {
      map.setCenter({ lat: hall.lat, lng: hall.lng })
      map.setZoom(16)
    } else {
      fitAll()
    }
    map.addListener('click', (ev: any) => {
      if (!ev.latLng) return
      placePickerPin(ev.latLng.lat(), ev.latLng.lng(), true)
    })
  }

  const focusPerson = (personId: string) => {
    const gMarker = markerById.get(personId)
    const target = markers.find((m) => m.person.id === personId)
    if (!gMarker || !target) return
    map.setCenter({ lat: target.lat, lng: target.lng })
    map.setZoom(18)
    openCard(
      gMarker,
      `grave:${personId}`,
      (div, onClose) => renderGraveCard(div, target.person, onClose),
      true
    )
  }

  if (mode === 'view') {
    if (focusId && markerById.has(focusId)) {
      focusPerson(focusId)
    } else {
      fitAll()
    }
  }

  let userDot: any = null
  let userCircle: any = null
  const showUserLocation = (lat: number, lng: number, accuracy?: number) => {
    if (userDot) userDot.setMap(null)
    if (userCircle) userCircle.setMap(null)
    if (typeof accuracy === 'number' && accuracy > 0) {
      userCircle = new gmaps.Circle({
        map,
        center: { lat, lng },
        radius: accuracy,
        strokeColor: '#2563eb',
        strokeWeight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
        clickable: false
      })
    }
    userDot = new gmaps.Marker({
      map,
      position: { lat, lng },
      clickable: false,
      icon: {
        path: gmaps.SymbolPath.CIRCLE,
        scale: 7,
        fillColor: '#2563eb',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 2.5
      }
    })
    map.setCenter({ lat, lng })
    map.setZoom(Math.max(map.getZoom() || 16, 16))
  }

  function destroy() {
    if (destroyed) return
    destroyed = true
    closeCard()
    authFailureListeners.delete(handleAuthFail)
    document.removeEventListener('keydown', onDocumentKeyDown)
    if (clusterer) {
      clusterer.clearMarkers()
      ;(clusterer as unknown as { setMap?: (m: unknown) => void }).setMap?.(
        null
      )
    }
    gMarkers.forEach((m) => m.setMap(null))
    if (hallMarker) hallMarker.setMap(null)
    if (pickerMarker) pickerMarker.setMap(null)
    if (userDot) userDot.setMap(null)
    if (userCircle) userCircle.setMap(null)
    container.innerHTML = ''
  }

  return {
    fitAll,
    focusPerson,
    showUserLocation,
    setPickedPoint: (lat, lng) => {
      placePickerPin(lat, lng, false)
      map.setCenter({ lat, lng })
      map.setZoom(Math.max(map.getZoom() || 16, 16))
    },
    invalidateSize: () => {
      gmaps.event.trigger(map, 'resize')
    },
    destroy
  }
}
