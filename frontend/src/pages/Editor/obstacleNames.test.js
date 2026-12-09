import { describe, expect, it } from 'vitest'
import { obstacleInWords, obstacleTitle } from './obstacleNames'

const outlet = (id) => ({ id, kind: 'outlet' })
const vent = { id: 'o9', kind: 'vent' }
const other = (id) => ({ id, kind: 'other' })

describe('naming an obstacle', () => {
  it('gives the only one of its kind no number', () => {
    const list = [outlet('o1'), vent]
    expect(obstacleTitle(list[0], list)).toBe('Outlet')
    expect(obstacleInWords(list[0], list)).toBe('the outlet')
    expect(obstacleInWords(other('o2'), [other('o2')])).toBe('something you marked')
  })

  it('numbers obstacles of one kind in list order, whatever their ids', () => {
    const list = [outlet('o7'), vent, outlet('o2')]
    expect(list.map((o) => obstacleTitle(o, list))).toEqual(['Outlet 1', 'Vent', 'Outlet 2'])
    expect(list.map((o) => obstacleInWords(o, list))).toEqual(['outlet 1', 'the vent', 'outlet 2'])
  })

  it('counts each kind on its own', () => {
    const list = [other('o1'), outlet('o2'), other('o3')]
    expect(obstacleTitle(list[2], list)).toBe('Something else 2')
    expect(obstacleInWords(list[1], list)).toBe('the outlet')
  })
})
