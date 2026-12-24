// The 3D view of the instructions: what it gives the room, the camera and the boards.
// Nothing of three.js runs here. The Canvas is replaced by an <svg>, where React takes
// <group> and <color> as two more SVG elements, and each thing drawn in it is replaced by
// a <g> that keeps what it was given.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, render } from '@testing-library/react'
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

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <svg>{children}</svg> }))
vi.mock('./Room', () => ({ default: (props) => keep('room')(props) }))
vi.mock('./Lights.jsx', () => ({ default: (props) => keep('lights')(props) }))
vi.mock('./Reflections.jsx', () => ({ default: (props) => keep('reflections')(props) }))
vi.mock('./CameraRig.jsx', () => ({ default: (props) => keep('camera')(props) }))
vi.mock('./StepBoards.jsx', () => ({ default: (props) => keep('boards')(props) }))
// The real materials draw their wood on a canvas, which jsdom doesn't have. Each stands
// in for itself as its name.
vi.mock('./materials', () => ({
    createMaterials: vi.fn(() => ({ birch: 'birch', white: 'white', dowel: 'dowel', metal: 'metal', highlight: 'highlight', dispose: vi.fn() })),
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
        expect(Object.keys(given.boards).sort()).toEqual(['at', 'highlight', 'material', 'rodMaterial', 'steps'])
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