import type { Message } from '@ag-ui/client'
import type { Conflict } from '@/lib/api'

export type Item = {
  id: number
  title: string
  list?: string
  status?: 'todo' | 'done'
  priority?: 'low' | 'medium' | 'high'
  due_date?: string
  due_time?: string
  planned_date?: string
  start_time?: string
  start_at?: string
  end_at?: string
  remind_at?: string
  location?: string
}

/** A change the assistant made. */
export type Change = {
  action: string
  kind: 'task' | 'event' | 'list' | 'reminder' | 'plan'
  item: Item
  change_set_id: number | null
  conflicts?: Conflict[]
  remind_at?: string
  /** What happened to each task of a plan. */
  lines?: string[]
}

/** Something it looked up. */
export type Found = {
  tasks?: Item[]
  events?: Item[]
  reminders?: Item[]
  free?: { start: string; end: string }[]
  total?: number
}

export type Block =
  | { type: 'user'; id: string; text: string }
  | { type: 'text'; id: string; text: string }
  | { type: 'change'; id: string; change: Change }
  | { type: 'found'; id: string; found: Found }
  | { type: 'rejected'; id: string }

function parse(content: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(content)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const text = (content: unknown) => (typeof content === 'string' ? content.trim() : '')

/**
 * The messages as they are shown. Look-ups are often only a step on the way, so one is shown
 * when it is the last thing done and nothing was changed. Errors are left to the reply.
 */
export function toBlocks(messages: Readonly<Message>[]): Block[] {
  const blocks: Block[] = []
  let found: Extract<Block, { type: 'found' }> | null = null
  let foundAt = 0

  function endTurn() {
    if (found) blocks.splice(foundAt, 0, found)
    found = null
  }

  for (const message of messages) {
    if (message.role === 'user') {
      endTurn()
      blocks.push({ type: 'user', id: message.id, text: text(message.content) })
    } else if (message.role === 'assistant') {
      const words = text(message.content)
      if (words) blocks.push({ type: 'text', id: message.id, text: words })
    } else if (message.role === 'tool') {
      const result = parse(text(message.content))
      found = null
      if ('action' in result) {
        blocks.push({ type: 'change', id: message.id, change: result as Change })
      } else if ('answer' in result) {
        blocks.push({ type: 'user', id: message.id, text: String(result.answer) })
      } else if ('rejected' in result) {
        if (blocks.at(-1)?.type !== 'rejected') blocks.push({ type: 'rejected', id: message.id })
      } else if (['tasks', 'events', 'reminders', 'free'].some((name) => name in result)) {
        const changed = blocks.slice(lastUser(blocks)).some((block) => block.type === 'change')
        if (!changed) {
          found = { type: 'found', id: message.id, found: result as Found }
          foundAt = blocks.length
        }
      }
    }
  }
  endTurn()
  return blocks
}

const lastUser = (blocks: Block[]) => blocks.findLastIndex((block) => block.type === 'user') + 1

const working: [RegExp, string][] = [
  [/^propose_/, 'Planning…'],
  [/^list_|^find_/, 'Looking it up…'],
  [/^create_/, 'Adding…'],
  [/^delete_/, 'Deleting…'],
  [/^(update|complete|rename|set|apply)_/, 'Saving…'],
]

/** What the assistant is doing now, from the last tool call without a result. */
export function describeWork(messages: Readonly<Message>[]): string {
  const last = messages.at(-1)
  const name = last?.role === 'assistant' ? last.toolCalls?.at(-1)?.function.name : undefined
  return working.find(([pattern]) => name && pattern.test(name))?.[1] ?? 'Thinking…'
}
