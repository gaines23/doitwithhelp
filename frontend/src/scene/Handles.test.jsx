// The drag handles the 3D view draws for what is selected. Nothing of three.js runs here.
// Handles is rendered inside an <svg>, where React takes <group> as one more SVG element and
// prints nothing about it. drei's Html is replaced by a <foreignObject>, which puts its
// children back in HTML, so each handle is a real <button>.
import { describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import Handles from './Handles.jsx'
import fixtures from '../engine/fixtures/balanced_before_end_panels.json'

vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <foreignObject>{children}</foreignObject> }))
vi.mock('@react-three/fiber', () => ({ useThree: (pick) => pick({ camera: {}, size: { width: 800, height: 600 } }) }))

// The Balanced layout at 72 x 96 x 24 in with drawers.
const balanced = fixtures.cases[0].parts
const W = 72 * 32
const T = 24   // the board thickness in stored units, 3/4 in
const byId = (parts, id) => parts.find((p) => p.id === id)
// Balanced with two more panels like its own, at the left wall and at the right. The rods
// stop at their faces. The top shelf still runs wall to wall and lies on top of all four.
const walled = [
    ...balanced.map((p) => (p.type === 'rod' ? { ...p, x0: Math.max(p.x0, T), x1: Math.min(p.x1, W - T) } : p)),
    { ...byId(balanced, 'panel-1'), id: 'panel-3', x: 0 },
    { ...byId(balanced, 'panel-1'), id: 'panel-4', x: W - T },
]
const LABELS = ['Drag to move this panel', 'Drag to move the left side', 'Drag to move the right side', 'Drag to move up or down']
// How many handles are drawn for a selected part: one count for each label above.
function handles(parts, id) {
    render(<svg><Handles parts={parts} selection={{ kind: 'part', id }} H={96} width={W} dispatch={() => {}} onHold={() => {}} /></svg>)
    const counts = LABELS.map((name) => screen.queryAllByRole('button', { name }).length)
    cleanup()
    return counts
}

describe('Handles', () => {
    it('draws both handles for a selected panel, and all three for a shelf between two panels', () => {
        expect(handles(balanced, 'panel-1')).toEqual([2, 0, 0, 0])
        expect(handles(balanced, 'shelf-2')).toEqual([0, 1, 1, 1])
    })

    it('draws no handle for a panel at a side wall, or at an end on its face', () => {
        expect(handles(walled, 'panel-3')).toEqual([0, 0, 0, 0])
        expect(handles(walled, 'panel-4')).toEqual([0, 0, 0, 0])
        expect(handles(walled, 'rod-1')).toEqual([0, 0, 1, 1])
        expect(handles(walled, 'rod-3')).toEqual([0, 1, 0, 1])
        expect(handles(walled, 'shelf-5')).toEqual([0, 0, 0, 1])
    })
})