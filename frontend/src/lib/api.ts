import type { Interrupt, Message } from '@ag-ui/client'

export type Priority = 'none' | 'low' | 'medium' | 'high'

export type Task = {
  id: number
  list_id: number
  parent_id: number | null
  parent_title: string | null
  title: string
  description: string
  status: 'todo' | 'done'
  priority: Priority
  due_date: string | null
  due_time: string | null
  planned_date: string | null
  start_time: string | null
  duration_min: number | null
  overdue: boolean
  subtasks_done: number
  subtasks_total: number
}

export type TaskDetail = Task & { subtasks: Task[] }

export type TaskFields = Partial<
  Pick<
    Task,
    | 'title'
    | 'list_id'
    | 'parent_id'
    | 'description'
    | 'status'
    | 'priority'
    | 'due_date'
    | 'due_time'
    | 'planned_date'
    | 'start_time'
    | 'duration_min'
  >
> & { complete_subtasks?: boolean }

export type TaskList = {
  id: number
  name: string
  is_inbox: boolean
  open_count: number
  total_count: number
}

export type Meta = {
  timezone: string
  today: string
  working_days: number[]
  work_start: string
  work_end: string
  counts: { today: number; upcoming: number; overdue: number }
}

export type Activity = {
  id: number
  actor: 'user' | 'ai'
  summary: string
  created_at: string
  undone_at: string | null
  items: {
    entity_type: 'list' | 'task' | 'event' | 'reminder' | 'settings'
    entity_id: number
    label: string
    fields: { field: string; before: string | number | null; after: string | number | null }[]
  }[]
}

export type Chat = { id: string; title: string; updated_at: string }
export type ChatDetail = {
  id: string
  title: string
  messages: Message[]
  /** The question or approval that is still open. */
  interrupts: Interrupt[]
}

export type CalendarEvent = {
  id: number
  title: string
  description: string
  location: string
  /** Wall-clock times in the user's timezone, such as 2026-12-24T10:00:00. */
  start_at: string
  end_at: string
}

export type EventFields = Partial<Omit<CalendarEvent, 'id'>>
export type Calendar = { events: CalendarEvent[]; tasks: Task[] }
export type Reminder = {
  id: number
  /** Either a task or an event. */
  task_id: number | null
  event_id: number | null
  title: string
  list_name: string | null
  starts_at: string | null
  remind_at: string
  snoozed: boolean
  due: boolean
  /** Due, and it has not popped up yet. */
  new: boolean
}

export type ReminderTarget = { task_id: number } | { event_id: number }
export type Snooze = '10min' | '1hour' | 'tomorrow'

export type Settings = {
  /** Monday is 1. */
  working_days: number[]
  work_start: string
  work_end: string
  default_reminder_min: number
  ask_every_change: boolean
}

export type BlockKind = 'event' | 'task'
export type Slot = { start: string; end: string }
export type Conflict = { title: string; minutes: number }

export type PlanBlock = {
  kind: BlockKind
  id: number
  title: string
  start: string
  end: string
  change: string | null
}

type PlanItem = { task_id: number; title: string; due_date: string | null; due_time: string | null }

export type PlanMove = PlanItem & {
  change: 'placed' | 'moved' | 'extended' | 'postponed'
  before_slot: Slot | null
  /** Null when it moves to tomorrow. */
  after_slot: Slot | null
  /** It would end after its deadline. */
  late: boolean
}

/** A task that does not fit today. */
export type PlanLeft = PlanItem & { late: boolean; late_tomorrow: boolean }

export type Plan = {
  /** Null when there is nothing to apply. */
  id: number | null
  title: string
  reason: string
  moves: PlanMove[]
  left: PlanLeft[]
  current: PlanBlock[]
  proposed: PlanBlock[]
}

/** Empty: plan the day. With a task: give it more time, or move it to tomorrow. */
export type PlanRequest = { task_id?: number; more_minutes?: number; tomorrow?: boolean }

export type Written = { id: number; change_set_id: number | null; conflicts: Conflict[] }

