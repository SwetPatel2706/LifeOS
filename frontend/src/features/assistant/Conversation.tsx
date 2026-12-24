import { ArrowUpIcon, SparklesIcon, SquareIcon, XIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { useMeta } from '@/lib/queries'
import { ChangeCard, FoundCard, QuestionCard, ReviewCard } from './cards'
import { useAssistantPanel, type Viewing } from './panel'
import { answer, restoreChat, retry, send, stop, useChat } from './session'
import { describeWork, toBlocks } from './turns'

const examples = [
  'Remind me to submit my assignment tomorrow',
  'What do I have on this week?',
  'Find a free 2-hour slot tomorrow',
]

/** The messages and the input, for both the panel and the page. */
export function Conversation({ viewing = null }: { viewing?: Viewing | null }) {
  const { messages, running, pending, loading, error } = useChat()
  const today = useMeta().data?.today ?? ''
  const blocks = toBlocks(messages)
  const last = messages.at(-1)
  const length = JSON.stringify(last?.content ?? '').length
  const writing = running && last?.role === 'assistant' && !!last.content

  useEffect(restoreChat, [])

  const end = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, length, running, pending, error])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          role="log"
          aria-label="Conversation"
          aria-busy={running}
          className="mx-auto flex max-w-3xl flex-col gap-4 p-4"
        >
          {loading && <Skeleton className="h-14" />}
          {!loading && !blocks.length && !running && !error && (
            <Welcome onPick={(text) => void send(text, viewing)} />
          )}
          {blocks.map((block) => {
            switch (block.type) {
              case 'user':
                return (
                  <p
                    key={block.id}
                    className="max-w-[85%] self-end rounded-md bg-muted px-4 py-2 break-words whitespace-pre-wrap"
                  >
                    {block.text}
                  </p>
                )
              case 'text':
                return (
                  <p key={block.id} className="break-words whitespace-pre-wrap">
                    {block.text}
                  </p>
                )
              case 'change':
                return <ChangeCard key={block.id} change={block.change} today={today} />
              case 'found':
                return <FoundCard key={block.id} found={block.found} today={today} />
              case 'rejected':
                return (
                  <p key={block.id} className="text-xs text-muted-foreground">
                    Not approved. Nothing was changed.
                  </p>
                )
            }
          })}
          {pending?.reason === 'approval' && (
            <ReviewCard
              interrupt={pending}
              onDecide={(approved) => void answer(pending, { approved })}
            />
          )}
          {pending?.reason === 'question' && (
            <QuestionCard
              interrupt={pending}
              onAnswer={(text) => void answer(pending, { text })}
            />
          )}
          {running && !writing && (
            <p role="status" className="flex items-center gap-2 text-ai">
              <Spinner />
              {describeWork(messages)}
            </p>
          )}
          {error && !running && (
            <div
              role="alert"
              className={
                error.code === 'rate_limited'
                  ? 'flex flex-col items-start gap-2 rounded-md bg-warning-container p-4 text-on-warning-container'
                  : 'flex flex-col items-start gap-2 rounded-md bg-danger-container p-4 text-destructive'
              }
            >
              <p>{error.message}</p>
              <p className="text-xs text-muted-foreground">
                Everything else in LifeOS keeps working.
              </p>
              {!pending && error.code !== 'refused' && (
                <Button variant="outline" onClick={() => void retry()}>
                  Try again
                </Button>
              )}
            </div>
          )}
          <div ref={end} />
        </div>
      </div>
      <Composer
        running={running}
        placeholder={pending ? 'Or write your answer' : 'Ask or tell me to do something'}
        onSend={(text) => void send(text, viewing)}
      />
    </div>
  )
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <SparklesIcon className="size-8 text-ai" aria-hidden="true" />
      <h2 className="font-heading text-2xl font-medium">What would you like to plan or change?</h2>
      <div className="flex flex-wrap justify-center gap-2">
        {examples.map((example) => (
          <Button
            key={example}
            variant="outline"
            className="h-auto min-h-11 whitespace-normal md:min-h-9"
            onClick={() => onPick(example)}
          >
            {example}
          </Button>
        ))}
      </div>
    </div>
  )
}

function Composer({
  running,
  placeholder,
  onSend,
}: {
  running: boolean
  placeholder: string
  onSend: (text: string) => void
}) {
  const { focusSignal } = useAssistantPanel()
  const input = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')

  useEffect(() => {
    if (focusSignal) input.current?.focus()
  }, [focusSignal])

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (running || !text.trim()) return
    onSend(text.trim())
    setText('')
  }

  return (
    <form onSubmit={submit} className="border-t bg-background p-3">
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-md border border-ai bg-card p-1 pl-3 focus-within:ring-3 focus-within:ring-ai/20">
        <textarea
          ref={input}
          rows={1}
          value={text}
          maxLength={4000}
          aria-label="Message the assistant"
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            submit()
          }}
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent py-3 text-base leading-5 outline-none placeholder:text-muted-foreground md:min-h-9 md:py-2 md:text-sm"
        />
        {running ? (
          <Button type="button" variant="outline" size="icon" aria-label="Stop" onClick={stop}>
            <SquareIcon />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            aria-label="Send"
            disabled={!text.trim()}
            className="bg-ai hover:bg-ai/80"
          >
            <ArrowUpIcon />
          </Button>
        )}
      </div>
    </form>
  )
}

export function ViewingChip() {
  const { viewing, dismissViewing } = useAssistantPanel()
  if (!viewing) return null
  return (
    <div className="flex px-4 pt-3">
      <span className="flex min-w-0 items-center gap-1 rounded-full bg-ai-container pl-3 text-xs">
        <span className="truncate">Viewing: {viewing.label}</span>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-full md:size-7"
          aria-label={`Stop using ${viewing.label} as context`}
          onClick={dismissViewing}
        >
          <XIcon />
        </Button>
      </span>
    </div>
  )
}
