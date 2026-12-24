// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ApprovalCard } from './ApprovalCard'

afterEach(cleanup)

test.each([
  ['Approve', true],
  ['Reject', false],
])('%s reports the decision once', (name, approved) => {
  const onDecide = vi.fn()
  render(<ApprovalCard title="buy milk" onDecide={onDecide} />)

  const button = screen.getByRole('button', { name })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(onDecide).toHaveBeenCalledExactlyOnceWith(approved)
})
