import { expect, test } from 'vitest'
import type { CalendarEvent, Task } from '@/lib/api'
import { toBlocks } from './blocks'

const event = (id: number, start: string, end: string) =>
  ({ id, title: `Event ${id}`, start_at: `${start}:00`, end_at: `${end}:00` }) as CalendarEvent

const task = (id: number, time: string, fields: Partial<Task> = {}) =>
  ({
    id,
    title: `Task ${id}`,
    planned_date: '2026-01-05',
    start_time: `${time}:00`,
    duration_min: null,
    status: 'todo',
    ...fields,
  }) as Task

test('a task without a duration takes an hour, across midnight too', () => {
  const [block] = toBlocks({ events: [], tasks: [task(1, '23:30')] })
  expect([block.start, block.end]).toEqual(['2026-01-05T23:30', '2026-01-06T00:30'])
})

test('marks what overlaps, not what only touches', () => {
  const blocks = toBlocks({
    events: [event(1, '2026-01-05T10:00', '2026-01-05T11:00')],
    tasks: [task(1, '11:00'), task(2, '10:30', { duration_min: 15 })],
  })
  expect(blocks.map((block) => [block.key, block.overlaps])).toEqual([
    ['event-1', true],
    ['task-1', false],
    ['task-2', true],
  ])
})

test('a finished task does not overlap anything', () => {
  const blocks = toBlocks({
    events: [event(1, '2026-01-05T10:00', '2026-01-05T11:00')],
    tasks: [task(1, '10:00', { status: 'done' })],
  })
  expect(blocks.some((block) => block.overlaps)).toBe(false)
})
