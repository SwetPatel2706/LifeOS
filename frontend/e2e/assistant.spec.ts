import { expect, test, type Page } from '@playwright/test'

// The model is a scripted stand-in: "call <tool> <arguments>" makes it use that tool.
const unique = (name: string) => `${name} ${test.info().project.name}`
const phone = () => test.info().project.name === 'phone'
const call = (tool: string, args: object) => `call ${tool} ${JSON.stringify(args)}`

const input = (page: Page) => page.getByRole('textbox', { name: 'Message the assistant' })
const panel = (page: Page) => page.getByRole('complementary', { name: 'Assistant', exact: true })

async function say(page: Page, text: string) {
  await input(page).fill(text)
  await input(page).press('Enter')
}

async function addTask(page: Page, fields: object): Promise<number> {
  const response = await page.request.post('/api/tasks', { data: fields })
  return (await response.json()).id
}

async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}

test('add a task from the panel and undo it', async ({ page }) => {
  const title = unique('Buy milk')
  await page.goto('/all')
  await expect(page.getByRole('heading', { name: 'All Tasks' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(input(page)).toBeFocused()
  await expect(panel(page)).toContainText('Viewing: All Tasks')

  await say(page, call('create_task', { title }))
  const card = page.getByRole('region', { name: `Added: ${title}` })
  await expect(card).toBeVisible()
  await expect(page.getByText('Done.')).toBeVisible()
  await fitsTheScreen(page)
  await card.getByRole('button', { name: `Undo: Added ${title}` }).click()
  await expect(card.getByText('Undone')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Close assistant' }).click()
  await expect(panel(page)).toBeHidden()
  await expect(page.getByRole('main').getByText(title)).toBeHidden()
})

test('a delete waits, survives a reload, and can be cancelled or confirmed', async ({ page }) => {
  const title = unique('Old essay')
  const id = await addTask(page, { title })
  await page.goto('/assistant')
  await say(page, call('delete_task', { task_id: id }))
  const review = page.getByRole('region', { name: 'Waiting for your approval' })
  await expect(review).toContainText(`Delete task ${title}`)
  await fitsTheScreen(page)

  await page.reload()
  await review.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('Not approved. Nothing was changed.')).toBeVisible()
  expect((await page.request.get(`/api/tasks/${id}`)).status()).toBe(200)

  await say(page, call('delete_task', { task_id: id }))
  await review.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('region', { name: `Deleted: ${title}` })).toBeVisible()
  expect((await page.request.get(`/api/tasks/${id}`)).status()).toBe(404)
})

test('three edits are reviewed together', async ({ page }) => {
  const titles = ['One', 'Two', 'Three'].map(unique)
  const ids = []
  for (const title of titles) ids.push(await addTask(page, { title }))
  await page.goto('/assistant')
  await say(page, ids.map((id) => call('update_task', { task_id: id, priority: 'high' })).join('\n'))
  const review = page.getByRole('region', { name: 'Waiting for your approval' })
  await expect(review).toContainText('Review 3 changes')
  await expect(review).toContainText('Priority: none → high')
  await review.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByRole('region', { name: `Changed: ${titles[2]}` })).toBeVisible()
})

test('a question offers choices, or takes a written answer', async ({ page }) => {
  await page.goto('/assistant')
  const question = { question: 'Which essay?', choices: ['History', 'Physics'] }
  await say(page, call('ask_user', question))
  await page.getByRole('button', { name: 'Physics' }).click()
  await expect(page.getByRole('region', { name: 'Question' })).toBeHidden()
  await expect(page.getByRole('log').getByText('Physics', { exact: true })).toBeVisible()

  await say(page, call('ask_user', question))
  await expect(page.getByRole('region', { name: 'Question' })).toBeVisible()
  await say(page, 'Neither')
  await expect(page.getByRole('log').getByText('Neither', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Question' })).toBeHidden()
})

test('old chats can be opened and continued', async ({ page }) => {
  const [first, second] = [unique('First chat'), unique('Second chat')]
  const log = page.getByRole('log')
  await page.goto('/assistant')
  await say(page, first)
  await expect(log.getByText(first)).toHaveCount(2)
  await page.getByRole('button', { name: 'New chat' }).filter({ visible: true }).click()
  await expect(page.getByText('What would you like to plan or change?')).toBeVisible()
  await say(page, second)
  await expect(log.getByText(second)).toHaveCount(2)

  if (phone()) await page.getByRole('button', { name: 'Previous chats' }).click()
  await page.getByRole('navigation', { name: 'Previous chats' }).getByRole('button', { name: first }).click()
  await expect(log.getByText(first)).toHaveCount(2)
  await say(page, 'And more')
  await expect(log.getByText('And more')).toHaveCount(2)
  await expect(log.getByText(first)).toHaveCount(2)
})

test('the panel and the page share the chat', async ({ page }) => {
  const words = unique('Shared words')
  await page.goto('/upcoming')
  await page.getByRole('button', { name: 'Assistant' }).click()
  await say(page, words)
  await expect(page.getByRole('log').getByText(words)).toHaveCount(2)
  await panel(page).getByRole('button', { name: 'Open the Assistant page' }).click()
  await expect(page).toHaveURL(/\/assistant$/)
  await expect(panel(page)).toBeHidden()
  await expect(page.getByRole('log').getByText(words)).toHaveCount(2)
})

test('only one right panel, and the open task becomes the context', async ({ page }) => {
  const title = unique('Context task')
  await addTask(page, { title })
  await page.goto('/all')
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeHidden()
  await expect(panel(page)).toContainText(`Viewing: ${title}`)
  await panel(page).getByRole('button', { name: `Stop using ${title} as context` }).click()
  await expect(panel(page)).not.toContainText('Viewing')
})

test('a failing model is explained and everything else keeps working', async ({ page }) => {
  await page.goto('/all')
  await page.keyboard.press('Control+k')
  await say(page, 'fail 429 RESOURCE_EXHAUSTED')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('rate limited')
  await alert.getByRole('button', { name: 'Try again' }).click()
  await expect(alert).toContainText('rate limited')
  await fitsTheScreen(page)

  await panel(page).getByRole('button', { name: 'Close assistant' }).click()
  const title = unique('Added by hand')
  await page.getByRole('textbox', { name: 'Add a task', exact: true }).fill(title)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: title })).toBeVisible()
})

test('a lost connection is explained and the message can be sent again', async ({ page }) => {
  const words = unique('Lost words')
  await page.goto('/assistant')
  await page.route('**/api/assistant/run', (route) => route.abort())
  await say(page, words)
  await expect(page.getByRole('alert')).toContainText('could not be reached')
  await page.unroute('**/api/assistant/run')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('log').getByText(words)).toHaveCount(2)
  await expect(page.getByRole('alert')).toBeHidden()
})
