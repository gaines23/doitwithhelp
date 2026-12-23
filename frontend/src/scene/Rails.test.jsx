// The rails the 3D view draws on the back wall. Where a rail goes is tested in
// engine/mount/mount.test.jsx. Nothing of three.js runs here: Rails is rendered inside an
// <svg> and Board is replaced by a <rect> that carries what it was given.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import Rails from './Rails.jsx'
import { railBoxes } from './railBoxes.jsx'
import { wallMount } from '../engine'
import fixtures from '../engine/fixtures/balanced.json'

vi.mock('./Board', () => ({
    default: ({ size, position, material }) => <rect data-size={size.join(' ')} data-position={position.join(' ')} data-material={material} />,
}))
// The box that shows a selected rail through what is in front of it.
vi.mock('./ShowThrough', () => ({
    default: ({ size, position }) => <circle data-size={size.join(' ')} data-position={position.join(' ')} />,
}))

// The Balanced layout at 72 x 96 x 24 in: sections from 3/4 to 30 in, 30 3/4 to 48 1/4 in
// and 49 to 71 1/4 in, under a top shelf whose underside is 83 1/4 in up.
const { zone, parts } = fixtures.cases[0]
const lifted = parts.map((part) => (part.id === 'shelf-5' ? { ...part, y: part.y + 32 } : part))
// A rail 3 1/2 in wide and 3/4 in thick, as wallMount gives one.
const rail = (id, x0, x1, change = {}) => ({ id, x0, x1, y: 2664, length: x1 - x0, width: 112, thickness: 24, ...change })

afterEach(cleanup)

describe('railBoxes', () => {
    it('gives a box for each rail, in inches: between its faces, its top under the shelf, flat on the back wall', () => {
        expect(railBoxes([rail('rail-1', 24, 960), rail('rail-2', 984, 1544)])).toEqual([
            { id: 'rail-1', size: [29.25, 3.5, 0.75], position: [15.375, 81.5, 0.375], blocked: false },
            { id: 'rail-2', size: [17.5, 3.5, 0.75], position: [39.5, 81.5, 0.375], blocked: false },
        ])
    })

    it('says which rails have something in their way: a part or an obstacle', () => {
        const clear = { parts: [], obstacles: [] }
        const rails = [rail('rail-1', 24, 960, { inWay: { parts: ['shelf-9'], obstacles: [] } }), rail('rail-2', 984, 1544, { inWay: { parts: [], obstacles: ['o-1'] } }), rail('rail-3', 1568, 2280, { inWay: clear })]
        expect(railBoxes(rails).map((box) => box.blocked)).toEqual([true, true, false])
    })

    it('takes the width and the thickness from the rail', () => {
        expect(railBoxes([rail('rail-1', 16, 960, { width: 96, thickness: 16, y: 2672 })])).toEqual([
            { id: 'rail-1', size: [29.5, 3, 0.5], position: [15.25, 82, 0.25], blocked: false },
        ])
    })

    it('leaves out a rail with no width, and gives none for no rails', () => {
        expect(railBoxes([rail('rail-1', 24, 960, { width: null }), rail('rail-2', 984, 1544)]).map((box) => box.id)).toEqual(['rail-2'])
        expect(railBoxes([])).toEqual([])
    })

    it('boxes the rails of a real design as wallMount gives them', async () => {
        const { rails } = await wallMount({ zone, parts })
        expect(railBoxes(rails)).toEqual([
            { id: 'rail-1', size: [29.25, 3.5, 0.75], position: [15.375, 81.5, 0.375], blocked: false },
            { id: 'rail-2', size: [17.5, 3.5, 0.75], position: [39.5, 81.5, 0.375], blocked: false },
            { id: 'rail-3', size: [22.25, 3.5, 0.75], position: [60.125, 81.5, 0.375], blocked: false },
        ])
    })
})

describe('Rails', () => {
    const show = (props) => <svg><Rails zone={zone} parts={parts} material="board" highlight="highlight" caution="caution" selectedId={null} {...props} /></svg>
    // The boxes that show through, as [size, position].
    const through = (container) => [...container.querySelectorAll('circle')].map((box) => [box.dataset.size, box.dataset.position])
    // What each drawn board was given: [size, position, material].
    const drawn = (container) => [...container.querySelectorAll('rect')].map((rect) => [rect.dataset.size, rect.dataset.position, rect.dataset.material])

    it('draws a board for each rail of the design, in the board material', async () => {
        const { container } = render(show())
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
        expect(drawn(container)).toEqual([
            ['29.25 3.5 0.75', '15.375 81.5 0.375', 'board'],
            ['17.5 3.5 0.75', '39.5 81.5 0.375', 'board'],
            ['22.25 3.5 0.75', '60.125 81.5 0.375', 'board'],
        ])
    })

    it('draws the selected rail, and only that one, in the highlight', async () => {
        const { container } = render(show({ selectedId: 'rail-2' }))
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
        expect(drawn(container).map((board) => board[2])).toEqual(['board', 'highlight', 'board'])
        // And it shows through what is in front of it: the door header hides most of a rail.
        expect(through(container)).toEqual([['17.5 3.5 0.75', '39.5 81.5 0.375']])
    })

    it('shows nothing through while no rail is selected', async () => {
        const { container } = render(show())
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
        expect(through(container)).toEqual([])
    })

    it('draws a rail with something in its way in the warning colour, unless it is the selected one', async () => {
        // A shelf 1 in under the top shelf of the first section, in the space its rail needs.
        const shelf = { id: 'shelf-99', type: 'shelf', x0: 24, x1: 960, y: 2656, z: 0, d: 448, contents: 'folded' }
        const { container, rerender } = render(show({ parts: [...parts, shelf] }))
        await waitFor(() => expect(drawn(container).map((board) => board[2])).toEqual(['caution', 'board', 'board']))
        rerender(show({ parts: [...parts, shelf], selectedId: 'rail-1' }))
        await waitFor(() => expect(drawn(container).map((board) => board[2])).toEqual(['highlight', 'board', 'board']))
    })

    it('highlights no rail when the selected part is not a rail', async () => {
        const { container } = render(show({ selectedId: 'shelf-5' }))
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
        expect(drawn(container).map((board) => board[2])).toEqual(['board', 'board', 'board'])
    })

    it('follows the design: no rail once the top shelf is lifted off the panels, and three again when it is back', async () => {
        const { container, rerender } = render(show())
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
        rerender(show({ parts: lifted }))
        await waitFor(() => expect(drawn(container)).toHaveLength(0))
        rerender(show())
        await waitFor(() => expect(drawn(container)).toHaveLength(3))
    })

    it('draws nothing for a space with no parts, or with no size yet', async () => {
        const empty = render(show({ parts: [] }))
        const unsized = render(show({ zone: { ...zone, depth: { value: null, source: null } } }))
        // Give both answers time to arrive.
        await wallMount({ zone, parts })
        await waitFor(() => expect(drawn(empty.container)).toEqual([]))
        expect(drawn(unsized.container)).toEqual([])
    })
})