// The 3D view of the instructions: what it gives the room, the camera and the boards.
// Nothing of three.js runs here. The Canvas is replaced by an <svg>, where React takes
// <group> and <color> as two more SVG elements, and each thing drawn in it is replaced by
// a <g> that keeps what it was given.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import StepScene from './StepScene.jsx'
import { createMaterials } from './materials'
import { buildSteps } from '../pages/buildSteps'
import fixtures from '../engine/fixtures/assembly.json'

// What each replaced part was last given.
const given = {}
const keep = (name) => (props) => {
    given[name] = props
    return <g data-part={name} />
}

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children, style }) => <svg style={style}>{children}</svg> }))
vi.mock('./Room', () => ({ default: (props) => keep('room')(props) }))
vi.mock('./Lights.jsx', () => ({ default: (props) => keep('lights')(props) }))
vi.mock('./Reflections.jsx', () => ({ default: (props) => keep('reflections')(props) }))
vi.mock('./CameraRig.jsx', () => ({ default: (props) => keep('camera')(props) }))
vi.mock('./StepBoards.jsx', () => ({ default: (props) => keep('boards')(props) }))
// The real materials draw their wood on a canvas, which jsdom doesn't have. Each stands
// in for itself as its name.
vi.mock('./materials', () => ({
    createMaterials: vi.fn(() => ({ birch: 'birch', white: 'white', dowel: 'dowel', metal: 'metal', highlight: 'highlight', joined: 'joined', dispose: vi.fn() })),
}))

const measured = (value) => ({ value, source: 'measured' })
// The golden Balanced closet: 72 in wide, 96 in high and 24 in deep, with 16 steps.
const CASE = fixtures.cases.find((each) => each.name.startsWith('Balanced at 72 x 96 x 24 in with drawers'))
const STEPS = buildSteps(CASE.result).steps
const ZONE = { ...CASE.design.zone, baseboard: { height: measured(0), thickness: measured(0) } }

const show = (props) => <StepScene zone={ZONE} finish={{}} steps={STEPS} at={3} {...props} />
// The keys of the things the room's shell has in it.
const shellKeys = () => given.room.shell.items.map((item) => item.key)

afterEach(() => {
    cleanup()
    for (const name of Object.keys(given)) delete given[name]
    createMaterials.mockClear()
})

