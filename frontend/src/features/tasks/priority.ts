import type { Priority } from '@/lib/api'

export const priorityLabel: Record<Priority, string> = {
  none: 'None',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
}

export const priorityStyle: Record<Priority, string> = {
  none: '',
  low: 'bg-muted text-muted-foreground',
  medium: 'bg-warning-container text-on-warning-container',
  high: 'bg-danger-container text-destructive',
}
