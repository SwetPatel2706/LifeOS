import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const phone = () => test.info().project.name === 'phone'
const unique = (name: string) => `${name} ${test.info().project.name}`

/** Each test has its own day in each screen size, because the database is shared. */
const dayFor = (n: number) => `2031-0${phone() ? 3 : 5}-${String(n).padStart(2, '0')}`

const block = (page: Page, title: string) =>
  page.locator('.cal-block', { has: page.locator('[data-block]') }).filter({ hasText: title })
const overlap = (page: Page) => page.getByRole('dialog', { name: 'Overlap' })
const toast = (page: Page, text: string) => page.locator('[data-sonner-toast]', { hasText: text })

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(`/api/${path}`, { data })
  expect(response.ok()).toBe(true)
  return (await response.json()).id as number
}

const makeEvent = (request: APIRequestContext, title: string, start: string, end: string) =>
  post(request, 'events', { title, start_at: start, end_at: end })

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
}

async function box(page: Page, title: string) {
  const found = await block(page, title).boundingBox()
  if (!found) throw new Error(`${title} is not on screen`)
  return found
}

test('create, edit, delete and undo an event', async ({ page }) => {
  const title = unique('Study group')
  const day = dayFor(5)
  await page.goto(`/calendar?view=day&date=${day}`)
  await page.getByRole('button', { name: 'New event' }).click()
  const form = page.getByRole('dialog', { name: 'New event' })
  await form.getByLabel('Event title').fill(title)
  await form.getByLabel('Starts: time').fill('14:00')
  await expect(form.getByLabel('Ends: time')).toHaveValue('15:00')
  await form.getByLabel('Ends: time').fill('13:00')
  await expect(form.getByRole('alert')).toContainText('after the start')
  await expect(form.getByRole('button', { name: 'Save' })).toBeDisabled()
  await form.getByLabel('Ends: time').fill('15:30')
  await form.getByLabel('Location').fill('Library')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(block(page, title)).toContainText('14:00–15:30')
  await expect(block(page, title)).toContainText('Library')

  await block(page, title).click()
  const edit = page.getByRole('dialog', { name: 'Event' })
  await edit.getByLabel('Starts: time').fill('16:00')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(block(page, title)).toContainText('16:00–17:30')

  await block(page, title).click()
  await edit.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete event' }).click()
  await expect(block(page, title)).toHaveCount(0)
  await toast(page, 'Event deleted').getByRole('button', { name: 'Undo' }).click()
  await expect(block(page, title)).toContainText('16:00–17:30')
})

test('schedule by tapping, then resolve the overlap', async ({ page, request }) => {
  const day = dayFor(6)
  const title = unique('Practice SQL')
  await makeEvent(request, unique('Review'), `${day}T10:00`, `${day}T11:00`)
  await post(request, 'tasks', { title })
  await page.goto(`/calendar?view=day&date=${day}`)
  if (phone()) await page.getByRole('button', { name: 'Unscheduled tasks' }).click()
  await page.getByRole('button', { name: `Schedule ${title}` }).click()
  const form = page.getByRole('dialog', { name: `Schedule ${title}` })
  await form.getByLabel('When: time').fill('10:30')
  await form.getByRole('button', { name: 'Schedule' }).click()

  await expect(overlap(page)).toContainText(`Overlaps ${unique('Review')} by 30 min`)
  await expect(block(page, title)).toContainText('Overlaps')
  await overlap(page).getByRole('button', { name: 'Find another slot' }).click()
  await expect(block(page, title)).toContainText('11:00–12:00')
  await expect(block(page, title)).not.toContainText('Overlaps')
  await expect(overlap(page)).toHaveCount(0)

  await block(page, title).getByRole('checkbox').click()
  await expect(block(page, title).getByRole('checkbox')).toBeChecked()
})

test('keeping both leaves the overlap marked', async ({ page, request }) => {
  const day = dayFor(7)
  await makeEvent(request, unique('Seminar'), `${day}T10:00`, `${day}T11:00`)
  await page.goto(`/calendar?view=day&date=${day}`)
  await page.getByRole('button', { name: 'New event' }).click()
  const form = page.getByRole('dialog', { name: 'New event' })
  await form.getByLabel('Event title').fill(unique('Call'))
  await form.getByLabel('Starts: time').fill('10:00')
  await form.getByRole('button', { name: 'Save' }).click()
  await overlap(page).getByRole('button', { name: 'Keep both' }).click()
  await expect(overlap(page)).toHaveCount(0)
  await expect(block(page, unique('Call'))).toContainText('Overlaps')
  await expect(block(page, unique('Seminar'))).toContainText('Overlaps')
})

