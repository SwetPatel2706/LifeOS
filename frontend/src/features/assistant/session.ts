import { HttpAgent, type Interrupt, type Message } from '@ag-ui/client'
import { useSyncExternalStore } from 'react'
import { api, ApiError } from '@/lib/api'
import { queryClient } from '@/lib/queryClient'
import type { Viewing } from './panel'

const STORED = 'lifeos.chat'

/**
 * The current chat. It lives outside React, so the panel and the page share it, and a reply goes
 * on while the user moves around. The browser talks to the FastAPI AG-UI endpoint directly.
 */
export const agent = new HttpAgent({ url: '/api/assistant/run', threadId: savedId() })

/** Goes up whenever the chat changes, because the agent changes its messages in place. */
let version = 0
type Status = { loading: boolean; error: { code: string; message: string } | null }

let status: Status = { loading: false, error: null }
const listeners = new Set<() => void>()

function changed() {
  version += 1
  for (const listener of listeners) listener()
}

function update(change: Partial<Status>) {
  status = { ...status, ...change }
  changed()
}

agent.subscribe({ onMessagesChanged: changed, onRunInitialized: changed })

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The current chat. The component is drawn again whenever anything in it changes. */
export function useChat() {
  useSyncExternalStore(subscribe, () => version)
  return {
    ...status,
    id: agent.threadId,
    messages: agent.messages,
    running: agent.isRunning,
    pending: agent.isRunning ? undefined : agent.pendingInterrupts[0],
  }
}

function savedId() {
  return localStorage.getItem(STORED) ?? crypto.randomUUID()
}

function display(id: string, messages: Message[], interrupts: Interrupt[]) {
  agent.threadId = id
  agent.pendingInterrupts = interrupts
  agent.setMessages(messages)
  localStorage.setItem(STORED, id)
  changed()
}

export function newChat() {
  display(crypto.randomUUID(), [], [])
  update({ error: null, loading: false })
}

/** Loads a saved chat, together with the question that is still open. */
export async function openChat(id: string) {
  display(id, [], [])
  update({ loading: true, error: null })
  try {
    const chat = await api.chat(id)
    if (agent.threadId === id) display(id, chat.messages, chat.interrupts)
  } catch (error) {
    if (agent.threadId !== id) return
    if (error instanceof ApiError && error.status === 404) newChat()
    else update({ error: { code: 'load', message: 'This chat could not be loaded.' } })
  } finally {
    if (agent.threadId === id) update({ loading: false })
  }
}

let restored = false

/** After a reload, brings back the chat that was open. */
export function restoreChat() {
  if (restored) return
  restored = true
  if (localStorage.getItem(STORED)) void openChat(agent.threadId)
}

/** After a run that broke off, what the server saved is what counts. */
async function sync() {
  const id = agent.threadId
  try {
    const chat = await api.chat(id)
    // A message that never arrived stays on screen, so it can be sent again.
    const last = agent.messages.at(-1)
    const unsent = last?.role === 'user' && !chat.messages.some((each) => each.id === last.id)
    if (agent.threadId === id && !agent.isRunning) {
      display(id, unsent ? [...chat.messages, last] : chat.messages, chat.interrupts)
    }
  } catch {
    // The error from the run is already on screen.
  }
}

let stopped = false

async function run(options: Parameters<typeof agent.runAgent>[0]) {
  if (agent.isRunning) return
  stopped = false
  update({ error: null })
  localStorage.setItem(STORED, agent.threadId)
  let failed = false
  try {
    await agent.runAgent(options, {
      onRunErrorEvent: ({ event }) => {
        failed = true
        update({ error: { code: event.code ?? 'failed', message: event.message } })
      },
    })
  } catch {
    if (!stopped && !failed) {
      update({ error: { code: 'offline', message: 'LifeOS could not be reached. Is it running?' } })
    }
    failed = true
  }
  changed()
  if (failed || stopped) await sync()
  await queryClient.invalidateQueries()
}

export function send(text: string, viewing: Viewing | null) {
  const pending = agent.pendingInterrupts[0]
  // Writing while a question is open answers it.
  if (pending) return answer(pending, { text })
  agent.addMessage({ id: crypto.randomUUID(), role: 'user', content: text })
  return run({ forwardedProps: { viewing } })
}

export const answer = (
  { id }: Interrupt,
  payload: { approved: boolean } | { text: string },
) => run({ resume: [{ interruptId: id, status: 'resolved', payload }] })

export const retry = () => (status.error?.code === 'load' ? openChat(agent.threadId) : run({}))

export function stop() {
  stopped = true
  agent.abortRun()
}
