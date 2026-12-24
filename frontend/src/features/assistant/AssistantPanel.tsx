import { Maximize2Icon, SparklesIcon, SquarePenIcon, XIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { NewChatButton } from './ChatList'
import { Conversation, ViewingChip } from './Conversation'
import { useAssistantPanel } from './panel'

export default function AssistantPanel() {
  const { close, viewing } = useAssistantPanel()
  const navigate = useNavigate()

  return (
    <aside
      aria-label="Assistant"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) close()
      }}
      className="fixed inset-0 z-40 flex flex-col bg-background md:left-auto md:w-100 md:border-l md:shadow-xl wide:static wide:shrink-0 wide:shadow-none"
    >
      <header className="flex items-center gap-1 border-b px-4 py-2">
        <SparklesIcon className="size-4 text-ai" aria-hidden="true" />
        <h2 className="mr-auto font-heading text-xl">Assistant</h2>
        <NewChatButton variant="ghost" size="icon" aria-label="New chat">
          <SquarePenIcon />
        </NewChatButton>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open the Assistant page"
          onClick={() => {
            close()
            void navigate('/assistant')
          }}
        >
          <Maximize2Icon />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Close assistant" onClick={close}>
          <XIcon />
        </Button>
      </header>
      <ViewingChip />
      <Conversation viewing={viewing} />
    </aside>
  )
}
