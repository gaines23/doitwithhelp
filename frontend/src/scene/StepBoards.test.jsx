// The boards the instructions' 3D view draws at a step. Where each box is and which state
// it has are tested in stepBoxes.test.jsx. Nothing of three.js runs here: StepBoards is
// rendered inside an <svg>, and Board, Rod and ShowThrough are replaced by a <rect>, a
// <line> and a <circle> that carry what they were given.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import StepBoards from './StepBoards.jsx'
import { buildSteps } from '../pages/buildSteps'
import fixtures from '../engine/fixtures/assembly.json'

// The group that slides the current board into place. It is replaced by a <g> that keeps
// what it was given and draws what is in it.
vi.mock('./SlideIn', () => ({
    default: ({ run, still, children }) => <g data-run={String(run)} data-still={String(still)}>{children}</g>,
}))

// A board that is still to come, drawn faint. It is replaced by a <path>.
vi.mock('./Ghost', () => ({
    default: ({ size, position, rod }) => <path data-size={size.join(' ')} data-position={position.join(' ')} data-rod={String(rod)} />,
}))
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

describe('picking a board', () => {
    // A board with this size, as it is drawn. Sizes tell the boards apart.
    const board = (container, size) => container.querySelector(`[data-size="${size}"]`)
    const RAIL = '29.25 3.5 0.75'
    const PANEL_1 = '[data-position="30.375 41.625 7"]'

    it('calls onPick with the number of the step that puts the clicked board up', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 3, onPick }))
        // Panel 1, which step 2 put up.
        fireEvent.click(container.querySelector(PANEL_1))
        expect(onPick.mock.calls).toEqual([[2]])
        // The current board, the rail of step 3.
        fireEvent.click(board(container, RAIL))
        expect(onPick.mock.calls).toEqual([[2], [3]])
    })

    it('picks the current board by the box that shows it through, too', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 3, onPick }))
        fireEvent.click(container.querySelector('circle'))
        expect(onPick.mock.calls).toEqual([[3]])
    })

    it('picks a rod as it picks a board', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 16, onPick }))
        const rods = [...container.querySelectorAll('line')]
        fireEvent.click(rods[0])
        fireEvent.click(rods[2])
        expect(onPick.mock.calls).toEqual([[14], [16]])
    })

    it('keeps the click to the board: nothing around it hears of it', () => {
        const onPick = vi.fn()
        const around = vi.fn()
        const { container } = render(<svg onClick={around}><StepBoards steps={STEPS} at={3} material="board" rodMaterial="rod" highlight="highlight" onPick={onPick} /></svg>)
        fireEvent.click(board(container, RAIL))
        expect(onPick).toHaveBeenCalledTimes(1)
        expect(around).not.toHaveBeenCalled()
    })

    it('says when the pointer moves over a board and when it leaves one', () => {
        const onHover = vi.fn()
        const { container } = render(show({ at: 3, onHover }))
        fireEvent.pointerMove(board(container, RAIL))
        expect(onHover.mock.calls).toEqual([[true]])
        fireEvent.pointerOut(board(container, RAIL))
        expect(onHover.mock.calls).toEqual([[true], [false]])
        // From one board on to the next: over again.
        fireEvent.pointerMove(container.querySelector(PANEL_1))
        expect(onHover.mock.calls.at(-1)).toEqual([true])
    })

    it('does not fail when nothing is listening', () => {
        const { container } = render(show({ at: 3 }))
        fireEvent.click(board(container, RAIL))
        fireEvent.pointerMove(board(container, RAIL))
        fireEvent.pointerOut(board(container, RAIL))
        expect(drawn(container)).toHaveLength(3)
    })

    it('has nothing to click for a board that is still to come', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 2, onPick }))
        for (const each of container.querySelectorAll('rect, line, circle')) fireEvent.click(each)
        // The two boards that are drawn, and the box that shows the current one through.
        expect(onPick.mock.calls).toEqual([[1], [2], [2]])
    })
})

