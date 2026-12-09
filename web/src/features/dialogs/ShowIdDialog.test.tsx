import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import { applyScenario, getData } from '@/store/app'
import { ShowIdDialog } from './ShowIdDialog'

afterEach(cleanup)
beforeEach(() => applyScenario('S1'))

describe('device ID QR', () => {
  it.each([undefined, 'MFZWI3D-ONUGC4T-FON2GK4T-VORZSAYT-POJQSA3L-BOJZGK4T-UGFZGQ'])('encodes exactly the displayed local or remote ID (%s) with a quiet zone', (target) => {
    const displayedId = target ?? getData().id
    render(<ShowIdDialog target={target} onClose={vi.fn()} />)

    expect(screen.getByText(displayedId)).toBeDefined()
    const qr = screen.getByRole('img', { name: '设备 ID 二维码' })
    const expectedMarkup = renderToStaticMarkup(<QRCodeSVG value={displayedId} level="M" marginSize={4} />)
    const expected = new DOMParser().parseFromString(expectedMarkup, 'image/svg+xml').documentElement

    expect(qr.getAttribute('viewBox')).toBe(expected.getAttribute('viewBox'))
    expect(Array.from(qr.querySelectorAll('path'), (path) => path.getAttribute('d'))).toEqual(
      Array.from(expected.querySelectorAll('path'), (path) => path.getAttribute('d')),
    )
    expect(qr.querySelectorAll('path').length).toBeGreaterThan(0)
  })
})
