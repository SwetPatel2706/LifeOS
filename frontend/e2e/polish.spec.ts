import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const phone = () => test.info().project.name === 'phone'
const pages = ['/', '/calendar', '/assistant', '/lists', '/all', '/upcoming', '/overdue', '/completed', '/search?q=x', '/activity', '/settings']

async function check(page: Page, where: string) {
  // Colours are read while things fade in otherwise.
  await page.evaluate(() => Promise.all(document.getAnimations().map((each) => each.finished.catch(() => {}))))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // Browsers focus the calendar's hours by themselves. The next test checks that.
    .disableRules('scrollable-region-focusable')
    .analyze()
  const found = violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target.join(' ')).join(' | ')}`)
  expect.soft(found, where).toEqual([])
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('a, button, input, select')]
      .filter((each) => !each.closest('label') && !each.matches('[role=checkbox], [role=switch], [data-slot=dialog-close], .sr-only'))
      .filter((each) => {
        const { width, height } = each.getBoundingClientRect()
        return width > 1 && height > 1 && height < 43.5
      })
      .map((each) => each.outerHTML.slice(0, 120)),
  }))
  expect.soft(layout.overflow, where).toBe(0)
  if (phone()) expect.soft(layout.small, where).toEqual([])
}

test('every page is accessible', async ({ page, request }) => {
  test.setTimeout(60_000)
  const due = { title: 'Accessible', priority: 'medium', due_date: '2020-01-01' }
  const { id } = await (await request.post('/api/tasks', { data: due })).json()
  await request.post('/api/tasks', { data: { title: 'Step', parent_id: id } })
  for (const path of [...pages, `/all?task=${id}`]) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await check(page, path)
  }
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'New event' }).click()
  await check(page, 'event dialog')
  await page.goto('/')
  await page.getByRole('button', { name: /^Reminders/ }).click()
  await check(page, 'reminders')
})

test('the keyboard scrolls the hours of an empty calendar', async ({ page }) => {
  await page.goto('/calendar?view=day&date=2032-02-02')
  await expect(page.getByText('08:00').first()).toBeVisible()
  const scroller = () =>
    page.evaluate(() => {
      const active = document.activeElement!
      const scrolls = active.scrollHeight > active.clientHeight + 50 && active.id !== 'content'
      return scrolls && !!active.closest('main') ? active.scrollTop : null
    })
  await page.getByRole('button', { name: 'New event' }).focus()
  for (let tries = 0; tries < 15 && (await scroller()) === null; tries++) await page.keyboard.press('Tab')
  const before = await scroller()
  expect(before).not.toBeNull()
  await page.keyboard.press('End')
  await expect.poll(scroller).not.toBe(before)
})

test('the keyboard reaches a task and comes back', async ({ page, request }) => {
  await request.post('/api/tasks', { data: { title: 'By keyboard' } })
  await page.goto('/all')
  const row = page.getByRole('button', { name: 'By keyboard' })
  await expect(row).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()

  await row.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(row).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('complementary', { name: 'Assistant' }).getByRole('textbox')).toBeFocused()
})

test('every page says when the server is away, and recovers', async ({ page }) => {
  test.setTimeout(60_000)
  for (const path of ['/', '/calendar', '/lists', '/all', '/activity', '/settings']) {
    await page.route('**/api/**', (route) => route.abort())
    await page.goto(path)
    const main = page.getByRole('main')
    await expect(main.getByText('LifeOS cannot reach its server.').first(), path).toBeVisible()
    await page.unroute('**/api/**')
    for (const again of (await main.getByRole('button', { name: 'Try again' }).all()).reverse()) await again.click()
    await expect(main.getByText('LifeOS cannot reach its server.'), path).toHaveCount(0)
  }
})

test('the first run leads to a first task', async ({ page }) => {
  await page.route('**/api/lists', (route) =>
    route.fulfill({ json: [{ id: 1, name: 'Inbox', is_inbox: true, open_count: 0, total_count: 0 }] }),
  )
  await page.route('**/api/tasks?*', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/calendar?*', (route) => route.fulfill({ json: { events: [], tasks: [] } }))
  await page.goto('/')
  await check(page, 'first run')
  await page.getByRole('button', { name: 'Add your first task' }).click()
  await expect(page.getByRole('textbox', { name: 'Add a task for today' })).toBeFocused()
})
