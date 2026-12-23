// Which panels the drag handles move. The handles themselves are drawn in the 3D view.
import { describe, expect, it } from 'vitest'
import { dragPanels } from './dragPanels.jsx'
import { sections } from '../engine'
import fixtures from '../engine/fixtures/balanced_before_end_panels.json'

// The Balanced layout at 72 x 96 x 24 in with drawers.
const balanced = fixtures.cases[0].parts
const W = 72 * 32
const T = 24   // the board thickness in stored units, 3/4 in
const byId = (parts, id) => parts.find((p) => p.id === id)
// Balanced with two more panels like its own, at the left wall and at the right. The rods
// stop at their faces. The top shelf still runs wall to wall and lies on top of all four.
const walled = [
    ...balanced.map((p) => (p.type === 'rod' ? { ...p, x0: Math.max(p.x0, T), x1: Math.min(p.x1, W - T) } : p)),
    { ...byId(balanced, 'panel-1'), id: 'panel-3', x: 0 },
    { ...byId(balanced, 'panel-1'), id: 'panel-4', x: W - T },
]
// The ids of the panels the two handles would move: null where there is no handle.
const ids = ({ left, right }) => [left?.id ?? null, right?.id ?? null]
// The span of a selected panel, as Handles makes it: one board wide.
const spanOf = (panel) => ({ x0: panel.x, x1: panel.x + T, z: panel.z, d: panel.d })

describe('dragPanels', () => {
    it('gives a selected panel both handles', () => {
        const panel = byId(balanced, 'panel-1')
        expect(ids(dragPanels(balanced, spanOf(panel), panel, W))).toEqual(['panel-1', 'panel-1'])
    })

    it('gives a part the panel at each of its ends, and none at an end on a bare wall', () => {
        expect(ids(dragPanels(balanced, byId(balanced, 'shelf-2'), null, W))).toEqual(['panel-1', 'panel-2'])
        expect(ids(dragPanels(balanced, byId(balanced, 'rod-1'), null, W))).toEqual([null, 'panel-1'])
        expect(ids(dragPanels(balanced, byId(balanced, 'rod-3'), null, W))).toEqual(['panel-2', null])
        expect(ids(dragPanels(balanced, byId(balanced, 'shelf-5'), null, W))).toEqual([null, null])
    })

    it('gives a selected section the panels at its edges', () => {
        const [left, tower] = sections(balanced, W, T)
        expect(ids(dragPanels(balanced, { kind: 'section', ...left }, null, W))).toEqual([null, 'panel-1'])
        expect(ids(dragPanels(balanced, { kind: 'section', ...tower }, null, W))).toEqual(['panel-1', 'panel-2'])
    })

    it('gives a selected panel at a side wall no handle', () => {
        for (const id of ['panel-3', 'panel-4']) {
            const panel = byId(walled, id)
            expect(ids(dragPanels(walled, spanOf(panel), panel, W)), id).toEqual([null, null])
        }
    })

    it('gives no handle at an end that is on the face of a panel at a side wall', () => {
        expect(ids(dragPanels(walled, byId(walled, 'rod-1'), null, W))).toEqual([null, 'panel-1'])
        expect(ids(dragPanels(walled, byId(walled, 'rod-3'), null, W))).toEqual(['panel-2', null])
        const [first, , last] = sections(walled, W, T)
        expect(ids(dragPanels(walled, { kind: 'section', ...first }, null, W))).toEqual([null, 'panel-1'])
        expect(ids(dragPanels(walled, { kind: 'section', ...last }, null, W))).toEqual(['panel-2', null])
    })

    it('gives no handle to a top shelf that lies on the panels at both walls', () => {
        expect(ids(dragPanels(walled, byId(walled, 'shelf-5'), null, W))).toEqual([null, null])
    })

    it('still gives both handles to a panel 1/32 in off a wall', () => {
        const panel = { ...byId(walled, 'panel-3'), x: 1 }
        expect(ids(dragPanels([panel], spanOf(panel), panel, W))).toEqual(['panel-3', 'panel-3'])
    })

    it('returns the panels themselves, as stored', () => {
        const { left, right } = dragPanels(balanced, byId(balanced, 'shelf-2'), null, W)
        expect([left, right]).toEqual([byId(balanced, 'panel-1'), byId(balanced, 'panel-2')])
        expect(left).toBe(byId(balanced, 'panel-1'))
    })

    it('takes an end within 1 in of a face as on that panel, and an end 1 in off as on none', () => {
        const shelf = byId(balanced, 'shelf-2')
        expect(ids(dragPanels(balanced, { ...shelf, x0: shelf.x0 + 31, x1: shelf.x1 - 31 }, null, W))).toEqual(['panel-1', 'panel-2'])
        expect(ids(dragPanels(balanced, { ...shelf, x0: shelf.x0 + 32, x1: shelf.x1 - 32 }, null, W))).toEqual([null, null])
    })

    it('does not take a divider for a panel: half a split shelf has no handle at its seam', () => {
        const shelf = byId(balanced, 'shelf-2')
        const middle = (shelf.x0 + shelf.x1) / 2
        const divider = { id: 'divider-1', type: 'divider', x: middle - T / 2, y0: shelf.y, h: 360, z: 0, d: shelf.d }
        const parts = [divider, ...balanced]
        expect(ids(dragPanels(parts, { ...shelf, x1: middle }, null, W))).toEqual(['panel-1', null])
        expect(ids(dragPanels(parts, { ...shelf, x0: middle }, null, W))).toEqual([null, 'panel-2'])
    })
})