describe('the boards still to come', () => {
    // What each faint board was given, in the order drawn: [size, position, rod].
    const ghosts = (container) => [...container.querySelectorAll('path')].map((each) => [each.dataset.size, each.dataset.position, each.dataset.rod])

    it('draws none of them unless the ghost is on', () => {
        const { container, rerender } = render(show({ at: 3 }))
        expect(ghosts(container)).toEqual([])
        rerender(show({ at: 3, ghost: false }))
        expect(ghosts(container)).toEqual([])
        expect(drawn(container)).toHaveLength(3)
    })

    it('draws every board that is still to come faint when the ghost is on, and the build as before', () => {
        const { container } = render(show({ at: 3, ghost: true }))
        // The build as far as step 3 is drawn as it is without the ghost.
        expect(drawn(container)).toEqual([
            ['rect', '0.75 83.25 14', '0.375 41.625 7', 'board'],
            ['rect', '0.75 83.25 14', '30.375 41.625 7', 'board'],
            ['rect', '29.25 3.5 0.75', '15.375 81.5 0.375', 'highlight'],
        ])
        expect(through(container)).toEqual([['29.25 3.5 0.75', '15.375 81.5 0.375']])
        // The 13 steps after it, in their order: the first is Panel 2, the last three are rods.
        expect(ghosts(container)).toHaveLength(13)
        expect(ghosts(container)[0]).toEqual(['0.75 83.25 14', '48.625 41.625 7', 'false'])
        expect(ghosts(container).map((each) => each[2])).toEqual([...Array(10).fill('false'), 'true', 'true', 'true'])
        expect(ghosts(container).at(-1)).toEqual(['29.25 1.3125 1.3125', '15.375 80.5 11', 'true'])
    })

    it('has one fewer at each step, and none at the last', () => {
        const { container, rerender } = render(show({ at: 1, ghost: true }))
        for (const step of STEPS) {
            rerender(show({ at: step.n, ghost: true }))
            expect(ghosts(container), `step ${step.n}`).toHaveLength(16 - step.n)
            expect(drawn(container), `step ${step.n}`).toHaveLength(step.n)
        }
    })

    it('draws the whole design faint when there is no step', () => {
        const { container } = render(show({ at: undefined, ghost: true }))
        expect(ghosts(container)).toHaveLength(16)
        expect(drawn(container)).toEqual([])
        expect(through(container)).toEqual([])
    })

    it('goes on to the step of a faint board when it is clicked', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 3, ghost: true, onPick }))
        const faint = [...container.querySelectorAll('path')]
        // Panel 2, which step 4 puts up, and the last rod, of step 16.
        fireEvent.click(faint[0])
        fireEvent.click(faint.at(-1))
        expect(onPick.mock.calls).toEqual([[4], [16]])
    })

    it('says when the pointer is over a faint board, as for any other', () => {
        const onHover = vi.fn()
        const { container } = render(show({ at: 3, ghost: true, onHover }))
        const faint = container.querySelector('path')
        fireEvent.pointerMove(faint)
        fireEvent.pointerOut(faint)
        expect(onHover.mock.calls).toEqual([[true], [false]])
    })

    it('takes the faint boards away again when the ghost is turned off', () => {
        const { container, rerender } = render(show({ at: 5, ghost: true }))
        expect(ghosts(container)).toHaveLength(11)
        rerender(show({ at: 5, ghost: false }))
        expect(ghosts(container)).toEqual([])
        expect(drawn(container)).toHaveLength(5)
    })
})

describe('the boards pulled apart', () => {
    const ghosts = (container) => [...container.querySelectorAll('path')].map((each) => [each.dataset.size, each.dataset.position])
    // The middle of the back wall of the 72 in closet, on the floor.
    const ANCHOR = [36, 0, 0]

    it('draws every board moved away from the anchor, at its own size', () => {
        const { container } = render(show({ at: 3, anchor: ANCHOR }))
        expect(drawn(container)).toEqual([
            ['rect', '0.75 83.25 14', '-8.53125 52.03125 8.75', 'board'],
            ['rect', '0.75 83.25 14', '28.96875 52.03125 8.75', 'board'],
            ['rect', '29.25 3.5 0.75', '10.21875 101.875 0.46875', 'highlight'],
        ])
    })

    it('shows the current board through where it is drawn, not where it goes', () => {
        const { container } = render(show({ at: 3, anchor: ANCHOR }))
        expect(through(container)).toEqual([['29.25 3.5 0.75', '10.21875 101.875 0.46875']])
    })

    it('moves the faint boards and the rods too', () => {
        const { container } = render(show({ at: 15, anchor: ANCHOR, ghost: true }))
        // The one board still to come at step 15 is the last rod.
        expect(ghosts(container)).toEqual([['29.25 1.3125 1.3125', '10.21875 100.625 13.75']])
        expect(drawn(container).filter((each) => each[0] === 'line').map((each) => each[2])).toEqual(['10.21875 50.625 13.75', '66.15625 85 13.75'])
    })

    it('draws the design as it is built with no anchor, and again when the anchor is taken away', () => {
        const { container, rerender } = render(show({ at: 3 }))
        const built = drawn(container)
        rerender(show({ at: 3, anchor: ANCHOR }))
        expect(drawn(container)).not.toEqual(built)
        expect(drawn(container).map((each) => each[1])).toEqual(built.map((each) => each[1]))
        rerender(show({ at: 3, anchor: undefined }))
        expect(drawn(container)).toEqual(built)
    })

    it('still goes to the step of a board that is clicked', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 3, anchor: ANCHOR, ghost: true, onPick }))
        fireEvent.click(container.querySelectorAll('rect')[1])
        fireEvent.click(container.querySelector('path'))
        expect(onPick.mock.calls).toEqual([[2], [4]])
    })

    it('draws the same number of boards at every step, apart or not', () => {
        const { container, rerender } = render(show({ at: 1, anchor: ANCHOR }))
        for (const step of STEPS) {
            rerender(show({ at: step.n, anchor: ANCHOR }))
            expect(drawn(container), `step ${step.n}`).toHaveLength(step.n)
            expect(through(container), `step ${step.n}`).toHaveLength(1)
        }
    })
})

