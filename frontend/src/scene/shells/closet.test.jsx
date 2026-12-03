import { describe, expect, it } from 'vitest'
import { closetShell } from './closet.jsx'

const find = (shell, key) => shell.items.find((item) => item.key === key)

// 4.8 and 0.6 aren't exact in floating point, so compare number by number.
function expectClose(actual, expected) {
    expect(actual).toHaveLength(expected.length)
    expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 9))
}

describe('closetShell at 72 x 96 x 24', () => {
    const shell = closetShell({ W: 72, H: 96, D: 24 })

    it('puts the back wall behind the zone', () => {
        expect(find(shell, 'back').size).toEqual([74, 96, 1])
        expect(find(shell, 'back').position).toEqual([36, 48, -0.5])
    })

    it('has 16 items, each with its own key', () => {
        expect(shell.items).toHaveLength(16)
        expect(new Set(shell.items.map((item) => item.key)).size).toBe(16)
    })

    it('puts the top of the door opening at 80 in', () => {
        expect(shell.oh).toBe(80)
    })

    it('fills the wall above the opening', () => {
        expect(find(shell, 'header').size).toEqual([66, 16, 4.5])
        expect(find(shell, 'header').position).toEqual([36, 88, 26.25])
    })

    it('runs the left baseboard from the casing along the front wall', () => {
        expectClose(find(shell, 'baseboard-left').size, [316.5, 4.5, 0.6])
        expectClose(find(shell, 'baseboard-left').position, [-158.75, 2.25, 28.8])
    })

    it('mirrors the right-hand pieces about the middle of the closet', () => {
        for (const name of ['side', 'front', 'jamb', 'casing', 'baseboard']) {
            const left = find(shell, `${name}-left`)
            const right = find(shell, `${name}-right`)
            expectClose(right.size, left.size)
            expectClose(right.position, [72 - left.position[0], left.position[1], left.position[2]])
        }
    })

    it('lays the floor at the bottom, facing up, and the ceiling at the top, facing down', () => {
        expect(find(shell, 'floor').position).toEqual([36, 0, 164])
        expect(find(shell, 'floor').rotationX).toBe(-Math.PI / 2)
        expect(find(shell, 'ceiling').position).toEqual([36, 96, 164])
        expect(find(shell, 'ceiling').rotationX).toBe(Math.PI / 2)
    })

    it('tags every item with a wall and a material the room knows', () => {
        const walls = ['floor', 'ceiling', 'back', 'left', 'right', 'front']
        const materials = ['floor', 'ceil', 'inner', 'wall', 'trim']
        for (const item of shell.items) {
            expect(walls).toContain(item.wall)
            expect(materials).toContain(item.material)
        }
    })

    it('describes the clear door opening between the jambs', () => {
        expect(shell.opening).toEqual({ x0: 3.75, x1: 68.25, top: 80, z: 24 })
    })
})

describe('closetShell under a low ceiling', () => {
    it('keeps 3.5 in of wall above the opening', () => {
        const shell = closetShell({ W: 72, H: 72, D: 24 })
        expect(shell.oh).toBe(68.5)
        expect(find(shell, 'header').size).toEqual([66, 3.5, 4.5])
    })
})
