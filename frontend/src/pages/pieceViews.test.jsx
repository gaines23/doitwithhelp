// The flat drawings of the build steps: which face of which board is drawn, which way
// round, and where each hole and each socket is on it. The plans are the engine's own
// golden ones, through the joinery, so these tests break if the two drift apart.
import { describe, it, expect } from 'vitest'

import { pieceViews, viewStretches } from './pieceViews'
import { buildSteps } from './buildSteps'
import { joinSteps } from './joinSteps'
import { joinText } from './joinText'
import { stepMarks } from '../scene/stepMarks'
import { joinery } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
const READY = fixtures.cases.filter((c) => c.result.ready).map((c) => c.name)

const inches = (n) => n * 32   // stored units are 1/32 in
const planOf = (start) => joinery(fixtures.cases.find((c) => c.name.startsWith(start)).result)
// The drawings of the step of the board with this label.
function viewsOf(start, label) {
  const plan = planOf(start)
  const at = buildSteps(plan).steps.findIndex((step) => step.label === label)
  return pieceViews(plan)[at]
}
// The marks of a drawing as [along, across], in inches.
const places = (view) => view.marks.map((mark) => [mark.along / 32, mark.across / 32])

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('pieceViews', () => {
  it('gives one list for each step of the plan, in the order of the steps', () => {
    const plan = planOf(BALANCED)
    expect(pieceViews(plan)).toHaveLength(plan.steps.length)
    // 12 boards are drilled, the top shelf at step 8 is not, and each of the 3 rods has 2 sockets.
    expect(pieceViews(plan).map((views) => views.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 2, 2, 2])
  })

  it('draws the underside of a shelf with its left end at the left and its back edge at the bottom', () => {
    const [view] = viewsOf(BALANCED, 'Shelf 1')
    expect(view).toMatchObject({
      title: 'Shelf 1, seen at its underside',
      length: inches(17.5),
      width: inches(14),
      ends: { left: 'left', right: 'right' },
      edges: { near: 'back edge', far: 'front edge' },
    })
    // Three holes at each end, 1 in, 7 in and 13 in up from the back edge.
    expect(places(view)).toEqual([[0, 1], [0, 7], [0, 13], [17.5, 1], [17.5, 7], [17.5, 13]])
    expect(view.marks.map((mark) => mark.lines)).toEqual([['1 in'], ['7 in'], ['13 in'], ['1 in'], ['7 in'], ['13 in']])
    expect(view.marks.every((mark) => mark.kind === 'pocket')).toBe(true)
    expect(view.notes).toEqual([
      'The 3 pocket holes at its left end are for the screws into Panel 1.',
      'The 3 pocket holes at its right end are for the screws into Panel 2.',
      'Each distance is measured from its back edge, which is at the bottom of the drawing.',
    ])
    expect(view.label).toBe('Shelf 1, seen at its underside: 3 pocket holes at its left end, 1 in, 7 in and 13 in from its back edge; 3 pocket holes at its right end, 1 in, 7 in and 13 in from its back edge.')
  })

  it('draws the right face of a panel with its top end at the right, and the left face with its top end at the left', () => {
    // Panel 3 stands at the left wall, so it is drilled in its right face.
    const [right] = viewsOf(BALANCED, 'Panel 3')
    expect(right).toMatchObject({ title: 'Panel 3, seen at its right face', length: inches(83.25), width: inches(14), ends: { left: 'bottom', right: 'top' }, edges: { near: 'back edge', far: 'front edge' } })
    expect(places(right)).toEqual([[83.25, 1], [83.25, 7], [83.25, 13]])
    expect(right.notes[0]).toBe('The 3 pocket holes at its top end are for the screws into Shelf 5.')

    const [left] = viewsOf(BALANCED, 'Panel 1')
    expect(left).toMatchObject({ title: 'Panel 1, seen at its left face', ends: { left: 'top', right: 'bottom' } })
    expect(places(left)).toEqual([[0, 1], [0, 7], [0, 13]])
  })

  it('draws the front face of a rail as it hangs, measured up from its bottom edge', () => {
    const [view] = viewsOf(BALANCED, 'Rail 1')
    expect(view).toMatchObject({ title: 'Rail 1, seen at its front face', length: inches(29.25), width: inches(3.5), ends: { left: 'left', right: 'right' }, edges: { near: 'bottom edge', far: 'top edge' } })
    // Its right end faces Rail 2 through Panel 1: the engine has its holes 1/4 in nearer
    // the bottom edge there, and the drawing has them where the engine does.
    expect(places(view)).toEqual([[0, 1], [0, 2.5], [29.25, 0.75], [29.25, 2.25]])
    expect(view.marks.map((mark) => mark.lines)).toEqual([['1 in'], ['2 1/2 in'], ['3/4 in'], ['2 1/4 in']])
    expect(view.notes.at(-1)).toBe('Each distance is measured from its bottom edge, which is at the bottom of the drawing.')
    expect(view.label).toBe('Rail 1, seen at its front face: 2 pocket holes at its left end, 1 in and 2 1/2 in from its bottom edge; 2 pocket holes at its right end, 3/4 in and 2 1/4 in from its bottom edge.')
  })

  it('draws the holes of two boards that face each other through a panel at places that differ', () => {
    // Rail 2 is between Panel 1 and Panel 2: its left end faces Rail 1 and its right end Rail 3.
    const [rail] = viewsOf(BALANCED, 'Rail 2')
    expect(places(rail)).toEqual([[0, 1.25], [0, 2.75], [17.5, 0.75], [17.5, 2.25]])
    // Both are measured up from the bottom edge, at one height on the wall: no hole at the
    // right end of Rail 1 is as far up as a hole at the left end of Rail 2.
    const up = (view, along) => view.marks.filter((mark) => mark.along === along).map((mark) => mark.across)
    const [first] = viewsOf(BALANCED, 'Rail 1')
    expect(up(first, first.length).filter((across) => up(rail, 0).includes(across))).toEqual([])
    // The lowest shelves of the two towers of Shelving, either side of Panel 2.
    const [left] = viewsOf('Shelving at 72 x 96 x 24 in', 'Shelf 1')
    const [right] = viewsOf('Shelving at 72 x 96 x 24 in', 'Shelf 2')
    expect(places(left)).toEqual([[0, 1], [0, 7], [0, 13], [22.875, 0.75], [22.875, 6.75], [22.875, 12.75]])
    expect(places(right)).toEqual([[0, 1.25], [0, 7.25], [0, 13.25], [22.875, 1], [22.875, 7], [22.875, 13]])
    expect(left.label).toBe('Shelf 1, seen at its underside: 3 pocket holes at its left end, 1 in, 7 in and 13 in from its back edge; 3 pocket holes at its right end, 3/4 in, 6 3/4 in and 12 3/4 in from its back edge.')
  })

  it('draws a board that hangs under a shelf at its own step, with the holes at its top end for that shelf', () => {
    const [view, ...more] = viewsOf(SPLIT, 'Divider 1')
    expect(more).toEqual([])
    expect(view).toMatchObject({ title: 'Divider 1, seen at its left face', length: inches(10.5625), width: inches(13.25), ends: { left: 'top', right: 'bottom' }, edges: { near: 'back edge', far: 'front edge' } })
    expect(places(view)).toEqual([[0, 1], [0, 6.625], [0, 12.25]])
    expect(view.notes).toEqual([
      'The 3 pocket holes at its top end are for the screws into Shelf 1.',
      'Each distance is measured from its back edge, which is at the bottom of the drawing.',
    ])
    // The shelf's own step draws the shelf alone: nothing of the divider.
    expect(viewsOf(SPLIT, 'Shelf 1').map((each) => each.title)).toEqual(['Shelf 1, seen at its underside'])
  })

  it('draws the back face of a toe kick as seen from behind: its right end at the left', () => {
    const [view] = viewsOf(BALANCED, 'Toe kick 1')
    expect(view).toMatchObject({ title: 'Toe kick 1, seen at its back face', ends: { left: 'right', right: 'left' }, edges: { near: 'bottom edge', far: 'top edge' } })
    // The holes at its left end are at the right of the drawing.
    const atRight = view.marks.filter((mark) => mark.along === view.length)
    expect(atRight.map((mark) => mark.id.split('#')[0])).toEqual(Array(atRight.length).fill('kick-1.left>panel-1'))
    expect(view.notes.slice(0, 2)).toEqual(['The 2 pocket holes at its left end are for the screws into Panel 1.', 'The 2 pocket holes at its right end are for the screws into Panel 2.'])
  })

  it('draws, for a rod, the face of each panel a socket goes on, the closed one first, with the socket where the step says', () => {
    const [closed, open] = viewsOf(BALANCED, 'Rod 1')
    expect(closed).toMatchObject({ title: 'Panel 3, seen at its right face', ends: { left: 'bottom', right: 'top' }, edges: { near: 'back edge', far: 'front edge' } })
    // 80 1/2 in up from the floor, which is at the bottom end, and 11 in out from the back edge.
    expect(places(closed)).toEqual([[80.5, 11]])
    expect(closed.marks[0]).toMatchObject({ kind: 'socket', lines: ['80 1/2 in from the floor', '11 in from the back wall'] })
    expect(closed.notes).toEqual([
      'The middle of the closed rod socket goes 80 1/2 in from the floor and 11 in from the back wall.',
      'The floor is at its bottom end, and the back wall is at its back edge, which is at the bottom of the drawing.',
    ])
    expect(closed.label).toBe('Panel 3, seen at its right face: the middle of the closed rod socket, 80 1/2 in from the floor and 11 in from the back wall.')

    // On a left face the top end is at the left, so the same height is measured from the right.
    expect(open).toMatchObject({ title: 'Panel 1, seen at its left face', ends: { left: 'top', right: 'bottom' } })
    expect(places(open)).toEqual([[83.25 - 80.5, 11]])
    expect(open.notes[0]).toMatch(/^The middle of the open rod socket goes /)
  })

  it('draws a socket where it is on a board that does not start at the floor or at the back wall', () => {
    // Panel 3 with its bottom 10 in up and its back edge 2 in out. The socket is still told
    // from the floor and the back wall, and is drawn that much nearer the bottom end and the back edge.
    const plan = planOf(BALANCED)
    const nodes = plan.nodes.map((node) => (node.id === 'panel-3' ? { ...node, box: { ...node.box, y0: inches(10), z0: inches(2) } } : node))
    const at = plan.steps.findIndex((step) => step.part === 'rod-1')
    const [closed] = pieceViews({ ...plan, nodes })[at]
    expect(closed).toMatchObject({ title: 'Panel 3, seen at its right face', length: inches(73.25), width: inches(12) })
    expect(places(closed)).toEqual([[70.5, 9]])
    // The floor and the wall are not at its edges, so the words by the mark are the board's own.
    expect(closed.marks[0].lines).toEqual(['70 1/2 in from its bottom end', '9 in from its back edge'])
    expect(closed.notes).toEqual([
      'The middle of the closed rod socket goes 80 1/2 in from the floor and 11 in from the back wall.',
      'On this board that is 70 1/2 in from its bottom end and 9 in from its back edge, which is at the bottom of the drawing.',
    ])
    expect(closed.notes.join(' ')).not.toMatch(/The floor is at its bottom end/)
    expect(closed.label).toBe('Panel 3, seen at its right face: the middle of the closed rod socket, 80 1/2 in from the floor and 11 in from the back wall.')
  })

  it('says the floor is at the bottom end of a board only when the board stands on the floor at the back wall', () => {
    const plan = planOf(BALANCED)
    const at = plan.steps.findIndex((step) => step.part === 'rod-1')
    const moved = (box) => pieceViews({ ...plan, nodes: plan.nodes.map((node) => (node.id === 'panel-3' ? { ...node, box: { ...node.box, ...box } } : node)) })[at][0]
    expect(moved({}).notes[1]).toMatch(/^The floor is at its bottom end, and the back wall is at its back edge/)
    // Raised only, or out from the wall only: either way the words are the board's own.
    expect(moved({ y0: inches(10) }).marks[0].lines).toEqual(['70 1/2 in from its bottom end', '11 in from its back edge'])
    expect(moved({ z0: inches(2) }).marks[0].lines).toEqual(['80 1/2 in from its bottom end', '9 in from its back edge'])
    expect(moved({ z0: inches(2) }).notes[1]).toMatch(/^On this board that is 80 1\/2 in from its bottom end and 9 in from its back edge/)
  })

  it('draws one socket for a rod with one end at a side wall, and nothing for the top shelf', () => {
    expect(viewsOf(OLD, 'Rod 1').map((view) => view.title)).toEqual(['Panel 1, seen at its left face'])
    expect(viewsOf(BALANCED, 'Shelf 5')).toEqual([])
  })

  it('draws a divider that is drilled at its top end', () => {
    const [view] = viewsOf(SPLIT, 'Divider 1')
    expect(view).toMatchObject({ title: 'Divider 1, seen at its left face', ends: { left: 'top', right: 'bottom' } })
    expect(view.marks.every((mark) => mark.along === 0)).toBe(true)
    expect(view.notes[0]).toBe('The 3 pocket holes at its top end are for the screws into Shelf 1.')
  })

  it('words one hole as one', () => {
    const plan = planOf(BALANCED)
    const joints = plan.joints.map((joint) => (joint.id === 'shelf-1.left>panel-1' ? { ...joint, holes: { ...joint.holes, at: [inches(2)] } } : joint))
    const at = plan.steps.findIndex((step) => step.part === 'shelf-1')
    const [view] = pieceViews({ ...plan, joints })[at]
    expect(view.notes[0]).toBe('The 1 pocket hole at its left end is for the screw into Panel 1.')
    expect(view.label).toMatch(/^Shelf 1, seen at its underside: 1 pocket hole at its left end, 2 in from its back edge; 3 pocket holes/)
  })

  it('draws nothing for holes in a face and from an edge that do not go together', () => {
    // The left face of a panel has no bottom edge along its length.
    const plan = planOf(BALANCED)
    const joints = plan.joints.map((joint) => (joint.holes?.board === 'panel-1' ? { ...joint, holes: { ...joint.holes, from: 'bottom' } } : joint))
    const at = plan.steps.findIndex((step) => step.part === 'panel-1')
    expect(pieceViews({ ...plan, joints })[at]).toEqual([])
  })

  it('has nothing to draw for a plan that has not been through the joinery, or one that is not ready', () => {
    // The golden plan with its joinery taken out again: no joint has a method, holes or a support.
    const golden = fixtures.cases.find((c) => c.name.startsWith(BALANCED)).result
    const made = ['method', 'tools', 'holes', 'support']
    const bare = (joint) => ({ ...Object.fromEntries(Object.entries(joint).filter(([key]) => !made.includes(key))), method: null, tools: [] })
    const plain = { ...golden, joints: golden.joints.map(bare) }
    expect(pieceViews(plain)).toHaveLength(16)
    expect(pieceViews(plain).every((views) => views.length === 0)).toBe(true)
    const notReady = fixtures.cases.find((c) => !c.result.ready).result
    expect(pieceViews(joinery(notReady))).toEqual([])
  })

  it('keeps every mark on its board, with whole sentences and ids of its own, at every step of every golden plan', () => {
    for (const name of READY) {
      const plan = planOf(name)
      pieceViews(plan).forEach((views, i) => {
        expect(new Set(views.map((view) => view.id)).size, `${name}: step ${i + 1}`).toBe(views.length)
        for (const view of views) {
          expect(Object.keys(view)).toEqual(['id', 'title', 'length', 'width', 'ends', 'edges', 'marks', 'notes', 'label'])
          expect(view.length).toBeGreaterThan(0)
          expect(view.width).toBeGreaterThan(0)
          expect(view.marks.length).toBeGreaterThan(0)
          expect(new Set(view.marks.map((mark) => mark.id)).size).toBe(view.marks.length)
          for (const mark of view.marks) {
            expect(mark.along, `${name}: ${view.title}`).toBeGreaterThanOrEqual(0)
            expect(mark.along).toBeLessThanOrEqual(view.length)
            expect(mark.across).toBeGreaterThan(0)
            expect(mark.across).toBeLessThan(view.width)
          }
          for (const line of [...view.notes, view.label]) {
            expect(line).toMatch(/^[A-Z].*\.$/)
            expect(line).not.toMatch(/undefined|null|NaN|\[object|  /)
          }
        }
      })
    }
  })

  it('draws as many holes on the board of a step as the words of the step say to drill', () => {
    for (const name of READY) {
      const plan = planOf(name)
      const rows = joinSteps(plan)
      const labels = buildSteps(plan).steps.map((step) => step.label)
      pieceViews(plan).forEach((views, i) => {
        const drawn = views.flatMap((view) => view.marks).filter((mark) => mark.kind === 'pocket')
        expect(drawn.length, `${name}: ${labels[i]}`).toBe(rows[i].drill.reduce((sum, each) => sum + each.at.length, 0))
        expect(views.flatMap((view) => view.marks).filter((mark) => mark.kind === 'socket')).toHaveLength(rows[i].supports.length)
        // Every distance drawn is one the words give, in the same words.
        const said = joinText(rows[i], labels[i]).before.join(' ')
        for (const mark of drawn) expect(said).toContain(mark.lines[0])
      })
    }
  })

  it('puts every hole and every socket where the 3D view marks it in the room', () => {
    // Where a mark of a drawing is in the room, in stored units: back from the drawing to
    // the board. The face of the drawing settles one of x, y and z, how far along settles
    // another, and how far up from the bottom of the drawing the third.
    const inRoom = (view, mark, box) => {
      const face = / seen at its (.+)$/.exec(view.title)[1]
      const place = { x: null, y: null, z: null }
      if (view.ends.right === 'right') place.x = box.x0 + mark.along
      if (view.ends.right === 'left') place.x = box.x1 - mark.along
      if (view.ends.right === 'top') place.y = box.y0 + mark.along
      if (view.ends.right === 'bottom') place.y = box.y1 - mark.along
      if (view.edges.near === 'back edge') place.z = box.z0 + mark.across
      if (view.edges.near === 'bottom edge') place.y = box.y0 + mark.across
      if (face === 'underside') place.y = box.y0
      if (face === 'front face') place.z = box.z1
      if (face === 'back face') place.z = box.z0
      if (face === 'left face') place.x = box.x0
      if (face === 'right face') place.x = box.x1
      return [place.x, place.y, place.z].map((units) => units / 32)
    }
    for (const name of READY) {
      const plan = planOf(name)
      // Every mark of the 3D view, at the step that puts its screw or its socket in.
      const inView = new Map(plan.steps.flatMap((step, i) => stepMarks(plan, i + 1)).map((mark) => [mark.id, mark]))
      const boxOf = (label) => plan.nodes.find((node) => node.label === label).box
      let checked = 0
      for (const views of pieceViews(plan)) {
        for (const view of views) {
          const box = boxOf(view.title.split(',')[0])
          for (const mark of view.marks) {
            const there = inView.get(mark.id)
            expect(there, `${name}: ${mark.id}`).toBeDefined()
            expect(there.kind).toBe(mark.kind)
            expect(inRoom(view, mark, box), `${name}: ${view.title}: ${mark.id}`).toEqual(there.position)
            checked += 1
          }
        }
      }
      // Every pocket hole and every socket the 3D view marks is in a drawing, once.
      expect(checked, name).toBe([...inView.values()].filter((mark) => mark.kind !== 'wall').length)
    }
  })

  it('draws nothing for a board whose joints for pocket-hole screws have no holes', () => {
    // Shelf 1 of Balanced made 1 1/2 in deep: too short at both of its ends for a pocket
    // hole, so the engine gives those two joints no holes.
    const golden = planOf(BALANCED)
    const plan = joinery({ ...golden, nodes: golden.nodes.map((node) => (node.id === 'shelf-1' ? { ...node, box: { ...node.box, z1: inches(1.5) } } : node)) })
    expect(plan.joints.filter((joint) => joint.part === 'shelf-1').map((joint) => [joint.method, joint.holes])).toEqual([['pocket_screws', null], ['pocket_screws', null]])
    const at = plan.steps.findIndex((step) => step.part === 'shelf-1')
    expect(pieceViews(plan)[at]).toEqual([])
    // Every other step has the drawings it has in the golden plan.
    expect(pieceViews(plan).toSpliced(at, 1)).toEqual(pieceViews(golden).toSpliced(at, 1))
    // With holes at one end only, that end is drawn and the other has no mark.
    const left = { ...plan, joints: plan.joints.map((joint) => (joint.id === 'shelf-1.left>panel-1' ? golden.joints.find((each) => each.id === joint.id) : joint)) }
    const [view] = pieceViews(left)[at]
    expect(view.marks.map((mark) => mark.id)).toEqual(['shelf-1.left>panel-1#1', 'shelf-1.left>panel-1#2', 'shelf-1.left>panel-1#3'])
    expect(view.notes[0]).toBe('The 3 pocket holes at its left end are for the screws into Panel 1.')
  })

  it('leaves the plan unchanged, and gives nothing of it back', () => {
    const plan = freeze(planOf(BALANCED))
    const first = pieceViews(plan)
    first[0][0].marks.push('changed')
    first[0][0].ends.left = 'changed'
    expect(pieceViews(plan)[0][0].marks).toHaveLength(3)
    expect(pieceViews(plan)[0][0].ends.left).toBe('bottom')
  })
})

describe('viewStretches', () => {
  // A board 80 in long and 10 in wide, with these marks.
  const board = (marks = [], fields = {}) => ({ length: inches(80), width: inches(10), marks, ...fields })
  const pocket = (along) => ({ kind: 'pocket', along: inches(along), across: 32 })
  const socket = (along) => ({ kind: 'socket', along: inches(along), across: 32 })
  const stretches = (view) => viewStretches(view).map((each) => [each.from / 32, each.to / 32])

  it('draws the two ends of a long board, each as far in as three quarters of its width', () => {
    expect(stretches(board())).toEqual([[0, 7.5], [72.5, 80]])
    expect(stretches(board([pocket(0), pocket(80)]))).toEqual([[0, 7.5], [72.5, 80]])
  })

  it('draws a short board whole, as one stretch', () => {
    expect(stretches(board([], { length: inches(15) }))).toEqual([[0, 15]])
    expect(stretches(board([], { length: inches(12) }))).toEqual([[0, 12]])
    // The golden shelf, 17 1/2 in long and 14 in wide.
    expect(stretches({ length: inches(17.5), width: inches(14), marks: [] })).toEqual([[0, 17.5]])
  })

  it('draws only the place around a socket on a board with nothing else: the whole width to either side, and no end it does not reach', () => {
    expect(stretches(board([socket(40)]))).toEqual([[30, 50]])
    // Near an end, it is drawn as far as that end.
    expect(stretches(board([socket(75)]))).toEqual([[65, 80]])
    expect(stretches(board([socket(3)]))).toEqual([[0, 13]])
    // Two sockets near each other are one stretch, and two far apart are two.
    expect(stretches(board([socket(30), socket(45)]))).toEqual([[20, 55]])
    expect(stretches(board([socket(15), socket(60)]))).toEqual([[5, 25], [50, 70]])
  })

  it('draws both ends as well as the place around a socket when the board has pocket holes too', () => {
    expect(stretches(board([pocket(0), socket(40)]))).toEqual([[0, 7.5], [30, 50], [72.5, 80]])
    // The place around the socket joins an end it reaches.
    expect(stretches(board([pocket(80), socket(12)]))).toEqual([[0, 22], [72.5, 80]])
  })

  it('never draws a board with only a socket wider than twice its width', () => {
    for (const along of [0, 3, 10, 40, 77, 80]) {
      const [only, ...more] = viewStretches(board([socket(along)]))
      expect(more).toEqual([])
      expect(only.to - only.from).toBeLessThanOrEqual(inches(20))
    }
  })

  it('keeps every stretch on the board, in order, with no two that meet, and every mark in one', () => {
    for (const name of READY) {
      for (const views of pieceViews(planOf(name))) {
        for (const view of views) {
          const all = viewStretches(view)
          expect(all[0].from).toBeGreaterThanOrEqual(0)
          expect(all.at(-1).to).toBeLessThanOrEqual(view.length)
          // A board with pocket holes is drawn from end to end.
          if (view.marks.some((mark) => mark.kind === 'pocket')) expect([all[0].from, all.at(-1).to]).toEqual([0, view.length])
          all.forEach((each, i) => {
            expect(each.to).toBeGreaterThan(each.from)
            if (i > 0) expect(each.from).toBeGreaterThan(all[i - 1].to)
          })
          for (const mark of view.marks) expect(all.some((each) => mark.along >= each.from && mark.along <= each.to), `${name}: ${view.title}`).toBe(true)
        }
      }
    }
  })

  it('leaves the drawing unchanged', () => {
    const view = freeze(board([pocket(0), socket(40)]))
    viewStretches(view)[0].to = 0
    expect(stretches(view)).toEqual([[0, 7.5], [30, 50], [72.5, 80]])
  })
})