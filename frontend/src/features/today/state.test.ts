import { describe, expect, it } from 'vitest'
import type { Task } from '@/lib/api'
import type { Block } from '../calendar/blocks'
import { isCurrent, nowIndex, slipped } from './state'

const day = '2030-01-07'
const block = (title: string, start: string, end: string, extra: Partial<Block> = {}): Block => ({
  key: title,
  kind: 'task',
  title,
  start: `${day}T${start}`,
  end: `${day}T${end}`,
  done: false,
  overlaps: false,
  task: { planned_date: day } as Task,
  ...extra,
})
const at = (time: string) => `${day}T${time}`

describe('the state of the day', () => {
  it('a task is current from its start until its end', () => {
    const task = block('a', '13:00', '14:00')
    expect(['12:59', '13:00', '13:59', '14:00'].map((time) => isCurrent(task, at(time)))).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('events and finished tasks are never current or slipped', () => {
    const event = block('e', '13:00', '14:00', { kind: 'event', task: undefined })
    const done = block('d', '13:00', '14:00', { done: true })
    expect([event, done].some((each) => isCurrent(each, at('13:30')))).toBe(false)
    expect(slipped([event, done], at('15:00'))).toEqual([])
  })

  it('a task slips when its time ends, and only on its own day', () => {
    const task = block('a', '13:00', '14:00')
    const old = block('o', '00:00', '00:30', { task: { planned_date: '2030-01-06' } as Task })
    expect(slipped([old, task], at('13:59'))).toEqual([])
    expect(slipped([old, task], at('14:00'))).toEqual([task])
  })

  it('the now line sits before what has not ended', () => {
    const blocks = [block('a', '09:00', '10:00'), block('b', '13:00', '15:00')]
    expect(['08:00', '11:00', '13:40', '15:00'].map((time) => nowIndex(blocks, at(time)))).toEqual([
      0, 1, 1, 2,
    ])
  })
})
