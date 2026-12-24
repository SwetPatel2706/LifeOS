import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

// The test server's clock always says 13:40 today, and so does the browser's.
let day = ''
const phone = () => test.info().project.name === 'phone'
const tomorrow = () => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(`/api/${path}`, { data })
  expect(response.ok()).toBe(true)
  return (await response.json()).id as number
}
const reminders = async (request: APIRequestContext) =>
  (await (await request.get('/api/reminders')).json()) as { id: number; title: string; remind_at: string }[]

const popup = (page: Page) => page.getByRole('alert', { name: 'Reminder' })
const bell = (page: Page) => page.getByRole('button', { name: /^Reminders/ })
const toast = (page: Page, text: string) => page.locator('[data-sonner-toast]', { hasText: text })

/** Reminders cannot be set in the past, so one that is due is moved there with its task. */
async function dueTask(request: APIRequestContext, title: string) {
  const id = await post(request, 'tasks', { title, planned_date: day, start_time: '15:00' })
  await post(request, 'reminders', { task_id: id })
  await request.patch(`/api/tasks/${id}`, { data: { start_time: '13:45' } })
  return id
}

test.beforeEach(async ({ page, request }) => {
  day = (await (await request.get('/api/meta')).json()).today
  await page.clock.setFixedTime(new Date(`${day}T13:40:00+05:30`))
  for (const { id } of await reminders(request)) await request.delete(`/api/reminders/${id}`)
})

test('a due reminder pops up once, and can be snoozed and undone', async ({ page, request }) => {
  await dueTask(request, 'Email guide')
  await page.goto('/')
  await expect(popup(page)).toContainText('Due Today 13:30 · Inbox')
  await expect(bell(page)).toHaveAccessibleName('Reminders, 1 due')
  await popup(page).getByRole('button', { name: 'Snooze for 1 hour' }).click()
  await expect(popup(page)).toBeHidden()
  await expect(bell(page)).toHaveAccessibleName('Reminders')
  expect((await reminders(request))[0].remind_at).toBe(`${day}T14:40:00`)

  await toast(page, 'Snoozed').getByRole('button', { name: 'Undo' }).click()
  await expect(bell(page)).toHaveAccessibleName('Reminders, 1 due')
  await page.reload()
  await expect(bell(page)).toHaveAccessibleName('Reminders, 1 due')
  await expect(popup(page)).toBeHidden()
})

test('done under the bell completes the task', async ({ page, request }) => {
  const id = await dueTask(request, 'Submit record')
  await page.goto('/all')
  await popup(page).getByRole('button', { name: 'Hide reminder' }).click()
  await expect(popup(page)).toBeHidden()
  await bell(page).click()
  const list = page.getByRole('dialog', { name: 'Reminders' })
  await expect(list.getByRole('list', { name: 'Due now' })).toContainText('Submit record')
  await list.getByRole('button', { name: 'Done: Submit record' }).click()
  await expect(list).toContainText('No reminders.')
  expect((await (await request.get(`/api/tasks/${id}`)).json()).status).toBe('done')
})

test('open leads to the task and to the event', async ({ page, request }) => {
  await dueTask(request, 'Call bank')
  const start = `${tomorrow()}T11:00`
  await post(request, 'events', { title: 'Viva', start_at: start, end_at: `${tomorrow()}T12:00`, remind: true })
  await page.goto('/')
  await popup(page).getByRole('button', { name: 'Open Call bank' }).click()
  const panel = page.getByRole('complementary', { name: 'Task details' })
  await expect(panel.getByRole('textbox', { name: 'Title' })).toHaveValue('Call bank')
  await expect(popup(page)).toBeHidden()
  await panel.getByRole('button', { name: 'Close task' }).click()

  await bell(page).click()
  await page.getByRole('list', { name: 'Upcoming' }).getByRole('button', { name: 'Open Viva' }).click()
  const dialog = page.getByRole('dialog', { name: 'Event' })
  await expect(dialog.getByLabel('Event title')).toHaveValue('Viva')
  await expect(dialog.getByRole('button', { name: /^Remind/ })).toContainText('Tomorrow 10:45')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
})

test('the bell of a task: default, chosen time and off', async ({ page, request }) => {
  const id = await post(request, 'tasks', { title: 'Practice' })
  await page.goto(`/all?task=${id}`)
  const panel = page.getByRole('complementary', { name: 'Task details' })
  const field = panel.getByRole('button', { name: /^Remind/ })
  // No day yet, so there is no default.
  await field.click()
  await panel.getByLabel('Remind: time').fill('18:30')
  await panel.getByRole('button', { name: 'Set reminder' }).click()
  await expect(field).toContainText('Today 18:30')
  await expect(field).toHaveAttribute('aria-pressed', 'true')
  await field.click()
  await expect(field).toContainText('Remind me')

  await panel.getByLabel('Day', { exact: true }).fill(tomorrow())
  await expect(panel.getByLabel('Start time')).toBeEnabled()
  await field.click()
  await expect(field).toContainText('Tomorrow 09:00')
})

test('a new event with a reminder', async ({ page, request }) => {
  await page.goto(`/calendar?view=day&date=${tomorrow()}`)
  await page.getByRole('button', { name: 'New event' }).click()
  const form = page.getByRole('dialog', { name: 'New event' })
  await form.getByLabel('Event title').fill('Lab')
  await form.getByLabel('Starts: time').fill('14:00')
  await form.getByRole('checkbox', { name: /Remind me/ }).click()
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form).toBeHidden()
  expect((await reminders(request))[0].remind_at).toBe(`${tomorrow()}T13:45:00`)
})

test('settings are saved, used and undone', async ({ page, request }) => {
  await page.goto(phone() ? '/lists' : '/')
  await page.getByRole('link', { name: 'Settings' }).click()
  const start = page.getByLabel('Start of working hours')
  await start.fill('10:00')
  await start.press('Enter')
  await expect(toast(page, 'Settings saved')).toBeVisible()
  await page.getByRole('button', { name: 'Sunday' }).click()
  await expect(page.getByRole('button', { name: 'Sunday' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('combobox', { name: 'Default reminder' }).selectOption('30 min before')
  const ask = page.getByRole('switch', { name: 'Ask before every AI change' })
  await ask.click()
  await expect(ask).toBeChecked()
  await page.reload()
  await expect(start).toHaveValue('10:00')
  await expect(ask).toBeChecked()
  const saved = await (await request.get('/api/settings')).json()
  expect(saved).toMatchObject({ working_days: [1, 2, 3, 4, 5, 6], default_reminder_min: 30 })

  await page.goto('/activity')
  await expect(page.getByText('Default reminder: 15 min before → 30 min before').first()).toBeVisible()
  for (let left = 4; left > 0; left--) {
    const undo = page.getByRole('button', { name: 'Undo: Changed settings' })
    await expect(undo).toHaveCount(left)
    await undo.first().click()
  }
  await expect(page.getByRole('button', { name: 'Undo: Changed settings' })).toHaveCount(0)
  const back = await (await request.get('/api/settings')).json()
  expect(back).toMatchObject({ work_start: '09:00:00', default_reminder_min: 15, ask_every_change: false })
})
