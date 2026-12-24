export type Note = { id: number; title: string; created_at: string }

export async function fetchNotes(): Promise<Note[]> {
  const response = await fetch('/api/spike/notes')
  if (!response.ok) throw new Error(`Could not load notes (${response.status})`)
  return response.json()
}
