import { createContext, useContext } from 'react'

/** What is on screen, as a hint for words like "this list". It grants no permission. */
export type Viewing = { kind: string; id?: number; label: string }

export type AssistantPanelState = {
  open: boolean
  show: () => void
  close: () => void
  viewing: Viewing | null
  dismissViewing: () => void
  /** Goes up each time the input should take the focus. */
  focusSignal: number
}

export const AssistantPanelContext = createContext<AssistantPanelState | null>(null)

export function useAssistantPanel(): AssistantPanelState {
  const state = useContext(AssistantPanelContext)
  if (!state) throw new Error('AssistantPanelProvider is missing')
  return state
}
