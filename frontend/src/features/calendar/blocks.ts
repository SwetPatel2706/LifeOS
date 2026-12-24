import type { BlockKind, Calendar, CalendarEvent, Task } from '@/lib/api'
import { addMinutes } from '@/lib/format'

/** How long a task without a duration takes. The scheduler uses the same number. */
export const DEFAULT_MINUTES = 60

export type Block = {
  key: string
  kind: BlockKind
  title: string
  start: string
  end: string
  done: boolean
  overlaps: boolean
  event?: CalendarEvent
  task?: Task
}

export const blockKey = (kind: BlockKind, id: number) => `${kind}-${id}`

/** Events and timed tasks in one form, marking those that overlap. Finished tasks take no time. */
export function toBlocks({ events, tasks }: Calendar): Block[] {
  const blocks: Block[] = [
    ...events.map((event) => ({
      key: blockKey('event', event.id),
      kind: 'event' as const,
      title: event.title,
      start: event.start_at.slice(0, 16),
      end: event.end_at.slice(0, 16),
      done: false,
      overlaps: false,
      event,
    })),
    ...tasks.map((task) => {
      const start = `${task.planned_date}T${task.start_time?.slice(0, 5)}`
      return {
        key: blockKey('task', task.id),
        kind: 'task' as const,
        title: task.title,
        start,
        end: addMinutes(start, task.duration_min ?? DEFAULT_MINUTES),
        done: task.status === 'done',
        overlaps: false,
        task,
      }
    }),
  ]
  const active = blocks.filter((block) => !block.done)
  for (const block of active) {
    block.overlaps = active.some(
      (other) => other !== block && other.start < block.end && block.start < other.end,
    )
  }
  return blocks
}

/** In the order of the day. */
export const inOrder = (blocks: Block[]) =>
  blocks.toSorted((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
