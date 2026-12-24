import { expect, test, type APIRequestContext } from '@playwright/test'

const unique = (name: string) => `${name} ${test.info().project.name}`

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(`/api/${path}`, { data })
  expect(response.ok()).toBe(true)
  return (await response.json()).id as number
}

const todayIs = async (request: APIRequestContext) =>
  (await (await request.get('/api/meta')).json()).today as string

const plus = (day: string, days: number) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)

test('Today shows events, timed tasks, untimed tasks and what is due soon', async ({ page, request }) => {
  const day = await todayIs(request)
  const [event, timed, anytime, soon, later] = ['Tutorial', 'Revise', 'Laundry', 'Record', 'Thesis'].map(unique)
  await post(request, 'events', { title: event, start_at: `${day}T23:00`, end_at: `${day}T23:30` })
  await post(request, 'tasks', { title: timed, planned_date: day, start_time: '22:00' })
  await post(request, 'tasks', { title: anytime, planned_date: day })
  await post(request, 'tasks', { title: soon, due_date: plus(day, 1) })
  await post(request, 'tasks', { title: later, due_date: plus(day, 5) })
  await page.goto('/')

  const rows = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem')
  await expect(rows.filter({ hasText: event })).toContainText('23:00–23:30')
  const texts = await rows.allInnerTexts()
  expect(texts.findIndex((t) => t.includes(timed))).toBeLessThan(texts.findIndex((t) => t.includes(event)))
  await expect(page.getByRole('list', { name: 'Anytime today' })).toContainText(anytime)
  await expect(page.getByRole('list', { name: 'Anytime today' })).not.toContainText(timed)
  await expect(page.getByRole('list', { name: 'Needs attention' })).toContainText(soon)
  await expect(page.getByText(later)).toHaveCount(0)

  await rows.filter({ hasText: event }).getByRole('button').click()
  await expect(page.getByRole('dialog', { name: 'Event' }).getByLabel('Event title')).toHaveValue(event)
})
