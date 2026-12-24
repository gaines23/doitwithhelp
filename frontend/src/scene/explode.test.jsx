// The exploded view: where each board moves to when the design is pulled apart. Nothing of
// three.js runs here.
import { describe, expect, it } from 'vitest'
import { explode, SPREAD } from './explode.jsx'
import { stepBoxes } from './stepBoxes.jsx'
import { buildSteps } from '../pages/buildSteps'
import fixtures from '../engine/fixtures/assembly.json'

// A box as stepBoxes gives one.
const box = (id, size, position, more = {}) => ({ id, n: 1, rod: false, state: 'done', size, position, ...more })
// The golden Balanced closet, 72 in wide, as boxes. The anchor is the middle of its back
// wall, on the floor.
const BALANCED = stepBoxes(buildSteps(fixtures.cases.find((each) => each.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result).steps, 3)
const ANCHOR = [36, 0, 0]

// Whether two boxes are apart: on one axis at least, there is a gap between them.
const apart = (a, b) => [0, 1, 2].some((axis) => Math.abs(a.position[axis] - b.position[axis]) > (a.size[axis] + b.size[axis]) / 2)
// Whether two boxes touch or cross: on no axis is there a gap.
const touching = (a, b) => !apart(a, b)
const pairs = (boxes) => boxes.flatMap((a, i) => boxes.slice(i + 1).map((b) => [a, b]))

// A value that cannot be changed, all the way down.
const freeze = (value) => {
    if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
    return Object.freeze(value)
}

describe('explode', () => {
    it('moves each box straight away from the anchor, to that many times as far from it', () => {
        const boxes = [box('a', [2, 2, 2], [10, 20, 4]), box('b', [2, 2, 2], [-6, 8, 0])]
        expect(explode(boxes, [0, 0, 0], 2).map((each) => each.position)).toEqual([[20, 40, 8], [-12, 16, 0]])
        // From an anchor that is not at 0, 0, 0: the distance from the anchor is what grows.
        expect(explode(boxes, [2, 4, 0], 1.5).map((each) => each.position)).toEqual([[14, 28, 6], [-10, 10, 0]])
    })

    it('keeps the size of each box, and everything else about it', () => {
        const boxes = [box('rod-1', [29.25, 1.3125, 1.3125], [15.375, 80.5, 11], { n: 16, rod: true, state: 'later' })]
        expect(explode(boxes, ANCHOR, 1.25)).toEqual([
            { id: 'rod-1', n: 16, rod: true, state: 'later', size: [29.25, 1.3125, 1.3125], position: [10.21875, 100.625, 13.75] },
        ])
    })

    it('moves nothing at a spread of 1, and leaves a box at the anchor where it is', () => {
        expect(explode(BALANCED, ANCHOR, 1)).toEqual(BALANCED)
        expect(explode([box('a', [2, 2, 2], [36, 0, 0])], ANCHOR, 3)[0].position).toEqual([36, 0, 0])
    })

    it('spreads by SPREAD when it is told no other', () => {
        expect(SPREAD).toBeGreaterThan(1)
        expect(explode(BALANCED, ANCHOR)).toEqual(explode(BALANCED, ANCHOR, SPREAD))
    })

    it('pulls the boards of the golden plan for Balanced apart, in their order', () => {
        const out = explode(BALANCED, ANCHOR, 1.25)
        expect(out.map((each) => each.id)).toEqual(BALANCED.map((each) => each.id))
        expect(out.map((each) => each.state)).toEqual(BALANCED.map((each) => each.state))
        // The panel at the left wall moves left and up, and out from the back wall.
        expect(out[0]).toMatchObject({ id: 'panel-3', size: [0.75, 83.25, 14], position: [-8.53125, 52.03125, 8.75] })
        // The top shelf is in the middle from side to side, so it only moves up and out.
        expect(out[12]).toMatchObject({ id: 'shelf-5', size: [72, 0.75, 14], position: [36, 104.53125, 8.75] })
    })

    it('leaves a gap between every two boards, where they touched before', () => {
        // In the design, each board touches another.
        expect(pairs(BALANCED).filter(([a, b]) => touching(a, b)).length).toBeGreaterThan(15)
        expect(pairs(explode(BALANCED, ANCHOR)).filter(([a, b]) => touching(a, b))).toEqual([])
    })

    it('does so for every golden plan that is ready', () => {
        let ready = 0
        for (const c of fixtures.cases.filter((each) => each.result.ready)) {
            ready++
            const boxes = stepBoxes(buildSteps(c.result).steps, 1)
            const out = explode(boxes, ANCHOR)
            expect(pairs(out).filter(([a, b]) => touching(a, b)).map(([a, b]) => `${a.id} ${b.id}`), c.name).toEqual([])
            expect(out.map((each) => each.size), c.name).toEqual(boxes.map((each) => each.size))
        }
        expect(ready).toBe(5)
    })

    it('puts nothing under the floor or behind the back wall, anchored on the floor at the back wall', () => {
        for (const each of explode(BALANCED, ANCHOR, 2)) {
            expect(each.position[1] - each.size[1] / 2, each.id).toBeGreaterThanOrEqual(0)
            expect(each.position[2] - each.size[2] / 2, each.id).toBeGreaterThanOrEqual(0)
        }
    })

    it('changes nothing in the boxes it is given, and gives none for none', () => {
        const boxes = freeze(structuredClone(BALANCED))
        const was = JSON.stringify(boxes)
        expect(explode(boxes, ANCHOR)).toHaveLength(16)
        expect(JSON.stringify(boxes)).toBe(was)
        expect(explode([], ANCHOR)).toEqual([])
    })
})