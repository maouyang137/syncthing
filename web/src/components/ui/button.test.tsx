import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Button } from './button'
import { Icon } from '@/components/shared/icons'

afterEach(cleanup)

it('preserves the label and variant styling while loading disabled', () => {
  render(<Button variant="danger-outline" loading disabled><Icon name="power" />停止服务</Button>)
  const button = screen.getByRole('button', { name: '停止服务' })
  expect(button.getAttribute('data-variant')).toBe('danger-outline')
  expect(button.querySelector('[data-slot="button-spinner"]')).not.toBeNull()
  expect(button.querySelector('svg:first-child')?.getAttribute('data-slot')).toBe('button-spinner')
  expect(button.className).toContain('opacity-100')
  expect(button.className).toContain('data-[loading=true]:disabled:opacity-100')
  expect(button.className).toContain('[&>svg:nth-of-type(2)]:hidden')
  expect(button.className).not.toContain('text-transparent')
})
