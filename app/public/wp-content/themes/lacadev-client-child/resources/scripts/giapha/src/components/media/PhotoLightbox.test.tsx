import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test
} from '@jest/globals'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import PhotoLightbox from '@/components/media/PhotoLightbox'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

describe('GP-17b — PhotoLightbox single vs multiple photos', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    // jsdom chưa cài sẵn HTMLDialogElement.showModal/close
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal() {
        this.setAttribute('open', '')
      }
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close() {
        this.removeAttribute('open')
      }
    }
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  test('1 ảnh: ẩn bộ đếm "1/1" và nút trái/phải, ảnh dùng object-contain không cắt tròn', () => {
    const onClose = jest.fn()
    act(() => {
      root.render(
        <PhotoLightbox
          photos={[
            {
              id: 'p1',
              url: 'https://example.test/avatar.webp',
              alt: 'Hà Quang Hồng'
            }
          ]}
          title='Hà Quang Hồng'
          onClose={onClose}
        />
      )
    })

    const dialog = container.querySelector('[data-testid="photo-lightbox"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.textContent).toContain('Hà Quang Hồng')

    expect(
      container.querySelector('[data-testid="photo-lightbox-counter"]')
    ).toBeNull()
    expect(
      container.querySelector('[data-testid="photo-lightbox-prev"]')
    ).toBeNull()
    expect(
      container.querySelector('[data-testid="photo-lightbox-next"]')
    ).toBeNull()

    const img = container.querySelector(
      '[data-testid="photo-lightbox-img"]'
    ) as HTMLImageElement | null
    expect(img).not.toBeNull()
    expect(img?.className).toContain('object-contain')
    expect(img?.className).not.toContain('rounded-full')
  })

  test('2+ ảnh: hiện bộ đếm và nút điều hướng trái/phải', () => {
    const onClose = jest.fn()
    act(() => {
      root.render(
        <PhotoLightbox
          photos={[
            { id: 'p1', url: 'https://example.test/1.webp', alt: 'Ảnh 1' },
            { id: 'p2', url: 'https://example.test/2.webp', alt: 'Ảnh 2' }
          ]}
          title='Lê Thị Bốn — Mộ phần'
          onClose={onClose}
        />
      )
    })

    const counter = container.querySelector(
      '[data-testid="photo-lightbox-counter"]'
    )
    expect(counter).not.toBeNull()
    expect(counter?.textContent).toBe('1/2')
    expect(
      container.querySelector('[data-testid="photo-lightbox-prev"]')
    ).not.toBeNull()
    expect(
      container.querySelector('[data-testid="photo-lightbox-next"]')
    ).not.toBeNull()
  })
})
