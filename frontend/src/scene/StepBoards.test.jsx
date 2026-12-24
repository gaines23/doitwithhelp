// The boards the instructions' 3D view draws at a step. Where each box is and which state
// it has are tested in stepBoxes.test.jsx. Nothing of three.js runs here: StepBoards is
// rendered inside an <svg>, and Board, Rod and ShowThrough are replaced by a <rect>, a
// <line> and a <circle> that carry what they were given.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import StepBoards from './StepBoards.jsx'
import { buildSteps } from '../pages/buildSteps'
import fixtures from '../engine/fixtures/assembly.json'

vi.mock('./Board', () => ({
    default: ({ size, position, material }) => <rect data-size={size.join(' ')} data-position={position.join(' ')} data-material={material} />,
}))
vi.mock('./Rod', () => ({
    default: ({ size, position, material }) => <line data-size={size.join(' ')} data-position={position.join(' ')} data-material={material} />,
}))
// The box that shows the current board through what is in front of it.
vi.mock('./ShowThrough', () => ({
    default: ({ size, position }) => <circle data-size={size.join(' ')} data-position={position.join(' ')} />,
}))

// The 16 steps of the golden plan for Balanced: 7 panels and rails, a toe kick, 5 shelves,
// then 3 rods.
const STEPS = buildSteps(fixtures.cases.find((each) => each.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result).steps

const show = (props) => <svg><StepBoards steps={STEPS} at={1} material="board" rodMaterial="rod" highlight="highlight" {...props} /></svg>
// What each drawn board or rod was given, in the order drawn: [shape, size, position, material].
const drawn = (container) => [...container.querySelectorAll('rect, line')].map((each) => [each.tagName, each.dataset.size, each.dataset.position, each.dataset.material])
const materials = (container) => drawn(container).map((each) => each[3])
// The boxes that show through, as [size, position].
const through = (container) => [...container.querySelectorAll('circle')].map((box) => [box.dataset.size, box.dataset.position])

afterEach(cleanup)

describe('StepBoards', () => {
    it('draws only the board of step 1 at step 1, in the highlight', () => {
        const { container } = render(show({ at: 1 }))
        expect(drawn(container)).toEqual([['rect', '0.75 83.25 14', '0.375 41.625 7', 'highlight']])
    })

    it('draws the boards that are up in the board material, the current one in the highlight, and none that is to come', () => {
        const { container } = render(show({ at: 3 }))
        expect(drawn(container)).toEqual([
            ['rect', '0.75 83.25 14', '0.375 41.625 7', 'board'],
            ['rect', '0.75 83.25 14', '30.375 41.625 7', 'board'],
            ['rect', '29.25 3.5 0.75', '15.375 81.5 0.375', 'highlight'],
        ])
    })

    it('draws one more at each step, and exactly one in the highlight', () => {
        const { container, rerender } = render(show({ at: 1 }))
        for (const step of STEPS) {
            rerender(show({ at: step.n }))
            expect(drawn(container), `step ${step.n}`).toHaveLength(step.n)
            expect(materials(container).filter((material) => material === 'highlight'), `step ${step.n}`).toHaveLength(1)
            expect(materials(container).at(-1), `step ${step.n}`).toBe('highlight')
        }
    })

    it('draws a rod round, and one that is up in the rod material', () => {
        const { container } = render(show({ at: 16 }))
        expect(drawn(container).map((each) => each[0])).toEqual([...Array(13).fill('rect'), 'line', 'line', 'line'])
        expect(drawn(container).slice(13)).toEqual([
            ['line', '29.25 1.3125 1.3125', '15.375 40.5 11', 'rod'],
            ['line', '22.25 1.3125 1.3125', '60.125 68 11', 'rod'],
            ['line', '29.25 1.3125 1.3125', '15.375 80.5 11', 'highlight'],
        ])
        expect(materials(container).slice(0, 13)).toEqual(Array(13).fill('board'))
    })

    it('shows the current board through what is in front of it, and no other', () => {
        const { container, rerender } = render(show({ at: 3 }))
        expect(through(container)).toEqual([['29.25 3.5 0.75', '15.375 81.5 0.375']])
        // A rod too.
        rerender(show({ at: 14 }))
        expect(through(container)).toEqual([['29.25 1.3125 1.3125', '15.375 40.5 11']])
    })

    it('draws the last current board as a plain one once the build moves on, and takes boards away going back', () => {
        const { container, rerender } = render(show({ at: 3 }))
        rerender(show({ at: 4 }))
        expect(materials(container)).toEqual(['board', 'board', 'board', 'highlight'])
        rerender(show({ at: 2 }))
        expect(materials(container)).toEqual(['board', 'highlight'])
        expect(through(container)).toEqual([['0.75 83.25 14', '30.375 41.625 7']])
    })

    it('draws nothing with no step, and nothing for no steps', () => {
        const none = render(show({ at: undefined }))
        expect(drawn(none.container)).toEqual([])
        expect(through(none.container)).toEqual([])
        const empty = render(show({ steps: [], at: 1 }))
        expect(drawn(empty.container)).toEqual([])
    })

    it('draws every board plain, with none in the highlight, past the last step', () => {
        const { container } = render(show({ at: 17 }))
        expect(drawn(container)).toHaveLength(16)
        expect(materials(container)).not.toContain('highlight')
        expect(through(container)).toEqual([])
    })

    it('prints no warning while it draws and moves through the steps', () => {
        const errors = vi.spyOn(console, 'error')
        const { rerender } = render(show({ at: 1 }))
        for (const step of STEPS) rerender(show({ at: step.n }))
        expect(errors).not.toHaveBeenCalled()
        errors.mockRestore()
    })
})