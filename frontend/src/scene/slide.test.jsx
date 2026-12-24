// The slide of a board into its place: how far along it is at a time, and how far out in
// front of its place that puts it. Nothing of three.js runs here.
import { describe, expect, it } from 'vitest'
import { SLIDE, SLIDE_SECONDS, slideOffset, slideProgress } from './slide.jsx'

describe('slideProgress', () => {
    it('is 0 at the start and 1 when the time is up', () => {
        expect(slideProgress(0)).toBe(0)
        expect(slideProgress(SLIDE_SECONDS)).toBe(1)
    })

    it('stays at 1 after the time is up, and at 0 before the start', () => {
        expect(slideProgress(SLIDE_SECONDS + 0.001)).toBe(1)
        expect(slideProgress(60)).toBe(1)
        expect(slideProgress(-1)).toBe(0)
    })

    it('sets off fast and settles gently: most of the way by half time', () => {
        // Halfway through its time it has an eighth of the way left.
        expect(slideProgress(1, 2)).toBe(0.875)
        expect(slideProgress(0.5, 2)).toBeGreaterThan(0.5)
        // The first tenth of the time covers more ground than the last tenth.
        expect(slideProgress(0.2, 2) - slideProgress(0, 2)).toBeGreaterThan(slideProgress(2, 2) - slideProgress(1.8, 2))
    })

    it('never goes back, and never leaves 0 to 1', () => {
        let last = 0
        for (let step = 0; step <= 100; step++) {
            const now = slideProgress((step / 100) * SLIDE_SECONDS)
            expect(now, `step ${step}`).toBeGreaterThanOrEqual(last)
            expect(now, `step ${step}`).toBeLessThanOrEqual(1)
            last = now
        }
        expect(last).toBe(1)
    })

    it('takes the time it is told, and SLIDE_SECONDS when it is told none', () => {
        expect(SLIDE_SECONDS).toBeGreaterThan(0)
        expect(slideProgress(1, 4)).toBe(slideProgress(0.5, 2))
        expect(slideProgress(SLIDE_SECONDS / 2)).toBe(slideProgress(1, 2))
    })
})

describe('slideOffset', () => {
    it('is the whole distance out at the start, and nothing once the board is in place', () => {
        expect(slideOffset(0, 12)).toBe(12)
        expect(slideOffset(1, 12)).toBe(0)
    })

    it('is in between on the way', () => {
        expect(slideOffset(0.5, 12)).toBe(6)
        expect(slideOffset(0.875, 8)).toBe(1)
    })

    it('starts SLIDE out when it is told no distance', () => {
        expect(SLIDE).toBeGreaterThan(0)
        expect(slideOffset(0)).toBe(SLIDE)
        expect(slideOffset(1)).toBe(0)
    })
})

describe('a board on its slide', () => {
    it('starts SLIDE out in front of its place, comes in all the way, and never passes it', () => {
        const at = (seconds) => slideOffset(slideProgress(seconds))
        expect(at(0)).toBe(SLIDE)
        expect(at(SLIDE_SECONDS)).toBe(0)
        expect(at(SLIDE_SECONDS * 10)).toBe(0)
        let last = SLIDE
        for (let step = 0; step <= 60; step++) {
            const now = at((step / 60) * SLIDE_SECONDS)
            expect(now, `step ${step}`).toBeLessThanOrEqual(last)
            expect(now, `step ${step}`).toBeGreaterThanOrEqual(0)
            last = now
        }
    })
})