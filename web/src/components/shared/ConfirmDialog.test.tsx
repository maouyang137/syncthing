import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { ConfirmOpts } from '@/store/ui'
import { ConfirmDialog } from './ConfirmDialog'

afterEach(cleanup)

it('hides the footer border only when requested', () => {
  const opts: ConfirmOpts = { title: '退出登录', hideFooterBorder: true }
  const { rerender } = render(<ConfirmDialog opts={opts} onClose={() => {}} />)
  const footer = screen.getByRole('button', { name: '确定' }).parentElement!

  expect(footer.className).toContain('border-t-0')
  expect(footer.className).not.toContain('border-t ')

  rerender(<ConfirmDialog opts={{ title: '确认' }} onClose={() => {}} />)
  expect(screen.getByRole('button', { name: '确定' }).parentElement?.className.split(' ')).toContain('border-t')
})