describe('the slide of the current board', () => {
    const sliding = (container) => [...container.querySelectorAll('g')]
    // What is inside a sliding group: [shape, position] of each thing, in the order drawn.
    const inside = (group) => [...group.children].map((each) => [each.tagName, each.dataset.position])

    it('puts the current board, with the box that shows it through, in the group that slides, and no other board', () => {
        const { container } = render(show({ at: 3 }))
        expect(sliding(container)).toHaveLength(1)
        expect(inside(sliding(container)[0])).toEqual([['rect', '15.375 81.5 0.375'], ['circle', '15.375 81.5 0.375']])
        expect(sliding(container)[0].querySelector('rect').dataset.material).toBe('highlight')
        // The two boards that are up are drawn straight into their own groups.
        const up = [...container.querySelectorAll('rect')].filter((each) => each.dataset.material === 'board')
        expect(up).toHaveLength(2)
        for (const each of up) expect(each.parentElement.tagName).toBe('group')
    })

    it('slides a rod as it slides a board', () => {
        const { container } = render(show({ at: 16 }))
        expect(sliding(container)).toHaveLength(1)
        expect(inside(sliding(container)[0])).toEqual([['line', '15.375 80.5 11'], ['circle', '15.375 80.5 11']])
    })

    it('slides the board of each step in its turn', () => {
        const { container, rerender } = render(show({ at: 1 }))
        for (const step of STEPS) {
            rerender(show({ at: step.n }))
            expect(sliding(container), `step ${step.n}`).toHaveLength(1)
            expect(drawn(container).at(-1)[3], `step ${step.n}`).toBe('highlight')
            expect(sliding(container)[0].firstChild.dataset.material, `step ${step.n}`).toBe('highlight')
        }
    })

    it('hands the group its run, and whether to keep still', () => {
        const { container, rerender } = render(show({ at: 3, run: 4, still: false }))
        expect([sliding(container)[0].dataset.run, sliding(container)[0].dataset.still]).toEqual(['4', 'false'])
        rerender(show({ at: 3, run: 5, still: true }))
        expect([sliding(container)[0].dataset.run, sliding(container)[0].dataset.still]).toEqual(['5', 'true'])
    })

    it('slides no faint board, and nothing where no board is current', () => {
        const { container, rerender } = render(show({ at: 3, ghost: true }))
        expect(sliding(container)).toHaveLength(1)
        for (const faint of container.querySelectorAll('path')) expect(faint.parentElement.tagName).toBe('group')
        rerender(show({ at: undefined, ghost: true }))
        expect(sliding(container)).toEqual([])
        rerender(show({ at: 17 }))
        expect(sliding(container)).toEqual([])
    })

    it('slides the board into its pulled-apart place when the boards are apart', () => {
        const { container } = render(show({ at: 3, anchor: [36, 0, 0] }))
        expect(inside(sliding(container)[0])).toEqual([['rect', '10.21875 101.875 0.46875'], ['circle', '10.21875 101.875 0.46875']])
    })

    it('still goes to the step of the current board when it is clicked', () => {
        const onPick = vi.fn()
        const { container } = render(show({ at: 3, onPick }))
        fireEvent.click(sliding(container)[0].querySelector('rect'))
        expect(onPick.mock.calls).toEqual([[3]])
    })
})