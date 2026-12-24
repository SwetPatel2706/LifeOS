import { useCallback, useState, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { AskContext, type Ask, type Question } from './ask'

type Pending = { question: Question<string>; resolve: (value: string | null) => void }

export function AskProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null)

  const ask = useCallback(
    (question: Question<string>) =>
      new Promise<string | null>((resolve) => setPending({ question, resolve })),
    [],
  ) as Ask

  function answer(value: string | null) {
    pending?.resolve(value)
    setPending(null)
  }

  return (
    <AskContext value={ask}>
      {children}
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && answer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending?.question.title}</AlertDialogTitle>
            <AlertDialogDescription>{pending?.question.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {pending?.question.choices.map((choice) => (
              <Button key={choice.value} variant={choice.variant} onClick={() => answer(choice.value)}>
                {choice.label}
              </Button>
            ))}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AskContext>
  )
}
