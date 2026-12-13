import { describe, expect, it } from 'vitest'
import { aiLook, groupByDay } from '../app/utils/format'

describe('groupByDay', () => {
  it('puts things under the day they happened, newest group first, empty groups left out', () => {
    const now = new Date(2026, 11, 12, 15, 0).getTime()
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime()
    const items = [at(12, 14), at(12, 0), at(11, 23), at(8, 9), at(1, 9)]
    const groups = groupByDay(items, t => t, now)
    expect(groups.map(g => [g.label, g.items.length])).toEqual([['Today', 2], ['Yesterday', 1], ['This week', 1], ['Earlier', 1]])
    expect(groupByDay([at(11, 10)], t => t, now).map(g => g.label)).toEqual(['Yesterday'])
  })
})

describe('aiLook', () => {
  it('gives each state its own words and icon', () => {
    const states = ['ready', 'answering', 'waking', 'asleep', 'down']
    const looks = states.map(s => aiLook(s))
    expect(looks.map(l => l.state)).toEqual(states)
    expect(new Set(looks.map(l => l.text)).size).toBe(5)
    expect(new Set(looks.map(l => l.icon)).size).toBe(5)
    expect(aiLook('ready')).toMatchObject({ text: 'AI ready', color: 'success' })
  })

  it('says the page is reconnecting whatever the model was doing', () => {
    expect(aiLook('answering', false)).toMatchObject({ state: 'offline', text: 'Reconnecting…', color: 'warning' })
  })

  it('reads a state it does not know as off, not as an error', () => {
    expect(aiLook('rebooting').state).toBe('down')
    expect(aiLook('offline').state).toBe('down')
  })
})