test('the task panel opens from a block and says when a new time overlaps', async ({ page, request }) => {
  const day = dayFor(8)
  const title = unique('Term paper')
  await makeEvent(request, unique('Lab'), `${day}T10:00`, `${day}T11:00`)
  await post(request, 'tasks', { title, planned_date: day, start_time: '12:00' })
  await page.goto(`/calendar?view=day&date=${day}`)
  await block(page, title).click()
  const panel = page.getByRole('complementary', { name: 'Task details' })
  await panel.getByLabel('Start time').fill('10:15')
  await panel.getByLabel('Start time').press('Enter')
  await expect(toast(page, `Saved. Overlaps ${unique('Lab')} by 45 min`)).toBeVisible()
})

test('tapping an empty time starts an event there', async ({ page, request }) => {
  test.skip(!phone(), 'touch only')
  const day = dayFor(10)
  await makeEvent(request, unique('Anchor'), `${day}T11:00`, `${day}T12:00`)
  await page.goto(`/calendar?date=${day}`)
  const at = await box(page, unique('Anchor'))
  // An hour is 56px tall, and a tap lands on a quarter of an hour.
  await page.touchscreen.tap(at.x + 60, at.y + 2 * 56 + 5)
  await expect(page.getByLabel('Starts: time')).toHaveValue('13:00')
  await expect(page.getByLabel('Ends: time')).toHaveValue('14:00')
})

test('drag, resize and drop on the grid', async ({ page, request }) => {
  test.skip(phone(), 'dragging with a mouse')
  const title = unique('Lecture')
  const task = unique('Read docs')
  // 12 May 2031 is a Monday.
  await makeEvent(request, title, '2031-05-12T10:00', '2031-05-12T11:00')
  await post(request, 'tasks', { title: task, duration_min: 90 })
  await page.goto('/calendar?date=2031-05-14')
  await expect(page.getByRole('heading', { name: '12 – 18 May 2031' })).toBeVisible()

  const hour = 56
  let at = await box(page, title)
  const column = await page.evaluate(() => {
    const headers = [...document.querySelectorAll('[role=columnheader]')]
    return headers[2].getBoundingClientRect().x - headers[1].getBoundingClientRect().x
  })
  await drag(page, { x: at.x + 40, y: at.y + 30 }, { x: at.x + 40 + column, y: at.y + 30 + 2 * hour })
  await expect(toast(page, 'Event moved')).toBeVisible()
  await expect(block(page, title)).toContainText('12:00–13:00')

  at = await box(page, title)
  await block(page, title).hover()
  await drag(
    page,
    { x: at.x + at.width / 2, y: at.y + at.height - 2 },
    { x: at.x + at.width / 2, y: at.y + at.height - 2 + hour },
  )
  await expect(toast(page, 'Event moved')).toHaveCount(2)
  await expect(block(page, title)).toContainText('12:00–14:00')

  const card = page.locator('[data-task]', { hasText: task })
  const from = (await card.boundingBox())!
  await drag(page, { x: from.x + 60, y: from.y + 20 }, { x: at.x + 40 + column, y: at.y + 4 })
  await expect(card).toHaveCount(0)
  await expect(block(page, task)).toContainText('12:00–13:30')
  await toast(page, 'Task scheduled').getByRole('button', { name: 'Undo' }).click()
  await expect(card).toBeVisible()
  await expect(block(page, task)).toHaveCount(0)
})

test('times do not depend on the timezone of the browser', async ({ browser, baseURL, request }) => {
  const day = dayFor(9)
  const title = unique('Exam')
  await makeEvent(request, title, `${day}T09:00`, `${day}T10:00`)
  const page = await browser.newPage({ baseURL, timezoneId: 'America/New_York', viewport: { width: 1440, height: 900 } })
  await page.goto(`/calendar?view=day&date=${day}`)
  await expect(block(page, title)).toContainText('09:00–10:00')
  await block(page, title).click()
  await expect(page.getByLabel('Starts: time')).toHaveValue('09:00')
  await page.close()
})

test('a missed task shows on Today', async ({ page, request }) => {
  const title = unique('Missed')
  const { today } = await (await request.get('/api/meta')).json()
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10)
  await post(request, 'tasks', { title, planned_date: yesterday })
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Overdue and missed' })).toContainText(title)
})

test('the calendar fits and has large enough targets', async ({ page }) => {
  for (const width of phone() ? [390] : [768, 1200, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/calendar')
    await expect(page.getByRole('button', { name: 'New event' })).toBeVisible()
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: [...document.querySelectorAll('main button:not([role=checkbox])')]
        .filter((element) => !element.closest('.cal-block'))
        .filter((element) => element.getBoundingClientRect().height < 43.5)
        .map((element) => element.outerHTML.slice(0, 120)),
    }))
    expect(result.overflow, `${width}`).toBe(0)
    if (phone()) expect(result.small).toEqual([])
  }
})
