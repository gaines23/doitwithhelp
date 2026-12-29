// One fastener mark of the instructions' 3D view. Nothing of three.js runs here: the
// component is called as a function, and what it asks three.js to draw is read.
import { describe, expect, it } from 'vitest'
import { Children } from 'react'
import FastenerMark from './FastenerMark.jsx'

const drawn = (kind, position = [1, 2, 3]) => {
    const mesh = FastenerMark({ kind, position })
    const [shape, material] = Children.toArray(mesh.props.children)
    return { mesh, shape, material }
}

describe('FastenerMark', () => {
    it('is a ball at the place it is given', () => {
        const { mesh, shape } = drawn('pocket', [24, 80.75, 0.75])
        expect(mesh.type).toBe('mesh')
        expect(mesh.props.position).toEqual([24, 80.75, 0.75])
        expect(shape.type).toBe('sphereGeometry')
    })

    it('is bigger for a wall screw than for a pocket-hole screw, and biggest for a rod socket', () => {
        const radius = (kind) => drawn(kind).shape.props.args[0]
        expect(radius('pocket')).toBeLessThan(radius('wall'))
        expect(radius('wall')).toBeLessThan(radius('socket'))
    })

    it('is drawn over the board of the step and over its show-through layer', () => {
        const { mesh, material } = drawn('pocket')
        // After ShowThrough, which is 11.
        expect(mesh.props.renderOrder).toBe(12)
        expect(material.props.depthTest).toBe(false)
        // ShowThrough is transparent, and the renderer draws everything that is not before
        // everything that is. So the mark is too, or it would be under that layer.
        expect(material.props.transparent).toBe(true)
        expect(material.props.color).toBe('#1b1b19')
    })
})