import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

// The test server's clock always says 13:40 today, and so does the browser's.
let day = ''
const phone = () => test.info().project.name === 'phone'

const plus = (days: number) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(`/api/${path}`, { data })
  expect(response.ok()).toBe(true)
  return (await response.json()).id as number
}
const event = (request: APIRequestContext, title: string, from: string, to: string) =>
  post(request, 'events', { title, start_at: `${day}T${from}`, end_at: `${day}T${to}` })
const timed = (request: APIRequestContext, title: string, start: string, minutes: number, more = {}) =>
  post(request, 'tasks', { title, planned_date: day, start_time: start, duration_min: minutes, ...more })

const row = (page: Page, title: string) =>
  page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').filter({ hasText: title })
const startOf = async (request: APIRequestContext, id: number) => {
  const task = await (await request.get(`/api/tasks/${id}`)).json()
  return `${task.planned_date} ${task.start_time?.slice(0, 5)}`
}

async function fits(page: Page) {
  // Dialogs grow into place, so measure them once they have. A replaced animation is cancelled.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((each) => each.finished)).then(() => {}))
  const found = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('main button, [role=dialog] button')]
      .filter((each) => !each.matches('[role=checkbox], [data-slot=dialog-close]'))
      .filter((each) => each.getBoundingClientRect().height < 43.5)
      .map((each) => each.outerHTML.slice(0, 120)),
  }))
  expect(found.overflow).toBe(0)
  if (phone()) expect(found.small).toEqual([])
}

test.beforeEach(async ({ page, request }) => {
  day = (await (await request.get('/api/meta')).json()).today
  await page.clock.setFixedTime(new Date(`${day}T13:40:00+05:30`))
  // Every test here is about the same day, so each starts with an empty one.
  const shown = await (await request.get(`/api/calendar?start=${day}&end=${plus(1)}`)).json()
  for (const { id } of shown.events) await request.delete(`/api/events/${id}`)
  for (const view of ['today', 'attention']) {
    for (const { id } of await (await request.get(`/api/tasks?view=${view}`)).json()) {
      await request.delete(`/api/tasks/${id}`)
    }
  }
  for (const { id } of shown.tasks) await request.delete(`/api/tasks/${id}`)
})

test('Today shows the whole day and what is due soon', async ({ page, request }) => {
  await event(request, 'Tutorial', '18:00', '18:30')
  await timed(request, 'Revise', '17:00', 60)
  await timed(request, 'Morning run', '07:00', 30)
  await post(request, 'tasks', { title: 'Laundry', planned_date: day })
  await post(request, 'tasks', { title: 'Lab record', due_date: plus(1) })
  await post(request, 'tasks', { title: 'Thesis', due_date: plus(5) })
  await page.goto('/')

  await expect(page.getByText('1 event, 3 tasks')).toBeVisible()
  await expect(row(page, 'Tutorial')).toContainText('18:00–18:30')
  const order = await page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').allInnerTexts()
  const at = (text: string) => order.findIndex((each) => each.includes(text))
  expect([at('Morning run'), at('Now · 13:40'), at('Revise'), at('Tutorial')]).toEqual([0, 1, 2, 3])
  await expect(page.getByRole('list', { name: 'Anytime today' })).toContainText('Laundry')
  await expect(page.getByRole('list', { name: 'Needs attention' })).toContainText('Lab record')
  await expect(page.getByText('Thesis')).toHaveCount(0)
  await fits(page)

  await row(page, 'Tutorial').getByRole('button').click()
  await expect(page.getByRole('dialog', { name: 'Event' }).getByLabel('Event title')).toHaveValue('Tutorial')
})

test('an empty day, and adding a task to it', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Nothing planned for today.')).toBeVisible()
  await page.getByRole('button', { name: 'Plan my day' }).click()
  await expect(page.getByRole('dialog')).toContainText('nothing to plan')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click()
  await page.getByRole('button', { name: 'Add task' }).click()
  await page.getByRole('textbox', { name: 'Add a task for today' }).fill('Water plants')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('list', { name: 'Anytime today' })).toContainText('Water plants')
})