describe('StepScene', () => {
    it('gives the boards the steps and the current step', () => {
        render(show())
        expect(given.boards.steps).toBe(STEPS)
        expect(given.boards.at).toBe(3)
        expect(Object.keys(given.boards).sort()).toEqual(['anchor', 'at', 'ghost', 'highlight', 'joined', 'joinedMaterial', 'marks', 'material', 'onHover', 'onPick', 'rodMaterial', 'run', 'steps', 'still'])
    })

    it('draws the boards in the finish of the design: birch and metal unless it says otherwise', () => {
        const { rerender } = render(show())
        expect([given.boards.material, given.boards.rodMaterial, given.boards.highlight]).toEqual(['birch', 'metal', 'highlight'])
        rerender(show({ finish: { color: 'white', rod: 'wood' } }))
        expect([given.boards.material, given.boards.rodMaterial, given.boards.highlight]).toEqual(['white', 'dowel', 'highlight'])
        rerender(show({ finish: { color: 'birch', rod: 'metal' } }))
        expect([given.boards.material, given.boards.rodMaterial]).toEqual(['birch', 'metal'])
        // A design saved with no finish.
        rerender(show({ finish: undefined }))
        expect([given.boards.material, given.boards.rodMaterial]).toEqual(['birch', 'metal'])
    })

    it('follows the current step', () => {
        const { rerender } = render(show({ at: 1 }))
        expect(given.boards.at).toBe(1)
        rerender(show({ at: 16 }))
        expect(given.boards.at).toBe(16)
        expect(given.boards.steps).toBe(STEPS)
    })

    it('makes the room the size of the space, in inches, and leaves out a wall that is in the way', () => {
        render(show())
        const { faces } = given.room.shell
        expect([faces.right.point[0], faces.ceiling.point[1], faces.front.point[2]]).toEqual([72, 96, 24])
        expect(given.room.walls).toBe('some')
        // A click on a wall does nothing, and does not fail.
        expect(given.room.onPick(10, 10)).toBeUndefined()
        expect(given.room.materials.birch).toBe('birch')
    })

    it('draws the baseboard inside the space when the design has one', () => {
        const { rerender } = render(show())
        expect(shellKeys()).not.toContain('baseboard-in-back')
        rerender(show({ zone: { ...ZONE, baseboard: { height: measured(128), thickness: measured(16) } } }))
        expect(shellKeys()).toEqual(expect.arrayContaining(['baseboard-in-back', 'baseboard-in-left', 'baseboard-in-right']))
        const back = given.room.shell.items.find((item) => item.key === 'baseboard-in-back')
        // 4 in high and 1/2 in thick, along the whole back wall.
        expect(back.size).toEqual([72, 4, 0.5])
        // A zone saved before baseboards were asked for.
        rerender(show({ zone: CASE.design.zone }))
        expect(shellKeys()).not.toContain('baseboard-in-back')
    })

    it('puts the room and the boards in one group, moved so the boxes of the steps are measured from the back left corner', () => {
        const { container } = render(show())
        const group = container.querySelector('group')
        expect(group.getAttribute('position')).toBe('-36,0,-24')
        expect([...group.children].map((each) => each.dataset.part)).toEqual(['room', 'boards'])
        // The lights, the reflections and the camera are outside it.
        expect([...container.querySelectorAll('svg > g')].map((each) => each.dataset.part)).toEqual(['lights', 'reflections', 'camera'])
    })

    it('gives the lights and the camera the size of the space, and keeps the view still', () => {
        render(show())
        expect(given.lights).toEqual({ H: 96 })
        expect(given.camera).toEqual({ W: 72, H: 96, D: 24, sway: false, held: false })
    })

    it('makes its materials once, and throws them away when it goes', () => {
        const { rerender, unmount } = render(show({ at: 1 }))
        rerender(show({ at: 2 }))
        rerender(show({ at: 3, finish: { color: 'white' } }))
        expect(createMaterials).toHaveBeenCalledTimes(1)
        const { dispose } = createMaterials.mock.results[0].value
        expect(dispose).not.toHaveBeenCalled()
        unmount()
        expect(dispose).toHaveBeenCalledTimes(1)
    })

    it('prints no warning while it draws', () => {
        const errors = vi.spyOn(console, 'error')
        const { rerender } = render(show())
        rerender(show({ at: 4 }))
        expect(errors).not.toHaveBeenCalled()
        errors.mockRestore()
    })
})
describe('picking a board in the view', () => {
    const cursor = (container) => container.querySelector('svg').style.cursor

    it('hands a click on a board to onStep, with the number of its step', () => {
        const onStep = vi.fn()
        render(show({ onStep }))
        expect(given.boards.onPick).toBe(onStep)
        given.boards.onPick(5)
        expect(onStep.mock.calls).toEqual([[5]])
    })

    it('shows a hand over the view, and a pointing finger while the pointer is over a board', () => {
        const { container } = render(show())
        expect(cursor(container)).toBe('grab')
        act(() => given.boards.onHover(true))
        expect(cursor(container)).toBe('pointer')
        act(() => given.boards.onHover(false))
        expect(cursor(container)).toBe('grab')
    })

    it('does not fail with no onStep', () => {
        render(show())
        expect(given.boards.onPick).toBeUndefined()
    })
})

