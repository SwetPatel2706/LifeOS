import { expect, test } from '@playwright/test'

/** The demo from start to end in one visit, by clicking only. */
test('a day with LifeOS, without a dead end', async ({ page, request }) => {
  test.setTimeout(60_000)
  const phone = test.info().project.name === 'phone'
  const { today } = await (await request.get('/api/meta')).json()
  await page.clock.setFixedTime(new Date(`${today}T13:40:00+05:30`))
  const go = async (name: string) => {
    if (phone && ['Settings', 'Activity', 'Demo list'].includes(name)) {
      await page.getByRole('navigation', { name: 'Tabs' }).getByRole('link', { name: 'Lists' }).click()
    }
    await page.getByRole('link', { name, exact: phone ? undefined : false }).first().click()
  }
  const toast = (text: string) => page.locator('[data-sonner-toast]', { hasText: text })
  const panel = page.getByRole('complementary', { name: 'Task details' })

  await page.goto(phone ? '/lists' : '/')
  await page.getByRole('button', { name: 'New list' }).click()
  await page.getByRole('textbox', { name: 'List name' }).fill('Demo list')
  await page.keyboard.press('Enter')
  await go('Demo list')
  await page.getByRole('textbox', { name: 'Add a task to Demo list' }).fill('Demo report')
  await page.keyboard.press('Enter')

  await page.getByRole('button', { name: 'Demo report' }).click()
  await panel.getByLabel('Day', { exact: true }).fill(today)
  await expect(panel.getByLabel('Start time')).toBeEnabled()
  await panel.getByRole('button', { name: 'Close task' }).click()

  await go('Today')
  await page.getByRole('button', { name: 'Plan my day' }).click()
  const plan = page.getByRole('dialog', { name: 'Plan for today' })
  await plan.getByRole('button', { name: /^Apply/ }).click()
  await expect(plan).toBeHidden()
  const timeline = page.getByRole('list', { name: 'Timeline' })
  await expect(timeline).toContainText('Demo report')

  await timeline.getByRole('button', { name: /Demo report/ }).click()
  await panel.getByRole('button', { name: /^Remind/ }).click()
  await expect(panel.getByRole('button', { name: /^Reminder Today/ })).toBeVisible()
  await panel.getByRole('button', { name: 'Close task' }).click()
  await page.getByRole('button', { name: /^Reminders/ }).click()
  await page.getByRole('button', { name: 'Done: Demo report' }).click()
  await toast('Completed').getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: /^Reminders/ }).click()
  await expect(page.getByRole('button', { name: 'Done: Demo report' })).toBeVisible()
  await page.keyboard.press('Escape')

  await go('Calendar')
  await expect(page.locator('.cal-block', { hasText: 'Demo report' }).first()).toBeVisible()
  await go('Assistant')
  await expect(page.getByRole('main').getByRole('textbox')).toBeVisible()
  await go('Settings')
  await expect(page.getByRole('switch', { name: 'Ask before every AI change' })).toBeVisible()
  await go('Activity')
  await page.getByRole('button', { name: 'Undo: Planned the day' }).first().click()
  await expect(toast('Undone').first()).toBeVisible()
})
