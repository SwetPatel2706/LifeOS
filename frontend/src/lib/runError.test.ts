import { expect, test } from 'vitest'
import { describeRunError } from './runError'

test.each([
  ['429 RESOURCE_EXHAUSTED', /rate limited/],
  ['403 PERMISSION_DENIED. free tier is not available', /refused the API key/],
  ['connection reset', /could not reply/],
])('%s', (message, expected) => {
  expect(describeRunError(message)).toMatch(expected)
})
