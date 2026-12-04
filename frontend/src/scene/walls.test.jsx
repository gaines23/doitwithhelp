import { describe, expect, it } from 'vitest'
import { wallVisible } from './walls.jsx'

const left = { normal: [-1, 0, 0], point: [0, 0, 0] }
const inFront = { x: 36, y: 60, z: 150 }     // in front of the closet, between its side walls
const pastLeft = { x: -5, y: 60, z: 150 }    // further left than the left wall

describe('wallVisible', () => {
    it('all: draws every wall wherever the eye is', () => {
        expect(wallVisible('all', 'left', left, pastLeft)).toBe(true)
    })

    it('some: hides a wall only while the eye is on its outer side', () => {
        expect(wallVisible('some', 'left', left, inFront)).toBe(true)
        expect(wallVisible('some', 'left', left, pastLeft)).toBe(false)
    })

    it('some: keeps a wall with no face, like the back', () => {
        expect(wallVisible('some', 'back', undefined, pastLeft)).toBe(true)
    })

    it('none: keeps only the floor', () => {
        expect(wallVisible('none', 'back', undefined, inFront)).toBe(false)
        expect(wallVisible('none', 'floor', undefined, inFront)).toBe(true)
    })
})