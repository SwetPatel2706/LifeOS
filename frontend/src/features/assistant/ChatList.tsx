import type { ComponentProps } from 'react'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { formatDay, localParts } from '@/lib/format'
import { useChats, useMeta } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { newChat, openChat, useChat } from './session'

/** Leaving a chat waits until its reply is complete, or stopped. */
export function NewChatButton({
  onDone,
  ...props
}: ComponentProps<typeof Button> & { onDone?: () => void }) {
  const { running } = useChat()
  return (
    <Button
      {...props}
      disabled={running}
      onClick={() => {
        newChat()
        onDone?.()
      }}
    />
  )
}

export function ChatList({ onDone }: { onDone?: () => void }) {
  const { id: current, running } = useChat()
  const { timezone, today } = useMeta().data ?? {}

  return (
    <nav aria-label="Previous chats" className="flex flex-col gap-1">
      <QueryState query={useChats()}>
        {(chats) =>
          chats.length ? (
            chats.map((chat) => (
              <button
                key={chat.id}
                type="button"
                aria-current={chat.id === current}
                disabled={running && chat.id !== current}
                onClick={() => {
                  if (chat.id !== current) void openChat(chat.id)
                  onDone?.()
                }}
                className={cn(
                  'flex min-h-11 flex-col rounded-sm px-2 py-1.5 text-left disabled:opacity-50',
                  chat.id === current ? 'bg-ai-container' : 'hover:bg-muted',
                )}
              >
                <span className="w-full truncate">{chat.title}</span>
                {timezone && today && (
                  <span className="text-xs text-muted-foreground">
                    {formatDay(localParts(chat.updated_at, timezone).day, today)}
                  </span>
                )}
              </button>
            ))
          ) : (
            <p className="px-2 text-muted-foreground">No chats yet.</p>
          )
        }
      </QueryState>
    </nav>
  )
}
