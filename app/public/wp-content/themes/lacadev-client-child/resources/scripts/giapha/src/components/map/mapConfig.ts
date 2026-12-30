import {
  getAppConfig,
  type HallMapConfig,
  type MapBootConfig
} from '@/lib/config'
import type { Person } from '@/types'

export type HallMarker = HallMapConfig

export interface GraveMarker {
  person: Person
  lat: number
  lng: number
}

export interface MapAdapterHandle {
  fitAll: () => void
  focusPerson: (personId: string) => void
  showUserLocation: (lat: number, lng: number, accuracy?: number) => void
  setPickedPoint: (lat: number, lng: number) => void
  invalidateSize: () => void
  destroy: () => void
}

export interface MapAdapterOptions {
  container: HTMLDivElement
  markers: GraveMarker[]
  hall: HallMarker | null
  focusId?: string
  mode: 'view' | 'picker'
  initialPick?: { lat: number; lng: number } | null
  onPick?: (lat: number, lng: number) => void
  onMarkerOpen?: (id: string) => void
  onCardVisibilityChange?: (open: boolean) => void
  renderGraveCard: (
    container: HTMLElement,
    person: Person,
    onClose: () => void
  ) => () => void
  renderHallCard: (
    container: HTMLElement,
    hall: HallMarker,
    onClose: () => void
  ) => () => void
  onFallbackToOsm?: () => void
  googleKey?: string
}

export function getMapConfig(): MapBootConfig {
  const cfg = getAppConfig()
  if (cfg.map) {
    return cfg.map
  }
  return {
    provider: 'osm',
    googleKey: '',
    hall: null
  }
}
