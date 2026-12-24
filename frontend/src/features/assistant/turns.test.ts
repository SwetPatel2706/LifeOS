import type { Message } from '@ag-ui/client'
import { expect, test } from 'vitest'
import { describeWork, toBlocks } from './turns'

const user = (content: string): Message => ({ id: content, role: 'user', content })
const reply = (content: string): Message => ({ id: content, role: 'assistant', content })
const call = (name: string): Message => ({
  id: name,
  role: 'assistant',
  content: '',
  toolCalls: [{ id: name, type: 'function', function: { name, arguments: '{}' } }],
})
const result = (id: string, value: object): Message => ({
  id,
  role: 'tool',
  toolCallId: id,
  content: JSON.stringify(value),
})
const change = { action: 'created', kind: 'task', item: { id: 1, title: 'Milk' }, change_set_id: 1 }
const types = (messages: Message[]) => toBlocks(messages).map((block) => block.type)

test('a look-up is shown before the reply when nothing was changed', () => {
  expect(types([user('a'), result('1', { tasks: [], total: 0 }), reply('None')])).toEqual([
    'user',
    'found',
    'text',
  ])
})

test('a look-up on the way to a change is left out', () => {
  const messages = [user('a'), result('1', { tasks: [] }), result('2', change), reply('Done')]
  expect(types(messages)).toEqual(['user', 'change', 'text'])
  expect(types([user('a'), result('2', change), result('1', { tasks: [] })])).toEqual([
    'user',
    'change',
  ])
})

test('each request decides for itself', () => {
  const messages = [user('a'), result('2', change), user('b'), result('1', { events: [] })]
  expect(types(messages)).toEqual(['user', 'change', 'user', 'found'])
})

test('answers read as the user, errors are hidden, a rejection shows once', () => {
  const messages = [
    result('1', { answer: 'Physics' }),
    result('2', { error: 'Not found' }),
    result('3', { rejected: 'no' }),
    result('4', { rejected: 'no' }),
    { ...result('5', {}), content: 'not json' } as Message,
  ]
  expect(types(messages)).toEqual(['user', 'rejected'])
})

test('says what it is doing', () => {
  expect(describeWork([user('a')])).toBe('Thinking…')
  expect(describeWork([user('a'), call('list_tasks')])).toBe('Looking it up…')
  expect(describeWork([call('create_task'), result('create_task', change)])).toBe('Thinking…')
})
