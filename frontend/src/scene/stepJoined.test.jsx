// Which boards the 3D view of the instructions draws as the ones the piece of a step is
// joined to. The plans are the engine's own golden ones.
import { describe, expect, it } from 'vitest'
import { stepJoined } from './stepJoined.jsx'
import { buildSteps } from '../pages/buildSteps'
import { joinery } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

const caseOf = (start) => fixtures.cases.find((each) => each.name.startsWith(start))
// The golden plan for Balanced, with its joinery: 16 steps.
const PLAN = joinery(caseOf('Balanced at 72 x 96 x 24 in with drawers').result)
// A plan as it was before the joinery: its joints with no method, no tools, no holes and
// no support, and none of the fields the joinery adds. The golden plans have their joinery
// in them, as the engine gives it.
const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))
const unjoined = (plan) => ({
    ...without(plan, 'tools', 'hardware', 'toolList'),
    joints: plan.joints.map((joint) => ({ ...without(joint, 'holes', 'support'), method: null, tools: [] })),
})
const READY = fixtures.cases.filter((each) => each.result.ready)

describe('stepJoined', () => {
    it('has none for a panel that only stands on the floor', () => {
        expect(stepJoined(PLAN, 1)).toEqual([])
    })

    it('has the two panels a rail is between: the back wall is no board', () => {
        expect(stepJoined(PLAN, 3)).toEqual(['panel-1', 'panel-3'])
    })

    it('has the two panels a shelf is between, and every board the top shelf lies on', () => {
        expect(stepJoined(PLAN, 10)).toEqual(['panel-1', 'panel-2'])
        expect(stepJoined(PLAN, 8)).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4', 'rail-1', 'rail-2', 'rail-3'])
    })

    it('has the panels the sockets of a rod are screwed to', () => {
        expect(stepJoined(PLAN, 16)).toEqual(['panel-1', 'panel-3'])
    })

    it('has none for a number that is no step', () => {
        for (const at of [0, -1, 17, 1.5, undefined]) expect(stepJoined(PLAN, at), String(at)).toEqual([])
    })

    it('is the same for a plan that has not been through the joinery', () => {
        const plain = unjoined(caseOf('Balanced at 72 x 96 x 24 in with drawers').result)
        expect(plain.joints.every((joint) => joint.method === null)).toBe(true)
        for (let at = 1; at <= plain.steps.length; at += 1) expect(stepJoined(plain, at), `step ${at}`).toEqual(stepJoined(PLAN, at))
    })

    it('names the board on the other side of a joint that is listed from that board', () => {
        const plan = {
            steps: [{ part: 'panel-1', joints: [] }, { part: 'rail-1', joints: [] }, { part: 'panel-2', joints: ['rail-1.right>panel-2', 'panel-2>floor'] }],
            joints: [
                { id: 'rail-1.right>panel-2', part: 'rail-1', to: 'panel-2' },
                { id: 'panel-2>floor', part: 'panel-2', to: null },
            ],
        }
        expect(stepJoined(plan, 3)).toEqual(['rail-1'])
    })

    it('names the shelf a board hangs under at the step of that board, and not the board at the step of the shelf', () => {
        // The divider between the halves of the top drawer hangs under Shelf 1: the plan
        // makes the joint between the two at the divider's step, which comes after.
        const split = joinery(caseOf('Balanced with the top drawer split').result)
        const at = (id) => split.steps.findIndex((step) => step.part === id) + 1
        expect(at('divider-1')).toBe(at('shelf-1') + 1)
        expect(stepJoined(split, at('divider-1'))).toEqual(['shelf-1'])
        expect(stepJoined(split, at('shelf-1'))).toEqual(['panel-1', 'panel-2'])
    })

    it('names each board once, and only boards that are already up, at every step of every golden plan', () => {
        for (const each of READY) {
            const plan = joinery(each.result)
            const steps = buildSteps(plan).steps
            for (const step of steps) {
                const joined = stepJoined(plan, step.n)
                expect(new Set(joined).size, `${each.name}: step ${step.n}`).toBe(joined.length)
                for (const id of joined) expect(steps.find((other) => other.id === id).n, `${each.name}: ${id} at step ${step.n}`).toBeLessThan(step.n)
                // The same boards the words of the step name.
                const labels = joined.map((id) => steps.find((other) => other.id === id).label)
                expect(labels.toSorted()).toEqual([...new Set(step.meets.map((meet) => meet.to).filter((to) => to !== null))].toSorted())
            }
        }
    })

    it('leaves the plan unchanged', () => {
        const was = JSON.stringify(PLAN)
        stepJoined(PLAN, 8).push('changed')
        expect(JSON.stringify(PLAN)).toBe(was)
        expect(stepJoined(PLAN, 8)).toHaveLength(7)
    })
})