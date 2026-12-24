import type { Activity } from '@/lib/api'
import { formatBefore } from '@/lib/format'

export type Field = Activity['items'][number]['fields'][number]

const names: Record<string, string> = {
  title: 'Title',
  name: 'Name',
  list_id: 'List',
  status: 'Status',
  priority: 'Priority',
  due_date: 'Due date',
  due_time: 'Due time',
  planned_date: 'Day',
  start_time: 'Start time',
  duration_min: 'Minutes',
  start_at: 'Starts',
  end_at: 'Ends',
  location: 'Location',
  description: 'Description',
  remind_at: 'Reminder',
  working_days: 'Working days',
  work_start: 'Working hours start',
  work_end: 'Working hours end',
  default_reminder_min: 'Default reminder',
  ask_every_change: 'Ask before every AI change',
}

const words: Record<string, string> = { todo: 'To do', done: 'Done' }

function show(field: string, value: Field['before']) {
  if (value === null || value === '') return 'empty'
  const text = String(value)
  if (field === 'status') return words[text] ?? text
  if (field === 'default_reminder_min') return formatBefore(Number(value))
  if (field.endsWith('_at')) return text.slice(0, 16).replace('T', ' ')
  if (field.endsWith('_time') || field === 'work_start' || field === 'work_end') return text.slice(0, 5)
  return text.length > 60 ? `${text.slice(0, 60)}…` : text
}

/** `isNew` leaves out the old value, for something that does not exist yet. */
export function describeField({ field, before, after }: Field, isNew = false) {
  if (isNew) return `${names[field] ?? field}: ${show(field, after)}`
  return `${names[field] ?? field}: ${show(field, before)} → ${show(field, after)}`
}
