// The fasteners the instructions' 3D view marks at a step, and where. Which fasteners a
// joint has is tested in engine/assembly. Nothing of three.js runs here.
import { describe, expect, it } from 'vitest'
import { stepMarks } from './stepMarks.jsx'
import { joinery } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

// A plan as it was before the joinery: its joints with no method, no tools, no holes and
// no support, and none of the fields the joinery adds. The golden plans have their joinery
// in them, as the engine gives it.
const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))
const unjoined = (plan) => ({
    ...without(plan, 'tools', 'hardware', 'toolList'),
    joints: plan.joints.map((joint) => ({ ...without(joint, 'holes', 'support'), method: null, tools: [] })),
})

// The golden plan whose name starts with these words, as it was before the joinery, and
// with its joinery filled in.
const plain = (start) => unjoined(fixtures.cases.find((each) => each.name.startsWith(start)).result)
const joined = (start) => joinery(plain(start))
const BALANCED = joined('Balanced at 72 x 96 x 24 in with drawers')
const STUDS = joined('Hanging with studs marked')
const SPLIT = joined('Balanced with the top drawer split')
const TYPED = joined('Balanced as saved before panels stood at the side walls, with its space typed in')
// The number of the step that puts this board up.
const stepOf = (plan, id) => plan.steps.findIndex((step) => step.part === id) + 1
const marksOf = (plan, id) => stepMarks(plan, stepOf(plan, id))

// A value that cannot be changed, all the way down.
const freeze = (value) => {
    if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
    return Object.freeze(value)
}

