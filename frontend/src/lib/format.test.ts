import { expect, test } from 'vitest'
import { formatDay, formatMoment, localParts } from './format'

const today = '2026-12-30'

test.each([
  ['2026-12-30', 'Today'],
  ['2026-12-31', 'Tomorrow'],
  ['2026-12-29', 'Yesterday'],
  ['2027-01-02', 'Sat'],
  ['2026-12-20', '20 Dec'],
  ['2027-02-01', '1 Feb 2027'],
])('formats %s as %s', (date, expected) => {
  expect(formatDay(date, today)).toBe(expected)
})

test('adds the time without seconds', () => {
  expect(formatMoment(today, '17:00:00', today)).toBe('Today 17:00')
})

test('reads a timestamp in the given timezone across midnight', () => {
  expect(localParts('2026-01-05T20:00:00Z', 'Asia/Kolkata')).toEqual({
    day: '2026-01-06',
    time: '01:30',
  })
})
