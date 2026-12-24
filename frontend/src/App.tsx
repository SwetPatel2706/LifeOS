import { HttpAgent } from '@ag-ui/client'
import { CopilotChat, CopilotKitProvider, useAgent, useInterrupt } from '@copilotkit/react-core/v2'
import { useCallback, useEffect, useState } from 'react'
import { ApprovalCard } from './features/assistant/ApprovalCard'
import { fetchNotes, type Note } from './lib/api'
import { describeRunError } from './lib/runError'

// The browser talks to the FastAPI AG-UI endpoint directly, with no Node runtime in between.
const agents = { default: new HttpAgent({ url: '/api/agent' }) }

function Spike() {
  const { agent } = useAgent()
  const [notes, setNotes] = useState<Note[]>([])
  const [error, setError] = useState('')
  const [chatError, setChatError] = useState('')

  const refresh = useCallback(() => {
    fetchNotes()
      .then((loaded) => {
        setNotes(loaded)
        setError('')
      })
      .catch((reason: Error) => setError(reason.message))
  }, [])

  useEffect(() => {
    refresh()
    const subscription = agent.subscribe({
      onRunStartedEvent: () => setChatError(''),
      onRunErrorEvent: ({ event }) => setChatError(describeRunError(event.message)),
      onRunFailed: ({ error }) => setChatError(describeRunError(error.message)),
      onRunFinalized: refresh,
    })
    return () => subscription.unsubscribe()
  }, [agent, refresh])

  useInterrupt({
    render: ({ event, resolve }) => {
      const value = typeof event.value === 'string' ? JSON.parse(event.value) : event.value
      return <ApprovalCard title={value.title} onDecide={(approved) => void resolve({ approved })} />
    },
  })

  return (
    <main className="mx-auto flex h-dvh max-w-5xl flex-col gap-4 p-4 md:flex-row">
      <section aria-label="Chat" className="flex min-h-0 flex-1 flex-col">
        {chatError && (
          <p role="alert" className="mb-2 rounded-md bg-[#FFEDEA] p-3 text-sm text-[#B42318]">
            {chatError}
          </p>
        )}
        <CopilotChat />
      </section>
      <section aria-label="Saved notes" className="max-h-48 overflow-auto md:max-h-none md:w-72">
        <h1 className="mb-2 text-lg font-semibold">Saved notes</h1>
        {error && (
          <p role="alert" className="text-sm text-[#B42318]">
            {error} <button type="button" onClick={refresh} className="underline">Retry</button>
          </p>
        )}
        {!error && notes.length === 0 && <p className="text-sm text-[#6B6760]">No notes yet.</p>}
        <ul className="space-y-1">
          {notes.map((note) => (
            <li key={note.id} className="rounded-md border border-[#E7E4DD] p-2 text-sm">{note.title}</li>
          ))}
        </ul>
      </section>
    </main>
  )
}

export default function App() {
  return (
    <CopilotKitProvider selfManagedAgents={agents} enableInspector={false} showDevConsole={false}>
      <Spike />
    </CopilotKitProvider>
  )
}
