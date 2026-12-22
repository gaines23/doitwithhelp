import { roundHalfUp, toUnits } from '../schema.js'

// The Balanced layout: double hanging on the left, a shelf tower in the middle and
// full-length hanging on the right. A panel stands at each side wall and holds the rod
// ends there, so the rods' weight goes to the floor and not into the walls.

// Starting values, in inches. Every one is the prototype's and is TODO(verify).
export const BALANCED_DEFAULTS = {
  boardT: 0.75,      // board thickness
  boardD: 14,        // depth of panels, shelves and drawers
  rodZ: 11,          // rod centre line, from the back wall
  kickH: 3.5,        // toe kick height
  kickZ: 11.625,     // toe kick back face, from the back wall
  towerShare: 0.26,  // the tower takes this share of the width...
  towerMin: 16,      // ...but stays between these two widths
  towerMax: 22,
  split: 0.56,       // share of the remaining width that goes to the left bay
  bayMin: 8,         // narrowest hanging bay worth building
  topMax: 84,        // highest the top shelf goes, for reach
  topClear: 12,      // space kept between the top shelf and the ceiling
  shelfPitch: 12,    // spacing of the tower shelves
  stackTop: 36,      // top of the shelf that sits on the drawer stack
  drawerCount: 3,
  rodDrop: 3.5,      // a rod hangs this far under the top shelf
  lowerRod: 40.5,    // lower rod of a double hang
  doubleGap: 40,     // an upper rod needs this much above the lower rod
  longRod: 68,       // full-length rod
  minHeight: 60,     // below these, the layout does not fit
  minDepth: 19.75,
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value))

// Returns { parts, reason }. reason is null when the layout fits. Otherwise parts is empty
// and reason is 'zone-incomplete', 'too-low', 'too-shallow' or 'too-narrow'.
// Async because solve/ is on the engine's cold path.
export async function balanced(zone, options = {}, settings = BALANCED_DEFAULTS) {
  const W = zone?.width?.value
  const H = zone?.height?.value
  const D = zone?.depth?.value
  if (!(W > 0 && H > 0 && D > 0)) return refuse('zone-incomplete')

  // Every setting, converted from inches to stored units once.
  const s = Object.fromEntries(Object.entries(settings).map(([key, inches]) => [key, toUnits(inches)]))
  const inch = toUnits(1)

  if (H < s.minHeight) return refuse('too-low')
  if (D < s.minDepth) return refuse('too-shallow')

  // Width: the tower is a whole number of inches wide and starts on a whole inch.
  const towerW = roundHalfUp(clamp((W / inch) * settings.towerShare, settings.towerMin, settings.towerMax)) * inch
  const a = roundHalfUp(((W - towerW) / inch) * settings.split) * inch   // left face of the tower
  const b = a + towerW                                                    // right face of the tower
    // Each hanging bay is measured between the faces of the panels at its sides.
  const t = s.boardT
  if (a - t < s.bayMin || W - b - t < s.bayMin) return refuse('too-narrow')

  // Height: floor parts stay where they are. The top shelf follows the ceiling, up to reach.
  const top = Math.min(s.topMax, H - s.topClear)
  const inside = { x0: a + t, x1: b - t }      // between the tower's panels
  const board = { z: 0, d: s.boardD }

  const parts = []
  const count = {}
  const add = (type, fields) => {
    count[type] = (count[type] ?? 0) + 1
    parts.push({ id: `${type}-${count[type]}`, type, ...fields })
  }

  add('panel', { x: a, h: top - t, ...board })
  add('panel', { x: b - t, h: top - t, ...board })
  add('panel', { x: 0, h: top - t, ...board })       // at the left wall
  add('panel', { x: W - t, h: top - t, ...board })   // at the right wall

  // Tower shelves, from the floor up, for as long as one fits under the top shelf.
  const firstShelf = options.drawers ? s.stackTop : s.shelfPitch
  for (let y = firstShelf; y <= top - s.shelfPitch; y += s.shelfPitch) {
    add('shelf', { ...inside, y, ...board, contents: 'folded' })
  }
    // The top shelf runs wall to wall and lies on top of all four panels.
  add('shelf', { x0: 0, x1: W, y: top, ...board, contents: 'bins' })

  // Rods, each from a panel's face to a panel's face. Double hanging on the left only
  // while there is room for both rods.
  const underTop = top - s.rodDrop
  const single = Math.min(s.longRod, underTop)
  const rod = { z: s.rodZ, contents: 'mixed' }
  if (underTop >= s.lowerRod + s.doubleGap) {
    add('rod', { x0: t, x1: a, y: underTop, ...rod })
    add('rod', { x0: t, x1: a, y: s.lowerRod, ...rod })
  } else {
    add('rod', { x0: t, x1: a, y: single, ...rod })
  }
  add('rod', { x0: b, x1: W - t, y: single, ...rod })

  if (options.drawers) {
    add('kick', { ...inside, h: s.kickH, z: s.kickZ })
    // The drawers share the space between the kick and the shelf above. Units left over
    // after an even split go to the lowest drawers, one each.
    const space = s.stackTop - t - s.kickH
    const even = Math.floor(space / settings.drawerCount)
    const extra = space - even * settings.drawerCount
    let y0 = s.kickH
    for (let k = 0; k < settings.drawerCount; k++) {
      const h = even + (k < extra ? 1 : 0)
      add('drawer', { ...inside, y0, h, ...board, contents: 'folded' })
      y0 += h
    }
  }

  return { parts, reason: null }
}

function refuse(reason) {
  return { parts: [], reason }
}
