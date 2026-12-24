import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, type TaskQuery } from './api'

// The meta query is refreshed every minute so "today" and "overdue" move on by themselves.
export const useMeta = () =>
  useQuery({ queryKey: ['meta'], queryFn: api.meta, refetchInterval: 60_000 })

export const useLists = () => useQuery({ queryKey: ['lists'], queryFn: api.lists })

export const useTasks = (query: TaskQuery) =>
  useQuery({
    queryKey: ['tasks', query],
    queryFn: () => api.tasks(query),
    refetchInterval: 60_000,
    placeholderData: query.q === undefined ? undefined : keepPreviousData,
  })

export const useTask = (id: number) =>
  useQuery({ queryKey: ['task', id], queryFn: () => api.task(id), retry: false })

export const useCalendar = (start: string, end: string) =>
  useQuery({
    queryKey: ['calendar', start, end],
    queryFn: () => api.calendar(start, end),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  })

export const useActivity = (actor?: 'user' | 'ai') =>
  useQuery({ queryKey: ['activity', actor ?? 'all'], queryFn: () => api.activity(actor) })

export const useChats = () => useQuery({ queryKey: ['chats'], queryFn: api.chats })

/** Only the title, from the same data as the task panel. */
export const useTaskTitle = (id: number | null) =>
  useQuery({
    queryKey: ['task', id],
    queryFn: () => api.task(id!),
    enabled: id !== null,
    retry: false,
    select: (task) => task.title,
  }).data
