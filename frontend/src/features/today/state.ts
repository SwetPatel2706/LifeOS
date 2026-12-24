import type { Task } from '@/lib/api'
import type { Block } from '../calendar/blocks'

export type TaskBlock = Block & { task: Task }

const open = (block: Block, today: string): block is TaskBlock =>
  !!block.task && !block.done && block.task.planned_date === today

/** The task to work on now. */
export const isCurrent = (block: Block, now: string): block is TaskBlock =>
  open(block, now.slice(0, 10)) && block.start <= now && now < block.end

/** Tasks whose time ended today without being done. */
export const slipped = (blocks: Block[], now: string): TaskBlock[] =>
  blocks.filter((block) => open(block, now.slice(0, 10))).filter((block) => block.end <= now)

/** Where the now line goes: before the first block that has not ended. */
export function nowIndex(blocks: Block[], now: string): number {
  const index = blocks.findIndex((block) => block.end > now)
  return index < 0 ? blocks.length : index
}
