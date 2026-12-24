import { MenuIcon, SparklesIcon, SquarePenIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ChatList, NewChatButton } from './ChatList'
import { Conversation } from './Conversation'

export default function AssistantPage() {
  const [listOpen, setListOpen] = useState(false)

  return (
    // Fills the page area, over its padding.
    <div className="-m-4 flex h-[calc(100%+2rem)] md:-m-6 md:h-[calc(100%+3rem)]">
      <aside
        aria-label="Chats"
        className="hidden w-64 shrink-0 flex-col gap-3 overflow-y-auto border-r p-4 md:flex"
      >
        <NewChatButton variant="outline">
          <SquarePenIcon data-icon="inline-start" />
          New chat
        </NewChatButton>
        <ChatList />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b px-4 py-2 md:hidden">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous chats"
            onClick={() => setListOpen(true)}
          >
            <MenuIcon />
          </Button>
          <SparklesIcon className="size-4 text-ai" aria-hidden="true" />
          <h1 className="mr-auto font-heading text-xl">Assistant</h1>
          <NewChatButton variant="ghost" size="icon" aria-label="New chat">
            <SquarePenIcon />
          </NewChatButton>
        </header>
        <h1 className="sr-only max-md:hidden">Assistant</h1>
        <Conversation />
      </div>
      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent side="left" aria-describedby={undefined} className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Chats</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
            <ChatList onDone={() => setListOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