export type View =
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | 'all'
  | 'attention'
  | 'unscheduled'
export type TaskQuery = { view?: View; list_id?: number; q?: string }

export class ApiError extends Error {
  status: number
  code: string
  details: Record<string, unknown>

  constructor(status: number, body: Record<string, unknown>) {
    super(
      typeof body.message === 'string'
        ? body.message
        : status >= 500 || status === 0
          ? 'LifeOS cannot reach its server. Check that it is running, then try again.'
          : `Request failed (${status})`,
    )
    this.status = status
    this.code = typeof body.code === 'string' ? body.code : 'error'
    this.details = body
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, {})
  })
  if (!response.ok) {
    throw new ApiError(response.status, await response.json().catch(() => ({})))
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export const api = {
  meta: () => request<Meta>('GET', '/meta'),
  lists: () => request<TaskList[]>('GET', '/lists'),
  tasks: (query: TaskQuery) => {
    const params = new URLSearchParams(
      Object.entries(query).map(([key, value]) => [key, String(value)]),
    )
    return request<Task[]>('GET', `/tasks?${params}`)
  },
  task: (id: number) => request<TaskDetail>('GET', `/tasks/${id}`),
  activity: (actor?: 'user' | 'ai') =>
    request<Activity[]>('GET', actor ? `/activity?actor=${actor}` : '/activity'),

  chats: () => request<Chat[]>('GET', '/assistant/conversations'),
  chat: (id: string) => request<ChatDetail>('GET', `/assistant/conversations/${id}`),

  calendar: (start: string, end: string) =>
    request<Calendar>('GET', `/calendar?${new URLSearchParams({ start, end })}`),
  nextSlot: (kind: BlockKind, id: number) =>
    request<Slot | null>('GET', `/calendar/next-slot?kind=${kind}&id=${id}`),

  proposePlan: (body: PlanRequest) => request<Plan>('POST', '/plans', body),
  applyPlan: (id: number, tomorrow: number[]) =>
    request<Written>('POST', `/plans/${id}/apply`, { tomorrow }),

  reminders: () => request<Reminder[]>('GET', '/reminders'),
  setReminder: (target: ReminderTarget, remind_at?: string) =>
    request<Written>('POST', '/reminders', { ...target, remind_at }),
  finishReminder: (id: number, complete_subtasks?: boolean) =>
    request<Written>('POST', `/reminders/${id}/done`, { complete_subtasks }),
  snoozeReminder: (id: number, until: Snooze) =>
    request<Written>('POST', `/reminders/${id}/snooze`, { until }),
  remindersShown: (ids: number[]) => request<void>('POST', '/reminders/shown', { ids }),
  deleteReminder: (id: number) => request<Written>('DELETE', `/reminders/${id}`),

  settings: () => request<Settings>('GET', '/settings'),
  updateSettings: (fields: Partial<Settings>) => request<Written>('PATCH', '/settings', fields),

  event: (id: number) => request<CalendarEvent>('GET', `/events/${id}`),
  createEvent: (fields: EventFields & { remind?: boolean }) => request<Written>('POST', '/events', fields),
  updateEvent: (id: number, fields: EventFields) =>
    request<Written>('PATCH', `/events/${id}`, fields),
  deleteEvent: (id: number) => request<Written>('DELETE', `/events/${id}`),
  createTask: (fields: TaskFields) => request<Written>('POST', '/tasks', fields),
  updateTask: (id: number, fields: TaskFields) => request<Written>('PATCH', `/tasks/${id}`, fields),
  deleteTask: (id: number) => request<Written>('DELETE', `/tasks/${id}`),
  createList: (name: string) => request<Written>('POST', '/lists', { name }),
  renameList: (id: number, name: string) => request<Written>('PATCH', `/lists/${id}`, { name }),
  deleteList: (id: number, tasks: 'move' | 'delete') =>
    request<Written>('DELETE', `/lists/${id}?tasks=${tasks}`),
  undo: (id: number, force = false) => request<void>('POST', `/activity/${id}/undo`, { force }),
}
