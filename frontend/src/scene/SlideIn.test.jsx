// The group that slides a board into place. Nothing of three.js runs here: SlideIn is
// rendered inside an <svg>, where its <group> is one more SVG element, and that element is
// given a `position` to stand in for the one a real group has. useFrame is replaced: the
// function SlideIn hands it is kept, and a test calls it with the time on the clock.
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import SlideIn from './SlideIn.jsx'
import { SLIDE, SLIDE_SECONDS } from './slide.jsx'

let onFrame
vi.mock('@react-three/fiber', () => ({ useFrame: (callback) => { onFrame = callback } }))

const show = (props) => <svg><SlideIn run={1} {...props}><rect /></SlideIn></svg>
// Shows it, and gives back how far out the group is after a frame at each time on the clock.
function slide(props) {
    const view = render(show(props))
    const group = view.container.querySelector('group')
    group.position = { x: 0, y: 0, z: 0 }
    const at = (seconds) => {
        onFrame({ clock: { elapsedTime: seconds } })
        return group.position.z
    }
    return { ...view, group, at }
}

afterEach(cleanup)

describe('SlideIn', () => {
    it('draws what is in it inside one group', () => {
        const { container, group } = slide()
        expect(group.querySelector('rect')).not.toBeNull()
        expect(container.querySelectorAll('group')).toHaveLength(1)
    })

    it('starts out in front at its first frame, whatever the clock says, and is in place when its time is up', () => {
        const { at } = slide()
        expect(at(40)).toBe(SLIDE)
        expect(at(40 + SLIDE_SECONDS / 2)).toBeCloseTo(SLIDE / 8, 5)
        expect(at(40 + SLIDE_SECONDS)).toBeCloseTo(0, 5)
        expect(at(40 + SLIDE_SECONDS + 0.01)).toBe(0)
        expect(at(500)).toBe(0)
    })

    it('comes closer at every frame and never passes its place', () => {
        const { at } = slide()
        let last = at(7)
        for (let frame = 1; frame <= 40; frame++) {
            const now = at(7 + frame / 60)
            expect(now, `frame ${frame}`).toBeLessThanOrEqual(last)
            expect(now, `frame ${frame}`).toBeGreaterThanOrEqual(0)
            last = now
        }
        expect(last).toBe(0)
    })

    it('moves nothing but how far out it is', () => {
        const { at, group } = slide()
        at(3)
        at(3.1)
        expect([group.position.x, group.position.y]).toEqual([0, 0])
    })

    it('slides again from the front when its run changes', () => {
        const { at, rerender } = slide()
        at(10)
        expect(at(20)).toBe(0)
        rerender(show({ run: 2 }))
        expect(at(21)).toBe(SLIDE)
        expect(at(21 + SLIDE_SECONDS + 0.01)).toBe(0)
    })

    it('goes on with its slide when it is drawn again with the same run', () => {
        const { at, rerender } = slide()
        at(10)
        rerender(show({ run: 1 }))
        rerender(show({ run: 1 }))
        expect(at(10 + SLIDE_SECONDS / 2)).toBeCloseTo(SLIDE / 8, 5)
        expect(at(10 + SLIDE_SECONDS + 0.01)).toBe(0)
    })

    it('stays in place, with no slide, when it is told to keep still', () => {
        const { at, rerender } = slide({ still: true })
        expect(at(10)).toBe(0)
        expect(at(10.1)).toBe(0)
        rerender(show({ run: 2, still: true }))
        expect(at(11)).toBe(0)
    })

    it('is put in place at once when it is told to keep still part of the way in', () => {
        const { at, rerender } = slide()
        expect(at(10)).toBe(SLIDE)
        rerender(show({ still: true }))
        expect(at(10.05)).toBe(0)
    })
})