describe('stepMarks', () => {
    it('marks the pocket holes under each end of a shelf, at the end, on its underside', () => {
        // Shelf 1 runs from 30 3/4 to 48 1/4 in, and its underside is 35 1/4 in up.
        expect(marksOf(BALANCED, 'shelf-1')).toEqual([
            { id: 'shelf-1.left>panel-1#1', kind: 'pocket', board: 'shelf-1', position: [30.75, 35.25, 1] },
            { id: 'shelf-1.left>panel-1#2', kind: 'pocket', board: 'shelf-1', position: [30.75, 35.25, 7] },
            { id: 'shelf-1.left>panel-1#3', kind: 'pocket', board: 'shelf-1', position: [30.75, 35.25, 13] },
            { id: 'shelf-1.right>panel-2#1', kind: 'pocket', board: 'shelf-1', position: [48.25, 35.25, 1] },
            { id: 'shelf-1.right>panel-2#2', kind: 'pocket', board: 'shelf-1', position: [48.25, 35.25, 7] },
            { id: 'shelf-1.right>panel-2#3', kind: 'pocket', board: 'shelf-1', position: [48.25, 35.25, 13] },
        ])
    })

    it('marks the pocket holes of a rail on its front face, up from its bottom edge', () => {
        // Rail 1 runs from 3/4 to 30 in, from 79 3/4 to 83 1/4 in up, and is 3/4 in thick.
        // Its left end has its holes 1 in and 2 1/2 in up from its bottom edge. Its right
        // end faces Rail 2 through Panel 1, and the engine has its holes 1/4 in lower there.
        const marks = marksOf(BALANCED, 'rail-1')
        expect(marks.map((mark) => [mark.kind, ...mark.position]).sort()).toEqual([
            ['pocket', 0.75, 80.75, 0.75], ['pocket', 0.75, 82.25, 0.75],
            ['pocket', 30, 80.5, 0.75], ['pocket', 30, 82, 0.75],
        ])
        expect(marks.every((mark) => mark.board === 'rail-1')).toBe(true)
    })

    it('marks the screws of two rails at one panel at different heights, where the engine has moved their holes apart', () => {
        // Panel 1 is 30 to 30 3/4 in from the left wall: Rail 1 ends on its left face and
        // Rail 2 on its right face, at one height on the wall.
        const heights = (id, x) => marksOf(BALANCED, id).filter((mark) => mark.position[0] === x).map((mark) => mark.position[1])
        expect(heights('rail-1', 30)).toEqual([80.5, 82])
        expect(heights('rail-2', 30.75)).toEqual([81, 82.5])
        // The other end of Rail 2 faces Rail 3 through Panel 2, 48 1/4 to 49 in from the left wall.
        expect(heights('rail-2', 48.25)).toEqual([80.5, 82])
        expect(heights('rail-3', 49)).toEqual([81, 82.5])
        // Every mark is where the joint's own holes are: as many marks as holes.
        expect(marksOf(BALANCED, 'rail-2')).toHaveLength(4)
    })

    it('marks the screws at the top of a board that hangs under a shelf at its own step, and not at the step of the shelf', () => {
        // The divider between the halves of the top drawer: 39 1/8 in from the left wall,
        // with its top at the underside of Shelf 1, 35 1/4 in up. It is drilled in its left face.
        expect(stepOf(SPLIT, 'divider-1')).toBe(stepOf(SPLIT, 'shelf-1') + 1)
        expect(marksOf(SPLIT, 'divider-1')).toEqual([
            { id: 'shelf-1>divider-1#1', kind: 'pocket', board: 'divider-1', position: [39.125, 35.25, 1] },
            { id: 'shelf-1>divider-1#2', kind: 'pocket', board: 'divider-1', position: [39.125, 35.25, 6.625] },
            { id: 'shelf-1>divider-1#3', kind: 'pocket', board: 'divider-1', position: [39.125, 35.25, 12.25] },
        ])
        // The step of the shelf marks the screws at its own two ends only.
        expect(marksOf(SPLIT, 'shelf-1')).toEqual(marksOf(BALANCED, 'shelf-1'))
        // Every fastener of the plan is still marked at one step: 55 pocket-hole screws.
        const all = SPLIT.steps.flatMap((step, i) => stepMarks(SPLIT, i + 1))
        expect(all.filter((mark) => mark.kind === 'pocket')).toHaveLength(55)
        expect(new Set(all.map((mark) => mark.id)).size).toBe(all.length)
    })

    it('marks the pocket holes of a toe kick on its back face', () => {
        // The toe kick is 3 1/2 in high, and its back face is 11 5/8 in out from the back wall.
        expect(marksOf(BALANCED, 'kick-1').map((mark) => mark.position)).toEqual([
            [30.75, 1, 11.625], [30.75, 2.5, 11.625], [48.25, 1, 11.625], [48.25, 2.5, 11.625],
        ])
    })

    it('marks, at the step of the top shelf, the holes at the top of each panel under it, on the panel', () => {
        const marks = marksOf(BALANCED, 'shelf-5')
        expect(marks).toHaveLength(12)
        // Panel 1 is drilled in its left face, 30 in from the left wall, and is 83 1/4 in high.
        expect(marks.filter((mark) => mark.board === 'panel-1').map((mark) => mark.position)).toEqual([[30, 83.25, 1], [30, 83.25, 7], [30, 83.25, 13]])
        // Panel 3 stands at the left wall, so it is drilled in its right face.
        expect(marks.filter((mark) => mark.board === 'panel-3').map((mark) => mark.position[0])).toEqual([0.75, 0.75, 0.75])
        expect([...new Set(marks.map((mark) => mark.board))].sort()).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4'])
        // Nothing is marked on the shelf itself, or for the rails it only rests on.
        expect(marks.every((mark) => mark.kind === 'pocket')).toBe(true)
    })

    it('marks nothing at the step of a panel: its holes are used when the shelf comes', () => {
        expect(marksOf(BALANCED, 'panel-1')).toEqual([])
    })

    it('marks the two sockets of a rod on the faces it hangs between, at the height and depth of the rod', () => {
        // Rod 1 hangs 80 1/2 in up and 11 in out, between Panel 3 and Panel 1.
        expect(marksOf(BALANCED, 'rod-1').toSorted((a, b) => a.position[0] - b.position[0])).toEqual([
            { id: 'rod-1.left>panel-3', kind: 'socket', board: 'panel-3', position: [0.75, 80.5, 11] },
            { id: 'rod-1.right>panel-1', kind: 'socket', board: 'panel-1', position: [30, 80.5, 11] },
        ])
    })

    it('marks the wall screws of a rail at its found studs, on its front face, with its pocket holes', () => {
        const marks = marksOf(STUDS, 'rail-1')
        // Studs found 8 in and 24 in from the left wall. The screws are at the rail's middle, 81 1/2 in up.
        expect(marks.filter((mark) => mark.kind === 'wall')).toEqual([
            { id: 'fixing-1', kind: 'wall', board: 'rail-1', position: [8, 81.5, 0.75] },
            { id: 'fixing-2', kind: 'wall', board: 'rail-1', position: [24, 81.5, 0.75] },
        ])
        expect(marks.filter((mark) => mark.kind === 'pocket')).toHaveLength(4)
    })

    it('marks every fastener of the plan at one step, and gives every mark an id of its own', () => {
        const all = BALANCED.steps.flatMap((step, i) => stepMarks(BALANCED, i + 1))
        // 52 pocket-hole screws and 6 sockets. No stud is marked in this plan.
        expect(all.filter((mark) => mark.kind === 'pocket')).toHaveLength(52)
        expect(all.filter((mark) => mark.kind === 'socket')).toHaveLength(6)
        expect(all.filter((mark) => mark.kind === 'wall')).toHaveLength(0)
        expect(new Set(all.map((mark) => mark.id)).size).toBe(all.length)
    })

    it('puts every mark on the board it names, in every golden plan', () => {
        for (const c of fixtures.cases.filter((each) => each.result.ready)) {
            const plan = joinery(c.result)
            for (const [i] of plan.steps.entries()) {
                for (const mark of stepMarks(plan, i + 1)) {
                    const { box } = plan.nodes.find((node) => node.id === mark.board)
                    const [x, y, z] = mark.position.map((inches) => inches * 32)
                    const inside = x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 && z >= box.z0 && z <= box.z1
                    expect(inside, `${c.name} ${mark.id}`).toBe(true)
                    expect(mark.position.every(Number.isFinite), `${c.name} ${mark.id}`).toBe(true)
                }
            }
        }
    })

    it('gives none for a number that is no step\'s, or a plan that is not ready', () => {
        for (const at of [0, 17, -1, 2.5, undefined, null]) expect(stepMarks(BALANCED, at), String(at)).toEqual([])
        expect(stepMarks(TYPED, 1)).toEqual([])
    })

    it('marks only the wall screws for a plan that has not been through the joinery', () => {
        const before = plain('Hanging with studs marked')
        expect(marksOf(before, 'rail-1').map((mark) => mark.kind)).toEqual(['wall', 'wall'])
        expect(marksOf(plain('Balanced at 72 x 96 x 24 in with drawers'), 'shelf-1')).toEqual([])
    })

    it('marks nothing for a joint for pocket-hole screws that has no holes', () => {
        // One board of Balanced made so shallow that the places where it meets the panels
        // are too short for a pocket hole: the engine gives those joints no holes.
        const golden = plain('Balanced at 72 x 96 x 24 in with drawers')
        const shallow = (id, deep) => joinery({ ...golden, nodes: golden.nodes.map((node) => (node.id === id ? { ...node, box: { ...node.box, z1: deep * 32 } } : node)) })
        const shelf = shallow('shelf-1', 1.5)
        expect(shelf.joints.filter((joint) => joint.part === 'shelf-1').map((joint) => [joint.method, joint.holes])).toEqual([['pocket_screws', null], ['pocket_screws', null]])
        expect(marksOf(shelf, 'shelf-1')).toEqual([])
        // The other steps have the marks they have in the golden plan.
        expect(marksOf(shelf, 'shelf-2')).toEqual(marksOf(BALANCED, 'shelf-2'))
        // The top shelf 1 in deep: no hole at the top of any panel under it.
        expect(marksOf(shallow('shelf-5', 1), 'shelf-5')).toEqual([])
        // A rail too narrow for a hole still has its wall screws marked.
        const studs = plain('Hanging with studs marked')
        const narrow = joinery({ ...studs, nodes: studs.nodes.map((node) => (node.id === 'rail-1' ? { ...node, box: { ...node.box, y0: node.box.y1 - 48 } } : node)) })
        expect(narrow.joints.filter((joint) => joint.part === 'rail-1' && joint.method === 'pocket_screws').map((joint) => joint.holes)).toEqual([null, null])
        expect(marksOf(narrow, 'rail-1').map((mark) => mark.kind)).toEqual(marksOf(STUDS, 'rail-1').filter((mark) => mark.kind === 'wall').map((mark) => mark.kind))
        expect(marksOf(narrow, 'rail-1').length).toBeGreaterThan(0)
    })

    it('changes nothing in the plan it is given', () => {
        const plan = freeze(structuredClone(BALANCED))
        const was = JSON.stringify(plan)
        for (const [i] of plan.steps.entries()) stepMarks(plan, i + 1)
        expect(JSON.stringify(plan)).toBe(was)
    })
})