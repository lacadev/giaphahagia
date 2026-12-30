import { __, sprintf } from '@wordpress/i18n'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'

import type {
  MapAdapterHandle,
  MapAdapterOptions
} from '@/components/map/mapConfig'
import {
  createClusterHtml,
  createGravePinSvg,
  createHallPinSvg,
  createPickerPinSvg,
  getClusterSize
} from '@/components/map/mapIcons'

const VIETNAM_CENTER: [number, number] = [16.0, 107.5]
const VIETNAM_ZOOM = 6

function isCoarsePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  )
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

interface PinEntry {
  key: string
  offsetY: number
  getLatLng: () => L.LatLngExpression
  mountFn: (div: HTMLElement, onClose: () => void) => () => void
}

export function createLeafletAdapter(
  options: MapAdapterOptions
): MapAdapterHandle {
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
    renderHallCard
  } = options

  const map = L.map(container, {
    center: VIETNAM_CENTER,
    zoom: VIETNAM_ZOOM,
    zoomControl: true
  })

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
  }).addTo(map)

  let activePopup: L.Popup | null = null
  let activeUnmount: (() => void) | null = null
  let activeKey: string | null = null
  let pinned = false
  let lastOpenTs = 0
  let ignorePinLeaveUntil = 0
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
    const wasOpen = Boolean(activePopup || activeKey)
    if (activePopup) {
      map.closePopup(activePopup)
      activePopup = null
    }
    if (activeUnmount) {
      activeUnmount()
      activeUnmount = null
    }
    activeKey = null
    pinned = false
    if (wasOpen) {
      onCardVisibilityChange?.(false)
    }
  }

  const openCard = (
    latLng: L.LatLngExpression,
    key: string,
    offsetY: number,
    mountFn: (div: HTMLElement, onClose: () => void) => () => void,
    shouldPin: boolean
  ) => {
    clearTimers()
    if (activeKey === key && activePopup) {
      if (shouldPin) pinned = true
      lastOpenTs = Date.now()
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
    lastOpenTs = Date.now()
    ignorePinLeaveUntil = Date.now() + 450

    const cardWidth = Math.max(
      220,
      Math.min(300, (container.clientWidth || 332) - 32)
    )
    div.style.width = `${cardWidth}px`
    const popup = L.popup({
      closeButton: false,
      autoClose: false,
      closeOnClick: false,
      autoPan: true,
      autoPanPaddingTopLeft: L.point(16, 16),
      autoPanPaddingBottomRight: L.point(16, 16),
      offset: L.point(0, offsetY),
      minWidth: cardWidth,
      maxWidth: cardWidth,
      className: 'gp-map-popup'
    })
      .setLatLng(latLng)
      .setContent(div)
      .openOn(map)
    onCardVisibilityChange?.(true)

    const popupEl = popup.getElement()
    if (popupEl) {
      popupEl.addEventListener('mouseenter', () => {
        if (closeTimer !== null) {
          window.clearTimeout(closeTimer)
          closeTimer = null
        }
      })
      popupEl.addEventListener('mouseleave', () => {
        if (!pinned) {
          closeTimer = window.setTimeout(() => {
            closeCard()
          }, 300)
        }
      })
    }

    window.requestAnimationFrame(() => {
      if (activePopup === popup) {
        popup.update()
      }
    })

    activePopup = popup
    if (key.startsWith('grave:')) {
      onMarkerOpen?.(key.slice(6))
    }
  }

  const onDocumentKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && activePopup) {
      ev.stopPropagation()
      closeCard()
    }
  }
  document.addEventListener('keydown', onDocumentKeyDown, true)

  map.on('click', () => {
    if (mode === 'view' && activePopup && Date.now() - lastOpenTs > 150) {
      closeCard()
    }
  })

  // Danh bạ pin cho event delegation (chạy ổn định cả sau khi cluster mở/gom)
  const pinEntries = new Map<string, PinEntry>()

  const resolvePinEntry = (target: EventTarget | null): PinEntry | null => {
    if (!(target instanceof Element)) return null
    const pinBtn = target.closest('[data-gp-pin-key]')
    if (!pinBtn) return null
    const key = pinBtn.getAttribute('data-gp-pin-key')
    if (!key) return null
    return pinEntries.get(key) ?? null
  }

  const onContainerMouseOver = (ev: MouseEvent) => {
    if (mode !== 'view' || isCoarsePointer()) return
    const entry = resolvePinEntry(ev.target)
    if (!entry) return
    if (closeTimer !== null) {
      window.clearTimeout(closeTimer)
      closeTimer = null
    }
    if (activeKey === entry.key) return
    if (openTimer !== null) window.clearTimeout(openTimer)
    openTimer = window.setTimeout(() => {
      openCard(
        entry.getLatLng(),
        entry.key,
        entry.offsetY,
        entry.mountFn,
        false
      )
    }, 150)
  }

  const onContainerMouseOut = (ev: MouseEvent) => {
    if (mode !== 'view' || isCoarsePointer()) return
    const entry = resolvePinEntry(ev.target)
    if (!entry) return
    // Bỏ qua nếu chuột vẫn di chuyển bên trong cùng pin
    if (
      ev.relatedTarget instanceof Element &&
      ev.relatedTarget.closest(`[data-gp-pin-key="${entry.key}"]`)
    ) {
      return
    }
    if (openTimer !== null) {
      window.clearTimeout(openTimer)
      openTimer = null
    }
    if (Date.now() < ignorePinLeaveUntil) return
    if (!pinned && activeKey === entry.key) {
      closeTimer = window.setTimeout(() => {
        closeCard()
      }, 300)
    }
  }

  const onContainerKeyDown = (ev: KeyboardEvent) => {
    if (mode !== 'view') return
    if (ev.key !== 'Enter' && ev.key !== ' ') return
    const entry = resolvePinEntry(ev.target)
    if (!entry) return
    ev.preventDefault()
    ev.stopPropagation()
    openCard(entry.getLatLng(), entry.key, entry.offsetY, entry.mountFn, true)
  }

  let touchStartPos: { x: number; y: number; key: string } | null = null
  const onContainerTouchStart = (ev: TouchEvent) => {
    if (mode !== 'view' || ev.touches.length !== 1) return
    const entry = resolvePinEntry(ev.target)
    if (!entry) {
      touchStartPos = null
      return
    }
    touchStartPos = {
      x: ev.touches[0].clientX,
      y: ev.touches[0].clientY,
      key: entry.key
    }
  }

  const onContainerTouchEnd = (ev: TouchEvent) => {
    if (mode !== 'view' || !touchStartPos || ev.changedTouches.length === 0) {
      return
    }
    const touch = ev.changedTouches[0]
    const dx = Math.abs(touch.clientX - touchStartPos.x)
    const dy = Math.abs(touch.clientY - touchStartPos.y)
    const entry = pinEntries.get(touchStartPos.key)
    touchStartPos = null
    if (entry && dx < 12 && dy < 12) {
      ev.preventDefault()
      openCard(entry.getLatLng(), entry.key, entry.offsetY, entry.mountFn, true)
    }
  }

  container.addEventListener('mouseover', onContainerMouseOver)
  container.addEventListener('mouseout', onContainerMouseOut)
  container.addEventListener('keydown', onContainerKeyDown)
  container.addEventListener('touchstart', onContainerTouchStart, {
    capture: true,
    passive: true
  })
  container.addEventListener('touchend', onContainerTouchEnd, {
    capture: true,
    passive: false
  })

  // Cluster group cho các mộ phần
  const clusterGroup = new MarkerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 50,
    iconCreateFunction: (cluster) => {
      const count = cluster.getChildCount()
      const size = getClusterSize(count)
      return L.divIcon({
        html: `<div data-gp-cluster-count="${count}">${createClusterHtml(
          count
        )}</div>`,
        className: 'gp-map-cluster-icon',
        iconSize: L.point(size, size),
        iconAnchor: L.point(size / 2, size / 2)
      })
    },
    clusterLabel: (cluster) =>
      sprintf(
        /* translators: %d: số mộ trong cụm */
        __('Cụm %d mộ phần', 'laca'),
        cluster.getChildCount()
      )
  })

  const markerById = new Map<string, L.Marker>()
  const gravePinSvg = createGravePinSvg()
  const allPoints: L.LatLngTuple[] = []

  if (mode === 'view') {
    markers.forEach((m) => {
      const pinKey = `grave:${m.person.id}`
      const ariaLabel = sprintf(
        /* translators: %s: họ tên thành viên */
        __('%s — mộ phần', 'laca'),
        m.person.full_name
      )
      const icon = L.divIcon({
        html: `<span class="gp-map-pin-btn" role="button" tabindex="0" aria-label="${escapeAttr(
          ariaLabel
        )}" data-gp-pin-key="${escapeAttr(
          pinKey
        )}" data-gp-marker-type="grave" data-gp-person-id="${escapeAttr(
          m.person.id
        )}">${gravePinSvg}</span>`,
        className: 'gp-map-pin-icon',
        iconSize: L.point(32, 40),
        iconAnchor: L.point(16, 40)
      })
      const marker = L.marker([m.lat, m.lng], {
        icon,
        keyboard: false,
        alt: ariaLabel
      })
      const entry: PinEntry = {
        key: pinKey,
        offsetY: -38,
        getLatLng: () => marker.getLatLng(),
        mountFn: (div, onClose) => renderGraveCard(div, m.person, onClose)
      }
      pinEntries.set(pinKey, entry)
      marker.on('click', (ev: L.LeafletMouseEvent) => {
        if (ev.originalEvent) {
          L.DomEvent.stopPropagation(ev.originalEvent)
        }
        L.DomEvent.stopPropagation(ev)
        openCard(
          entry.getLatLng(),
          entry.key,
          entry.offsetY,
          entry.mountFn,
          true
        )
      })
      clusterGroup.addLayer(marker)
      markerById.set(m.person.id, marker)
      allPoints.push([m.lat, m.lng])
    })

    map.addLayer(clusterGroup as unknown as L.Layer)
  }

  // Nhà thờ họ — KHÔNG gộp vào cụm
  if (hall) {
    const hallPinKey = 'hall'
    const hallIcon = L.divIcon({
      html: `<span class="gp-map-pin-btn" role="button" tabindex="0" aria-label="${escapeAttr(
        hall.name
      )}" data-gp-pin-key="${hallPinKey}" data-gp-marker-type="hall">${createHallPinSvg()}</span>`,
      className: 'gp-map-pin-icon',
      iconSize: L.point(40, 48),
      iconAnchor: L.point(20, 48)
    })
    const hallMarker = L.marker([hall.lat, hall.lng], {
      icon: hallIcon,
      keyboard: false,
      zIndexOffset: 500,
      alt: hall.name
    })
    if (mode === 'view') {
      const entry: PinEntry = {
        key: hallPinKey,
        offsetY: -46,
        getLatLng: () => hallMarker.getLatLng(),
        mountFn: (div, onClose) => renderHallCard(div, hall, onClose)
      }
      pinEntries.set(hallPinKey, entry)
      hallMarker.on('click', (ev: L.LeafletMouseEvent) => {
        if (ev.originalEvent) {
          L.DomEvent.stopPropagation(ev.originalEvent)
        }
        L.DomEvent.stopPropagation(ev)
        openCard(
          entry.getLatLng(),
          entry.key,
          entry.offsetY,
          entry.mountFn,
          true
        )
      })
    }
    hallMarker.addTo(map)
    allPoints.push([hall.lat, hall.lng])
  }

  // Chế độ chọn toạ độ (picker)
  let pickerMarker: L.Marker | null = null
  const placePickerPin = (lat: number, lng: number, emit: boolean) => {
    const roundedLat = Math.round(lat * 1e6) / 1e6
    const roundedLng = Math.round(lng * 1e6) / 1e6
    if (!pickerMarker) {
      const pickIcon = L.divIcon({
        html: `<span class="gp-map-pin-btn" data-gp-marker-type="picker">${createPickerPinSvg()}</span>`,
        className: 'gp-map-pin-icon',
        iconSize: L.point(36, 44),
        iconAnchor: L.point(18, 44)
      })
      pickerMarker = L.marker([roundedLat, roundedLng], {
        icon: pickIcon,
        draggable: true,
        zIndexOffset: 700
      }).addTo(map)
      pickerMarker.on('dragend', () => {
        if (!pickerMarker) return
        const pos = pickerMarker.getLatLng()
        onPick?.(
          Math.round(pos.lat * 1e6) / 1e6,
          Math.round(pos.lng * 1e6) / 1e6
        )
      })
    } else {
      pickerMarker.setLatLng([roundedLat, roundedLng])
    }
    if (emit) {
      onPick?.(roundedLat, roundedLng)
    }
  }

  if (mode === 'picker') {
    markers.forEach((m) => {
      allPoints.push([m.lat, m.lng])
      L.circleMarker([m.lat, m.lng], {
        radius: 5,
        color: '#fffdf8',
        weight: 1.5,
        fillColor: '#7c4a2d',
        fillOpacity: 0.75
      }).addTo(map)
    })

    if (initialPick) {
      placePickerPin(initialPick.lat, initialPick.lng, false)
      map.setView([initialPick.lat, initialPick.lng], 17, { animate: false })
    } else if (hall) {
      map.setView([hall.lat, hall.lng], 16, { animate: false })
    } else if (allPoints.length === 1) {
      map.setView(allPoints[0], 17, { animate: false })
    } else if (allPoints.length > 1) {
      map.fitBounds(L.latLngBounds(allPoints), {
        padding: [40, 40],
        maxZoom: 17
      })
    } else {
      map.setView(VIETNAM_CENTER, VIETNAM_ZOOM, { animate: false })
    }

    map.on('click', (ev: L.LeafletMouseEvent) => {
      placePickerPin(ev.latlng.lat, ev.latlng.lng, true)
    })
  }

  const fitAll = () => {
    if (allPoints.length === 0) {
      map.setView(VIETNAM_CENTER, VIETNAM_ZOOM)
      return
    }
    if (allPoints.length === 1) {
      map.setView(allPoints[0], 17)
      return
    }
    map.fitBounds(L.latLngBounds(allPoints), {
      padding: [40, 40],
      maxZoom: 18
    })
  }

  const focusPerson = (personId: string) => {
    const marker = markerById.get(personId)
    if (!marker) return
    const target = markers.find((m) => m.person.id === personId)
    if (!target) return
    map.setView(marker.getLatLng(), 18, { animate: false })
    clusterGroup.zoomToShowLayer(marker, () => {
      openCard(
        marker.getLatLng(),
        `grave:${personId}`,
        -38,
        (div, onClose) => renderGraveCard(div, target.person, onClose),
        true
      )
    })
  }

  if (mode === 'view') {
    if (focusId && markerById.has(focusId)) {
      focusPerson(focusId)
    } else {
      fitAll()
    }
  }

  let userDot: L.CircleMarker | null = null
  let userAccuracyCircle: L.Circle | null = null
  const showUserLocation = (lat: number, lng: number, accuracy?: number) => {
    if (userDot) map.removeLayer(userDot)
    if (userAccuracyCircle) map.removeLayer(userAccuracyCircle)
    if (typeof accuracy === 'number' && accuracy > 0) {
      userAccuracyCircle = L.circle([lat, lng], {
        radius: accuracy,
        color: '#2563eb',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
        interactive: false
      }).addTo(map)
    }
    userDot = L.circleMarker([lat, lng], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#2563eb',
      fillOpacity: 1,
      interactive: false
    }).addTo(map)
    map.setView([lat, lng], Math.max(map.getZoom(), 16))
  }

  return {
    fitAll,
    focusPerson,
    showUserLocation,
    setPickedPoint: (lat, lng) => {
      placePickerPin(lat, lng, false)
      map.setView([lat, lng], Math.max(map.getZoom(), 16))
    },
    invalidateSize: () => {
      map.invalidateSize()
    },
    destroy: () => {
      closeCard()
      document.removeEventListener('keydown', onDocumentKeyDown, true)
      container.removeEventListener('mouseover', onContainerMouseOver)
      container.removeEventListener('mouseout', onContainerMouseOut)
      container.removeEventListener('keydown', onContainerKeyDown)
      container.removeEventListener('touchstart', onContainerTouchStart, true)
      container.removeEventListener('touchend', onContainerTouchEnd, true)
      map.remove()
    }
  }
}
