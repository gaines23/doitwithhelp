// The boards the instructions' 3D view draws, as boxes. Where a board goes and which step
// puts it up are tested in engine/assembly and in pages/buildSteps.test.jsx. Nothing of
// three.js runs here.
import { describe, expect, it } from 'vitest'
import { stepBoxes } from './stepBoxes.jsx'
import { railBoxes } from './railBoxes.jsx'
import { buildSteps } from '../pages/buildSteps'
import { wallMount } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

// A step made by hand, with only what a box is made from. Its box is in stored units,
// 1/32 inch: x from the left wall, y up from the floor, z out from the back wall.
const step = (n, type, box) => ({ n, id: `${type}-${n}`, type, box })
const PANEL = step(1, 'panel', { x0: 960, x1: 984, y0: 0, y1: 2664, z0: 0, z1: 448 })
const SHELF = step(2, 'shelf', { x0: 984, x1: 1544, y0: 1128, y1: 1152, z0: 0, z1: 448 })
const ROD = step(3, 'rod', { x0: 24, x1: 960, y0: 2555, y1: 2597, z0: 331, z1: 373 })
const KICK = step(4, 'kick', { x0: 984, x1: 1544, y0: 0, y1: 112, z0: 372, z1: 396 })

// The steps of the golden plan whose name starts with these words.
const stepsOf = (start) => buildSteps(fixtures.cases.find((each) => each.name.startsWith(start)).result).steps
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'

// A value that cannot be changed, all the way down.
const freeze = (value) => {
    if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
    return Object.freeze(value)
}

describe('stepBoxes', () => {
    it('gives a box for each step, in inches: its size along the wall, up and out, and its middle', () => {
        expect(stepBoxes([PANEL, SHELF], 1)).toEqual([
            { id: 'panel-1', n: 1, rod: false, state: 'current', size: [0.75, 83.25, 14], position: [30.375, 41.625, 7] },
            { id: 'shelf-2', n: 2, rod: false, state: 'later', size: [17.5, 0.75, 14], position: [39.5, 35.625, 7] },
        ])
    })

    it('says which boxes are rods, so they can be drawn round', () => {
        const boxes = stepBoxes([PANEL, SHELF, ROD, KICK], 1)
        expect(boxes.map((box) => box.rod)).toEqual([false, false, true, false])
        // A rod's box is the square around it: as high as it is deep.
        expect(boxes[2].size).toEqual([29.25, 1.3125, 1.3125])
        expect(boxes[2].position).toEqual([15.375, 80.5, 11])
    })

    it('says where the build is at a step: the boards before it are done, its own is current, the rest come later', () => {
        const steps = [PANEL, SHELF, ROD, KICK]
        const states = (at) => stepBoxes(steps, at).map((box) => box.state)
        expect(states(1)).toEqual(['current', 'later', 'later', 'later'])
        expect(states(2)).toEqual(['done', 'current', 'later', 'later'])
        expect(states(3)).toEqual(['done', 'done', 'current', 'later'])
        expect(states(4)).toEqual(['done', 'done', 'done', 'current'])
        // Exactly one board is current at every step.
        for (const at of [1, 2, 3, 4]) expect(states(at).filter((state) => state === 'current')).toHaveLength(1)
    })

    it('goes by the number of each step, not by its place in the list', () => {
        const steps = [{ ...KICK, n: 9 }, { ...PANEL, n: 7 }, { ...SHELF, n: 8 }]
        expect(stepBoxes(steps, 8).map((box) => [box.n, box.state])).toEqual([[9, 'later'], [7, 'done'], [8, 'current']])
    })

    it('calls every board still to come when it is given no step, and every board done past the last one', () => {
        const steps = [PANEL, SHELF, ROD]
        expect(stepBoxes(steps).map((box) => box.state)).toEqual(['later', 'later', 'later'])
        expect(stepBoxes(steps, null).map((box) => box.state)).toEqual(['later', 'later', 'later'])
        expect(stepBoxes(steps, 0).map((box) => box.state)).toEqual(['later', 'later', 'later'])
        expect(stepBoxes(steps, 4).map((box) => box.state)).toEqual(['done', 'done', 'done'])
    })

    it('gives none for no steps', () => {
        expect(stepBoxes([], 1)).toEqual([])
    })

    it('changes nothing in the steps it is given', () => {
        const steps = freeze(stepsOf(BALANCED))
        const was = JSON.stringify(steps)
        expect(stepBoxes(steps, 5)).toHaveLength(16)
        expect(JSON.stringify(steps)).toBe(was)
    })

    it('boxes the steps of the golden plan for Balanced, in the order to build in', () => {
        const boxes = stepBoxes(stepsOf(BALANCED), 3)
        expect(boxes.map((box) => `${box.n} ${box.id} ${box.state}`)).toEqual([
            '1 panel-3 done', '2 panel-1 done', '3 rail-1 current', '4 panel-2 later', '5 rail-2 later', '6 panel-4 later', '7 rail-3 later',
            '8 kick-1 later', '9 shelf-1 later', '10 shelf-2 later', '11 shelf-3 later', '12 shelf-4 later', '13 shelf-5 later',
            '14 rod-2 later', '15 rod-3 later', '16 rod-1 later',
        ])
        // The panel at the left wall, the toe kick, the top shelf from wall to wall, and a rod.
        expect(boxes[0]).toEqual({ id: 'panel-3', n: 1, rod: false, state: 'done', size: [0.75, 83.25, 14], position: [0.375, 41.625, 7] })
        expect(boxes[7]).toEqual({ id: 'kick-1', n: 8, rod: false, state: 'later', size: [17.5, 3.5, 0.75], position: [39.5, 1.75, 12] })
        expect(boxes[12]).toEqual({ id: 'shelf-5', n: 13, rod: false, state: 'later', size: [72, 0.75, 14], position: [36, 83.625, 7] })
        expect(boxes[15]).toEqual({ id: 'rod-1', n: 16, rod: true, state: 'later', size: [29.25, 1.3125, 1.3125], position: [15.375, 80.5, 11] })
        expect(boxes.filter((box) => box.rod).map((box) => box.id)).toEqual(['rod-2', 'rod-3', 'rod-1'])
    })

    it('puts each rail where the editor\'s 3D view draws it', async () => {
        const { design } = fixtures.cases.find((each) => each.name.startsWith(BALANCED))
        const { rails } = await wallMount(design)
        const drawn = railBoxes(rails)
        expect(drawn).toHaveLength(3)
        const boxes = stepBoxes(stepsOf(BALANCED), 1)
        for (const rail of drawn) {
            const box = boxes.find((each) => each.id === rail.id)
            expect([box.size, box.position], rail.id).toEqual([rail.size, rail.position])
        }
    })

    it('boxes every golden plan that is ready: one box a step, each with a size above nothing', () => {
        let ready = 0
        for (const c of fixtures.cases.filter((each) => each.result.ready)) {
            ready++
            const steps = buildSteps(c.result).steps
            const boxes = stepBoxes(steps, 1)
            expect(boxes.map((box) => box.id), c.name).toEqual(steps.map((each) => each.id))
            for (const box of boxes) {
                expect(box.size.every((length) => length > 0), `${c.name} ${box.id}`).toBe(true)
                expect([...box.size, ...box.position].every(Number.isFinite), `${c.name} ${box.id}`).toBe(true)
            }
        }
        expect(ready).toBe(5)
    })
})