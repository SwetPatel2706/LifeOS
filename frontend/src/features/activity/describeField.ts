import type { Activity } from '@/lib/api'

type Field = Activity['items'][number]['fields'][number]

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
}

const words: Record<string, string> = { todo: 'To do', done: 'Done' }

function show(field: string, value: Field['before']) {
  if (value === null || value === '') return 'empty'
  const text = String(value)
  if (field === 'status') return words[text] ?? text
  if (field.endsWith('_at')) return text.slice(0, 16).replace('T', ' ')
  if (field.endsWith('_time')) return text.slice(0, 5)
  return text.length > 60 ? `${text.slice(0, 60)}…` : text
}

export function describeField({ field, before, after }: Field) {
  return `${names[field] ?? field}: ${show(field, before)} → ${show(field, after)}`
}
