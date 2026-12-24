import { createContext, useContext } from 'react'

export type Question<T extends string> = {
  title: string
  message: string
  choices: { value: T; label: string; variant?: 'default' | 'outline' | 'destructive' }[]
}

/** Resolves with the chosen value, or null when the user cancels. */
export type Ask = <T extends string>(question: Question<T>) => Promise<T | null>

export const AskContext = createContext<Ask | null>(null)

export function useAsk(): Ask {
  const ask = useContext(AskContext)
  if (!ask) throw new Error('AskProvider is missing')
  return ask
}