test('plan my day, apply it and undo it', async ({ page, request }) => {
  await event(request, 'Lab', '14:00', '15:00')
  const essay = await post(request, 'tasks', { title: 'Essay', planned_date: day })
  const record = await post(request, 'tasks', { title: 'Lab record', due_date: plus(1), duration_min: 30 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan my day' }).click()
  const dialog = page.getByRole('dialog', { name: 'Plan for today' })
  await expect(dialog).toContainText('2 tasks go into free time')
  await fits(page)
  expect(await startOf(request, essay)).toBe(`${day} undefined`)
  await dialog.getByRole('button', { name: 'Apply 2 changes' }).click()
  await expect(dialog).toBeHidden()
  await expect(row(page, 'Lab record')).toContainText('15:00–15:30')
  await expect(row(page, 'Essay')).toContainText('15:30–16:30')

  await page.locator('[data-sonner-toast]', { hasText: 'Plan applied' }).getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('list', { name: 'Anytime today' })).toContainText('Essay')
  await expect(page.getByRole('list', { name: 'Needs attention' })).toContainText('Lab record')
  expect(await startOf(request, record)).toBe('null undefined')
})

test('a slipped task gives a plan that is applied and undone in one step', async ({ page, request }) => {
  const survey = await timed(request, 'Survey', '12:00', 60)
  const trees = await timed(request, 'Trees', '14:00', 60)
  await event(request, 'Gym', '15:00', '16:00')
  await page.goto('/')
  const banner = page.getByRole('status', { name: 'Your plan slipped' })
  await expect(banner).toContainText('Survey was planned until 13:00')
  await fits(page)
  await banner.getByRole('button', { name: 'Need more time for Survey' }).click()
  await page.getByRole('button', { name: '1 hour' }).click()

  const dialog = page.getByRole('dialog', { name: '1 hour more for Survey' })
  await expect(dialog).toContainText('Events stay fixed')
  if (phone()) {
    const changes = dialog.getByRole('list', { name: 'Changes' })
    await expect(changes).toContainText('14:00–15:00 → 16:00–17:00')
  } else {
    await expect(dialog.getByRole('region', { name: 'Current' })).toContainText('14:00–15:00')
    await expect(dialog.getByRole('region', { name: 'Proposed' })).toContainText('16:00–17:00')
  }
  await fits(page)
  await dialog.getByRole('button', { name: 'Apply 2 changes' }).click()
  await expect(banner).toBeHidden()
  await expect(row(page, 'Survey')).toContainText('13:45–14:45')
  await expect(row(page, 'Trees')).toContainText('16:00–17:00')

  await page.locator('[data-sonner-toast]', { hasText: 'Plan applied' }).getByRole('button', { name: 'Undo' }).click()
  await expect(banner).toBeVisible()
  expect([await startOf(request, survey), await startOf(request, trees)]).toEqual([
    `${day} 12:00`,
    `${day} 14:00`,
  ])
})

test('the current task: done, or more time than the day has', async ({ page, request }) => {
  await timed(request, 'Survey', '13:00', 120)
  const trees = await timed(request, 'Trees', '15:00', 60, { due_date: day })
  await event(request, 'Evening class', '16:00', '21:00')
  await page.goto('/')
  const current = page.locator('[aria-current=time]')
  await expect(current).toContainText('Survey')
  await fits(page)
  await current.getByRole('button', { name: 'Need more time for Survey' }).click()
  await page.getByRole('button', { name: '1 hour' }).click()
  const dialog = page.getByRole('dialog')
  const left = dialog.getByRole('region', { name: 'Trees does not fit' })
  await expect(left).toContainText('Due Today. It would miss its deadline.')
  await left.getByRole('radio', { name: 'Move to tomorrow' }).click()
  await fits(page)
  await dialog.getByRole('button', { name: 'Apply 2 changes' }).click()
  await expect(row(page, 'Survey')).toContainText('13:00–16:00')
  expect(await startOf(request, trees)).toBe(`${plus(1)} undefined`)

  await current.getByRole('button', { name: 'Done: Survey' }).click()
  await expect(current).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Reopen Survey' })).toBeChecked()
})

test('a plan that is out of date is made again', async ({ page, request }) => {
  await post(request, 'tasks', { title: 'Essay', planned_date: day })
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan my day' }).click()
  await expect(page.getByRole('dialog')).toContainText('13:45–14:45')
  await event(request, 'Surprise', '14:00', '15:00')
  await page.getByRole('button', { name: 'Apply 1 change' }).click()
  await expect(page.getByRole('dialog')).toContainText('Your day changed in the meantime')
  await expect(page.getByRole('dialog')).toContainText('15:00–16:00')
  await page.getByRole('button', { name: 'Apply 1 change' }).click()
  await expect(row(page, 'Essay')).toContainText('15:00–16:00')
})

test('the assistant shows its plan for approval', async ({ page, request }) => {
  const essay = await post(request, 'tasks', { title: 'Essay', planned_date: day })
  const { id } = await (await request.post('/api/plans', { data: {} })).json()
  await page.goto('/assistant')
  await page
    .getByRole('textbox', { name: 'Message the assistant' })
    .fill(`call apply_plan ${JSON.stringify({ plan_id: id })}`)
  await page.keyboard.press('Enter')
  const review = page.getByRole('region', { name: 'Waiting for your approval' })
  await expect(review).toContainText('New plan')
  await expect(review).toContainText('Essay: 13:45–14:45')
  await review.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByRole('region', { name: 'Plan applied: Plan for today' })).toContainText('13:45–14:45')
  expect(await startOf(request, essay)).toBe(`${day} 13:45`)
})