describe('the finished design, drawn faint', () => {
    const button = () => screen.getByRole('button', { name: /the finished design$/ })

    it('is off when the view opens, with a button to show it', () => {
        render(show())
        expect(given.boards.ghost).toBe(false)
        expect(button()).toHaveTextContent('Show the finished design')
        expect(screen.getAllByRole('button')).toHaveLength(3)
    })

    it('is shown by a press of the button, which then offers to hide it, and hidden by the next', () => {
        render(show())
        fireEvent.click(button())
        expect(given.boards.ghost).toBe(true)
        expect(button()).toHaveTextContent('Hide the finished design')
        fireEvent.click(button())
        expect(given.boards.ghost).toBe(false)
        expect(button()).toHaveTextContent('Show the finished design')
    })

    it('stays as it is set while the build moves through the steps', () => {
        const { rerender } = render(show({ at: 3 }))
        fireEvent.click(button())
        rerender(show({ at: 4 }))
        rerender(show({ at: 9 }))
        expect(given.boards.ghost).toBe(true)
        expect(given.boards.at).toBe(9)
        expect(button()).toHaveTextContent('Hide the finished design')
    })

    it('has the button over the canvas, not in it, and the canvas in the height that is left', () => {
        const { container } = render(show())
        const canvas = container.querySelector('svg')
        expect(canvas).not.toContainElement(button())
        expect(button().compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // A column as high as what it is in. The canvas takes what the button leaves.
        expect(container.firstChild.className).toMatch(/\bh-full\b/)
        expect(container.firstChild.className).toMatch(/\bflex-col\b/)
        expect(canvas.parentElement.className).toMatch(/\bflex-1\b/)
        expect(canvas.parentElement.className).toMatch(/\bmin-h-0\b/)
    })

    it('makes its materials once, however often the button is pressed', () => {
        render(show())
        fireEvent.click(button())
        fireEvent.click(button())
        fireEvent.click(button())
        expect(createMaterials).toHaveBeenCalledTimes(1)
    })
})

describe('the boards pulled apart, in the view', () => {
    const button = () => screen.getByRole('button', { name: /boards/ })

    it('draws the design as it is built when the view opens, with a button to pull it apart', () => {
        render(show())
        expect(given.boards.anchor).toBeUndefined()
        expect(given.room.walls).toBe('some')
        expect(button()).toHaveTextContent('Pull the boards apart')
    })

    it('pulls the boards apart from the floor at the middle of the back wall, at a press of the button', () => {
        render(show())
        fireEvent.click(button())
        // The closet is 72 in wide.
        expect(given.boards.anchor).toEqual([36, 0, 0])
        expect(button()).toHaveTextContent('Put the boards together')
    })

    it('leaves the walls out while the boards are apart, and gives the camera a bigger size to fit', () => {
        render(show())
        fireEvent.click(button())
        expect(given.room.walls).toBe('none')
        // A quarter more than 72 by 96 in. The depth is as it was.
        expect(given.camera).toEqual({ W: 90, H: 120, D: 24, sway: false, held: false })
        // The room itself is as big as it was.
        expect(given.room.shell.faces.right.point[0]).toBe(72)
        expect(given.lights).toEqual({ H: 96 })
    })

    it('puts everything back at the next press', () => {
        render(show())
        fireEvent.click(button())
        fireEvent.click(button())
        expect(given.boards.anchor).toBeUndefined()
        expect(given.room.walls).toBe('some')
        expect(given.camera).toEqual({ W: 72, H: 96, D: 24, sway: false, held: false })
        expect(button()).toHaveTextContent('Pull the boards apart')
    })

    it('stays as it is set through the steps, and is set apart from the faint boards', () => {
        const { rerender } = render(show({ at: 3 }))
        fireEvent.click(button())
        rerender(show({ at: 8 }))
        expect(given.boards.anchor).toEqual([36, 0, 0])
        expect(given.boards.ghost).toBe(false)
        // Each button changes its own thing only.
        fireEvent.click(screen.getByRole('button', { name: /the finished design$/ }))
        expect(given.boards.ghost).toBe(true)
        expect(given.boards.anchor).toEqual([36, 0, 0])
        fireEvent.click(button())
        expect(given.boards.ghost).toBe(true)
        expect(given.boards.anchor).toBeUndefined()
    })

    it('has both buttons over the canvas, the finished design first', () => {
        render(show())
        expect(screen.getAllByRole('button').map((each) => each.textContent)).toEqual(['Play again', 'Show the finished design', 'Pull the boards apart'])
    })
})

describe('less motion', () => {
    afterEach(() => vi.unstubAllGlobals())
    // What the device answers when it is asked whether its user wants less motion.
    const device = (lessMotion) => vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: lessMotion && query === '(prefers-reduced-motion: reduce)' })))

    it('lets the current board slide on a device that asks for nothing', () => {
        device(false)
        render(show())
        expect(given.boards.still).toBe(false)
        expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    })

    it('keeps the boards still on a device that asks for less motion', () => {
        device(true)
        render(show())
        expect(given.boards.still).toBe(true)
    })

    it('asks the device once, when the view opens', () => {
        device(true)
        const { rerender } = render(show({ at: 1 }))
        rerender(show({ at: 2 }))
        fireEvent.click(screen.getByRole('button', { name: /boards/ }))
        expect(window.matchMedia).toHaveBeenCalledTimes(1)
        expect(given.boards.still).toBe(true)
    })

    it('lets the board slide where the device cannot be asked, as in jsdom', () => {
        expect(window.matchMedia).toBeUndefined()
        render(show())
        expect(given.boards.still).toBe(false)
    })
})

