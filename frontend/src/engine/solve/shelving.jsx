import { roundHalfUp, toUnits } from '../schema.js'
import { BALANCED_DEFAULTS } from './balanced.js'

// The Shelving layout: one full-length rod on the left, then two shelf towers for folded
// items and shoes, under a top shelf. options.drawers puts a toe kick and drawers at the
// bottom of the first tower.
//
// Starting values, in inches: Balanced's, plus the hanging bay's share. TODO(verify)
export const SHELVING_DEFAULTS = {
  ...BALANCED_DEFAULTS,
  hangShare: 0.34,   // the hanging bay takes this share of the width...
  hangMax: 26,       // ...up to this width
}

// Returns { parts, reason } like balanced(). reason is null when the layout fits; otherwise
// parts is empty and reason is 'zone-incomplete', 'too-low', 'too-shallow' or 'too-narrow'.
export async function shelving(zone, options = {}, settings = SHELVING_DEFAULTS) {
  const W = zone?.width?.value
  const H = zone?.height?.value
  const D = zone?.depth?.value
  if (!(W > 0 && H > 0 && D > 0)) return refuse('zone-incomplete')

  // Every setting, converted from inches to stored units once.
  const s = Object.fromEntries(Object.entries(settings).map(([key, inches]) => [key, toUnits(inches)]))
  const inch = toUnits(1)
  if (H < s.minHeight) return refuse('too-low')
  if (D < s.minDepth) return refuse('too-shallow')

  // Width: a hanging bay a whole number of inches wide, then two equal towers.
  const t = s.boardT
  const a = roundHalfUp(Math.min(settings.hangMax, (W / inch) * settings.hangShare)) * inch   // first panel's left face
  const b = roundHalfUp((a + W - t) / 2)                                                       // second panel's left face
  if (a < s.bayMin || b - a - t < s.bayMin || W - b - t < s.bayMin) return refuse('too-narrow')

  const top = Math.min(s.topMax, H - s.topClear)
  const board = { z: 0, d: s.boardD }
  const first = { x0: a + t, x1: b }    // the tower that can have drawers
  const second = { x0: b + t, x1: W }

  const parts = []
  const count = {}
  const add = (type, fields) => {
    count[type] = (count[type] ?? 0) + 1
    parts.push({ id: `${type}-${count[type]}`, type, ...fields })
  }

  add('panel', { x: a, h: top - t, ...board })
  add('panel', { x: b, h: top - t, ...board })

  // Shelves in both towers, from the floor up, for as long as one fits under the top shelf.
  // The first tower starts above its drawer stack when it has one.
  for (let y = s.shelfPitch; y <= top - s.shelfPitch; y += s.shelfPitch) {
    if (!options.drawers || y >= s.stackTop) add('shelf', { ...first, y, ...board, contents: 'folded' })
    add('shelf', { ...second, y, ...board, contents: 'folded' })
  }
  add('shelf', { x0: 0, x1: W, y: top, ...board, contents: 'bins' })

  add('rod', { x0: 0, x1: a, y: Math.min(s.longRod, top - s.rodDrop), z: s.rodZ, contents: 'mixed' })

  if (options.drawers) {
    add('kick', { ...first, h: s.kickH, z: s.kickZ })
    // The drawers share the space between the kick and the shelf above. Units left over
    // after an even split go to the lowest drawers, one each.
    const space = s.stackTop - t - s.kickH
    const even = Math.floor(space / settings.drawerCount)
    const extra = space - even * settings.drawerCount
    let y0 = s.kickH
    for (let k = 0; k < settings.drawerCount; k++) {
      const h = even + (k < extra ? 1 : 0)
      add('drawer', { ...first, y0, h, ...board, contents: 'folded' })
      y0 += h
    }
  }

  return { parts, reason: null }
}

function refuse(reason) {
  return { parts: [], reason }
}
