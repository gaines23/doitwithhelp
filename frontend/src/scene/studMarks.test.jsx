// Which studs the 3D view draws on the back wall, and where.
import { describe, expect, it } from 'vitest'
import { STUD_W, studMarks } from './studMarks.jsx'
import StudLines from './StudLines.jsx'

const size = (inches) => ({ value: inches * 32, source: 'entered' })
const stud = (id, x, source) => ({ id, x, source })
const zone = (back, width = 72) => ({ width: size(width), height: size(96), depth: size(24), studs: { back } })

describe('studMarks', () => {
    it('gives one mark for each stud, at its middle in inches, in the order they are stored', () => {
        const back = [stud('stud-2', 1024, 'estimated'), stud('stud-1', 512, 'measured'), stud('stud-3', 1500, 'estimated')]
        expect(studMarks(zone(back))).toEqual([
            { id: 'stud-2', x: 32, found: false },
            { id: 'stud-1', x: 16, found: true },
            { id: 'stud-3', x: 46.875, found: false },
        ])
    })

    it('tells a stud that was found from one that was guessed', () => {
        expect(studMarks(zone([stud('stud-1', 512, 'measured')]))[0].found).toBe(true)
        expect(studMarks(zone([stud('stud-1', 512, 'estimated')]))[0].found).toBe(false)
    })

    it('keeps a stud at either end of the wall, and leaves out one past the end', () => {
        const back = [stud('stud-1', 0, 'measured'), stud('stud-2', 2304, 'measured'), stud('stud-3', 2305, 'measured')]
        expect(studMarks(zone(back)).map((mark) => mark.id)).toEqual(['stud-1', 'stud-2'])
        expect(studMarks(zone(back, 80)).map((mark) => mark.id)).toEqual(['stud-1', 'stud-2', 'stud-3'])
    })

    it('gives none when no studs are marked, or while the space has no width', () => {
        const noStuds = { width: size(72), height: size(96), depth: size(24) }
        expect(studMarks(noStuds)).toEqual([])
        expect(studMarks({ ...noStuds, studs: {} })).toEqual([])
        expect(studMarks(zone([]))).toEqual([])
        expect(studMarks({ studs: { back: [stud('stud-1', 512, 'measured')] } })).toEqual([])
        expect(studMarks({ width: { value: null, source: null }, studs: { back: [stud('stud-1', 512, 'measured')] } })).toEqual([])
    })

    it('takes the back wall\'s studs only', () => {
        const given = { ...zone([stud('stud-1', 512, 'measured')]), studs: { back: [stud('stud-1', 512, 'measured')], left: [stud('stud-9', 256, 'measured')] } }
        expect(studMarks(given).map((mark) => mark.id)).toEqual(['stud-1'])
    })

    it('changes nothing it is given', () => {
        const given = zone([stud('stud-2', 1024, 'estimated'), stud('stud-1', 512, 'measured')])
        const copy = JSON.stringify(given)
        studMarks(given)
        expect(JSON.stringify(given)).toBe(copy)
    })
})

// StudLines has no state and no hooks, so it can be called like any function: it gives back
// one mesh for each mark, with its geometry first and its material second. Nothing of
// three.js runs here.
describe('StudLines', () => {
    const back = [stud('stud-1', 512, 'measured'), stud('stud-2', 1024, 'estimated'), stud('stud-3', 9999, 'estimated')]
    const meshes = StudLines({ zone: zone(back), H: 96 })
    const [plane, material] = [0, 1].map((child) => (mesh) => mesh.props.children[child].props)

    it('draws one stripe for each mark, named by the stud\'s id', () => {
        expect(meshes.map((mesh) => mesh.key)).toEqual(['stud-1', 'stud-2'])
        expect(meshes.every((mesh) => mesh.type === 'mesh')).toBe(true)
        expect(meshes.every((mesh) => mesh.props.children[0].type === 'planeGeometry')).toBe(true)
        expect(meshes.every((mesh) => mesh.props.children[1].type === 'meshBasicMaterial')).toBe(true)
    })

    it('stands each stripe at the stud\'s middle, from the floor to the ceiling, just in front of the back wall', () => {
        expect(meshes.map((mesh) => mesh.props.position)).toEqual([[16, 48, 0.04], [32, 48, 0.04]])
        expect(meshes.map((mesh) => plane(mesh).args)).toEqual([[STUD_W, 96], [STUD_W, 96]])
        expect(STUD_W).toBe(1.5)
    })

    it('draws a found stud strong and a guessed one faint, in the same colour', () => {
        expect(meshes.map((mesh) => material(mesh).opacity)).toEqual([0.85, 0.3])
        // Without this the two would be drawn alike: a material that is not see-through ignores its opacity.
        expect(meshes.every((mesh) => material(mesh).transparent === true)).toBe(true)
        expect(new Set(meshes.map((mesh) => material(mesh).color)).size).toBe(1)
    })

    it('draws nothing when no studs are marked', () => {
        expect(StudLines({ zone: zone([]), H: 96 })).toEqual([])
    })
})