describe('playing the slide again', () => {
    afterEach(() => vi.unstubAllGlobals())
    const button = () => screen.getByRole('button', { name: 'Play again' })

    it('gives the boards a new run at each press of Play again', () => {
        render(show())
        expect(given.boards.run).toBe(0)
        fireEvent.click(button())
        expect(given.boards.run).toBe(1)
        fireEvent.click(button())
        fireEvent.click(button())
        expect(given.boards.run).toBe(3)
    })

    it('changes nothing else: the same step, the same faint boards, the same boards together', () => {
        render(show({ at: 5 }))
        fireEvent.click(screen.getByRole('button', { name: /the finished design$/ }))
        fireEvent.click(button())
        expect(given.boards.at).toBe(5)
        expect(given.boards.ghost).toBe(true)
        expect(given.boards.anchor).toBeUndefined()
        expect(given.room.walls).toBe('some')
        expect(createMaterials).toHaveBeenCalledTimes(1)
    })

    it('gives no new run when the step changes or another button is pressed', () => {
        const { rerender } = render(show({ at: 3 }))
        fireEvent.click(button())
        rerender(show({ at: 4 }))
        fireEvent.click(screen.getByRole('button', { name: /boards/ }))
        fireEvent.click(screen.getByRole('button', { name: /the finished design$/ }))
        expect(given.boards.run).toBe(1)
    })

    it('has Play again first, over the canvas', () => {
        const { container } = render(show())
        expect(screen.getAllByRole('button')[0]).toBe(button())
        expect(container.querySelector('svg')).not.toContainElement(button())
    })

    it('has no Play again on a device that asks for less motion: nothing slides there', () => {
        vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
        render(show())
        expect(screen.queryByRole('button', { name: 'Play again' })).not.toBeInTheDocument()
        expect(screen.getAllByRole('button').map((each) => each.textContent)).toEqual(['Show the finished design', 'Pull the boards apart'])
        expect(given.boards.still).toBe(true)
        expect(given.boards.run).toBe(0)
    })
})

describe('the fasteners of the step, in the view', () => {
    const MARKS = [
        { id: 'a', kind: 'pocket', board: 'rail-1', position: [0.75, 80.75, 0.75] },
        { id: 'b', kind: 'socket', board: 'panel-1', position: [30, 80.5, 11] },
    ]

    it('hands the marks it is given to the boards, as they are', () => {
        render(show({ marks: MARKS }))
        expect(given.boards.marks).toBe(MARKS)
    })

    it('hands on new marks when the step changes', () => {
        const { rerender } = render(show({ at: 3, marks: MARKS }))
        const next = [{ id: 'c', kind: 'wall', board: 'rail-2', position: [40, 81.5, 0.75] }]
        rerender(show({ at: 5, marks: next }))
        expect(given.boards.marks).toBe(next)
        expect(given.boards.at).toBe(5)
    })

    it('draws no mark when it is given none', () => {
        render(show())
        expect(given.boards.marks).toBeUndefined()
    })

    it('keeps the marks while the boards are pulled apart or the rest is shown faint', () => {
        render(show({ marks: MARKS }))
        fireEvent.click(screen.getByRole('button', { name: /boards/ }))
        fireEvent.click(screen.getByRole('button', { name: /the finished design$/ }))
        expect(given.boards.marks).toBe(MARKS)
        expect(given.boards.anchor).toEqual([36, 0, 0])
        expect(given.boards.ghost).toBe(true)
    })
})

describe('the boards the piece of the step is joined to, in the view', () => {
    const KEY = 'Green: the piece of this step. Blue: the boards that hold it. Dots: its screws and sockets.'

    it('hands the ids it is given to the boards, as they are, with the material to draw them in', () => {
        const joined = ['panel-1', 'panel-3']
        render(show({ joined }))
        expect(given.boards.joined).toBe(joined)
        expect(given.boards.joinedMaterial).toBe('joined')
        // Not the material of the piece itself, nor of any other board.
        expect(['highlight', 'birch', 'white']).not.toContain(given.boards.joinedMaterial)
    })

    it('hands on new ids when the step changes', () => {
        const { rerender } = render(show({ at: 3, joined: ['panel-1', 'panel-3'] }))
        const next = ['panel-1', 'panel-2']
        rerender(show({ at: 5, joined: next }))
        expect(given.boards.joined).toBe(next)
    })

    it('hands on none when it is given none', () => {
        render(show())
        expect(given.boards.joined).toBeUndefined()
    })

    it('keeps them while the boards are pulled apart or the rest is shown faint', () => {
        const joined = ['panel-1', 'panel-3']
        render(show({ joined }))
        fireEvent.click(screen.getByRole('button', { name: /boards/ }))
        fireEvent.click(screen.getByRole('button', { name: /the finished design$/ }))
        expect(given.boards.joined).toBe(joined)
    })

    it('says what the colours and the dots are, in words, over the canvas and under the buttons', () => {
        const { container } = render(show())
        const key = screen.getByText(KEY)
        const canvas = container.querySelector('svg')
        expect(canvas).not.toContainElement(key)
        expect(key.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        for (const button of screen.getAllByRole('button')) expect(button.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // The canvas still takes the height that is left.
        expect(canvas.parentElement.className).toMatch(/\bflex-1\b/)
    })
})