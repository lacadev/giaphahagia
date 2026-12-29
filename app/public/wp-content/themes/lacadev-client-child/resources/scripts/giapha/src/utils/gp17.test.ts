import { describe, expect, test } from 'bun:test'

import {
  AVATAR_CROP_OUTPUT_SIZE,
  computeCropDrawParams,
  computeRotatedBounds,
  normalizeRotation
} from '@/utils/avatarCrop'
import {
  buildGravePhotoStrip,
  checkGravePhotoAddLimit,
  GRAVE_STRIP_MAX_THUMBS,
  MAX_GRAVE_PHOTOS,
  movePhotoInList
} from '@/utils/gravePhotos'

describe('GP-17 K2 — Avatar crop-to-canvas pure math', () => {
  test('normalizeRotation wraps negative and >=360 angles into [0, 360)', () => {
    expect(normalizeRotation(0)).toBe(0)
    expect(normalizeRotation(90)).toBe(90)
    expect(normalizeRotation(360)).toBe(0)
    expect(normalizeRotation(450)).toBe(90)
    expect(normalizeRotation(-90)).toBe(270)
    expect(normalizeRotation(Number.NaN)).toBe(0)
  })

  test('computeRotatedBounds swaps width/height at 90° and 270°', () => {
    expect(computeRotatedBounds(300, 600, 0)).toEqual({
      width: 300,
      height: 600
    })
    expect(computeRotatedBounds(300, 600, 90)).toEqual({
      width: 600,
      height: 300
    })
    expect(computeRotatedBounds(300, 600, 180)).toEqual({
      width: 300,
      height: 600
    })
    expect(computeRotatedBounds(300, 600, 270)).toEqual({
      width: 600,
      height: 300
    })
  })

  test('computeCropDrawParams produces clamped 512×512 params for portrait and rotated photos', () => {
    const portrait = computeCropDrawParams(
      300,
      600,
      { x: 0, y: 120, width: 300, height: 300 },
      0
    )
    expect(portrait).toEqual({
      rotatedWidth: 300,
      rotatedHeight: 600,
      cropX: 0,
      cropY: 120,
      cropWidth: 300,
      cropHeight: 300,
      outputSize: AVATAR_CROP_OUTPUT_SIZE
    })

    // Out-of-bounds crop is safely clamped inside rotated bounding box
    const rotated = computeCropDrawParams(
      300,
      600,
      { x: -20, y: 250, width: 400, height: 400 },
      90
    )
    expect(rotated.rotatedWidth).toBe(600)
    expect(rotated.rotatedHeight).toBe(300)
    expect(rotated.cropX).toBe(0)
    expect(rotated.cropY).toBe(0)
    expect(rotated.cropWidth).toBe(400)
    expect(rotated.cropHeight).toBe(300)
    expect(rotated.outputSize).toBe(512)
  })
})

describe('GP-17 K4 — Grave photos client limit, +N strip, and reordering', () => {
  test('checkGravePhotoAddLimit enforces 10-photo cap accurately', () => {
    expect(checkGravePhotoAddLimit(0, 3)).toEqual({
      ok: true,
      remaining: 10,
      acceptedCount: 3,
      overflowCount: 0
    })
    expect(checkGravePhotoAddLimit(7, 3)).toEqual({
      ok: true,
      remaining: 3,
      acceptedCount: 3,
      overflowCount: 0
    })
    expect(checkGravePhotoAddLimit(8, 3)).toEqual({
      ok: false,
      remaining: 2,
      acceptedCount: 2,
      overflowCount: 1
    })
    expect(checkGravePhotoAddLimit(MAX_GRAVE_PHOTOS, 1)).toEqual({
      ok: false,
      remaining: 0,
      acceptedCount: 0,
      overflowCount: 1
    })
  })

  test('buildGravePhotoStrip shows hero only for 1 photo, up to 4 thumbs, and +N on last thumb', () => {
    expect(buildGravePhotoStrip([])).toEqual({ hero: null, thumbs: [] })
    expect(buildGravePhotoStrip(['p1'])).toEqual({ hero: 'p1', thumbs: [] })

    const three = buildGravePhotoStrip(['p1', 'p2', 'p3'])
    expect(three.hero).toBe('p1')
    expect(three.thumbs).toEqual([
      { item: 'p2', index: 1, extraCount: 0 },
      { item: 'p3', index: 2, extraCount: 0 }
    ])

    // Exactly 5 photos: hero + 4 thumbs, no +N badge
    const five = buildGravePhotoStrip(['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(five.thumbs).toHaveLength(GRAVE_STRIP_MAX_THUMBS)
    expect(five.thumbs[3]).toEqual({ item: 'p5', index: 4, extraCount: 0 })

    // 7 photos: hero + 4 thumbs, last thumb shows +2
    const seven = buildGravePhotoStrip([
      'p1',
      'p2',
      'p3',
      'p4',
      'p5',
      'p6',
      'p7'
    ])
    expect(seven.hero).toBe('p1')
    expect(seven.thumbs).toHaveLength(4)
    expect(seven.thumbs.map((t) => t.index)).toEqual([1, 2, 3, 4])
    expect(seven.thumbs.map((t) => t.extraCount)).toEqual([0, 0, 0, 2])
  })

  test('movePhotoInList shifts items up/down and leaves out-of-bounds unchanged', () => {
    const list = ['a', 'b', 'c']
    expect(movePhotoInList(list, 1, 'up')).toEqual(['b', 'a', 'c'])
    expect(movePhotoInList(list, 1, 'down')).toEqual(['a', 'c', 'b'])
    expect(movePhotoInList(list, 0, 'up')).toEqual(['a', 'b', 'c'])
    expect(movePhotoInList(list, 2, 'down')).toEqual(['a', 'b', 'c'])
  })
})
