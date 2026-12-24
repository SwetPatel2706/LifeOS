import { expect, test, type Page } from '@playwright/test'

/** Names are unique per run and screen size, because the database is shared. */
const unique = (name: string) => `${name} ${test.info().project.name}`

const phone = () => test.info().project.name === 'phone'

async function addTask(page: Page, title: string, box = 'Add a task') {
  await page.getByRole('textbox', { name: box, exact: true }).fill(title)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: title })).toBeVisible()
}

const panel = (page: Page) => page.getByRole('complementary', { name: 'Task details' })

async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}

test('add, edit and undo a task', async ({ page }) => {
  const title = unique('Essay')
  await page.goto('/all')
  await addTask(page, title)

  await page.getByRole('button', { name: title }).click()
  const details = panel(page)
  await details.getByRole('button', { name: 'Add detail' }).click()
  await details.getByRole('radio', { name: 'High' }).click()
  await expect(details.getByRole('radio', { name: 'High' })).toBeChecked()
  await details.getByLabel('Due date').fill('2030-05-01')
  await expect(details.getByLabel('Due time')).toBeEnabled()
  await details.getByRole('button', { name: 'Close task' }).click()

  const row = page.getByRole('button', { name: title })
  await expect(row).toContainText('Due 1 May 2030')
  await expect(row).toContainText('High')
  await fitsTheScreen(page)

  await page.getByRole('link', { name: 'Activity' }).or(page.getByRole('link', { name: 'Lists' })).first().click()
  if (phone()) await page.getByRole('main').getByRole('link', { name: 'Activity' }).click()
  await expect(page.getByText('Due date: empty → 2030-05-01').first()).toBeVisible()
  await page.getByRole('button', { name: `Undo: Edited "${title}"` }).first().click()
  await expect(page.getByText('Undone').first()).toBeVisible()
  await page.goto('/all')
  await expect(page.getByRole('button', { name: title })).not.toContainText('Due')
})

test('subtasks: complete all, then undo from the toast', async ({ page }) => {
  const title = unique('Project')
  await page.goto('/all')
  await addTask(page, title)
  await page.getByRole('button', { name: title }).click()
  await panel(page).getByRole('button', { name: 'Add detail' }).click()
  await addTask(page, unique('Step'), 'Add a subtask')
  await panel(page).getByRole('button', { name: 'Close task' }).click()

  await page.getByRole('checkbox', { name: `Complete ${title}` }).click()
  await page.getByRole('button', { name: 'Complete all' }).click()
  await expect(page.getByRole('checkbox', { name: `Reopen ${title}` })).toBeChecked()

  await page.locator('[data-sonner-toast]', { hasText: 'Completed' }).getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('checkbox', { name: `Complete ${title}` })).not.toBeChecked()
  await expect(page.getByRole('button', { name: title })).toContainText('0/1')
})

test('lists: create, rename, delete and undo', async ({ page }) => {
  const name = unique('College')
  await page.goto(phone() ? '/lists' : '/')
  await page.getByRole('button', { name: 'New list' }).click()
  await page.getByRole('textbox', { name: 'List name' }).fill(name)
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name }).click()
  await addTask(page, unique('Lab report'), `Add a task to ${name}`)
  await fitsTheScreen(page)

  await page.getByRole('button', { name: 'Rename list' }).click()
  await page.getByRole('textbox', { name: 'List name' }).fill(`${name} 2`)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: `${name} 2` })).toBeVisible()

  await page.getByRole('button', { name: 'Delete list' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('holds 1 task')
  await page.getByRole('button', { name: 'Delete tasks too' }).click()
  await page.locator('[data-sonner-toast]', { hasText: 'List deleted' }).getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('link', { name: `${name} 2` }).first()).toBeVisible()
})

test('delete a task and search', async ({ page }) => {
  const title = unique('Groceries')
  await page.goto('/')
  await page.getByRole('button', { name: 'Add task' }).click()
  await addTask(page, title, 'Add a task for today')
  await page.getByRole('searchbox', { name: 'Search tasks' }).fill(title)
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: title }).click()
  await panel(page).getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(title)
  await panel(page).getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('No task titles match.')).toBeVisible()
  await page.locator('[data-sonner-toast]', { hasText: 'Task deleted' }).getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: title })).toBeVisible()
})

test('touch targets are at least 44px on a phone', async ({ page }) => {
  test.skip(!phone(), 'phone only')
  await page.goto('/all')
  await addTask(page, unique('Target'))
  for (const path of ['/', '/all', '/lists', '/activity']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('a, button:not([role=checkbox]), input, select, label')]
        .filter((element) => {
          const { width, height } = element.getBoundingClientRect()
          return width > 1 && height > 1 && height < 43.5
        })
        .map((element) => element.outerHTML.slice(0, 120)),
    )
    expect(small, path).toEqual([])
    await fitsTheScreen(page)
  }
})

test('undoing something changed since asks first', async ({ page }) => {
  const title = unique('Draft')
  await page.goto('/all')
  await addTask(page, title)
  await page.getByRole('button', { name: title }).click()
  const field = panel(page).getByRole('textbox', { name: 'Title' })
  await field.fill(`${title} two`)
  await field.press('Enter')
  await expect(page.getByRole('button', { name: `${title} two` })).toBeVisible()
  await expect(field).toHaveValue(`${title} two`)

  await page.goto('/activity')
  await page.getByRole('button', { name: `Undo: Added task "${title}"` }).click()
  await expect(page.getByRole('alertdialog')).toContainText('changed again')
  await page.getByRole('button', { name: 'Undo anyway' }).click()
  await page.goto('/all')
  await expect(page.getByRole('button', { name: title })).toHaveCount(0)
})

test('a task removed by undo does not stay in the panel', async ({ page }) => {
  const title = unique('Fleeting')
  await page.goto('/all')
  await addTask(page, title)
  await page.getByRole('button', { name: title }).click()
  await expect(panel(page).getByRole('textbox', { name: 'Title' })).toHaveValue(title)
  await page.locator('[data-sonner-toast]', { hasText: 'Task added' }).getByRole('button', { name: 'Undo' }).click()
  await expect(panel(page)).toContainText('This task no longer exists.')
})
