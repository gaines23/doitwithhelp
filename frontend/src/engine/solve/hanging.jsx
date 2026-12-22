import { roundHalfUp, toUnits } from '../schema.js'
import { BALANCED_DEFAULTS } from './balanced.jsx'

// The Hanging layout: one panel in the middle and one at each side wall, double hanging on
// the left, full-length hanging on the right and a top shelf across. Very little folded
// storage. The panels at the walls hold the rod ends there, so the rods' weight goes to the
// floor and not into the walls.

// Returns { parts, reason } like balanced(). reason is null when the layout fits; otherwise
// parts is empty and reason is 'zone-incomplete', 'too-low', 'too-shallow' or 'too-narrow'.
// It has no options: there are no drawers in this layout.
export async function hanging(zone, _options = {}, settings = BALANCED_DEFAULTS) {
  const W = zone?.width?.value
  const H = zone?.height?.value
  const D = zone?.depth?.value
  if (!(W > 0 && H > 0 && D > 0)) return refuse('zone-incomplete')

  // Every setting, converted from inches to stored units once.
  const s = Object.fromEntries(Object.entries(settings).map(([key, inches]) => [key, toUnits(inches)]))
  if (H < s.minHeight) return refuse('too-low')
  if (D < s.minDepth) return refuse('too-shallow')

  // The middle panel, centred. Each bay, from its face to the face of the panel at the
  // wall, must still be worth building.
  const t = s.boardT
  const x = roundHalfUp((W - t) / 2)
  if (x - t < s.bayMin || W - x - 2 * t < s.bayMin) return refuse('too-narrow')

  const top = Math.min(s.topMax, H - s.topClear)
  const board = { z: 0, d: s.boardD }

  const parts = []
  const count = {}
  const add = (type, fields) => {
    count[type] = (count[type] ?? 0) + 1
    parts.push({ id: `${type}-${count[type]}`, type, ...fields })
  }

  add('panel', { x, h: top - t, ...board })
  add('panel', { x: 0, h: top - t, ...board })       // at the left wall
  add('panel', { x: W - t, h: top - t, ...board })   // at the right wall
  // The top shelf runs wall to wall and lies on top of all three panels.
  add('shelf', { x0: 0, x1: W, y: top, ...board, contents: 'bins' })

  // Rods, each from a panel's face to a panel's face. Double hanging on the left only
  // while there is room for both rods.
  const underTop = top - s.rodDrop
  const single = Math.min(s.longRod, underTop)
  const rod = { z: s.rodZ, contents: 'mixed' }
  if (underTop >= s.lowerRod + s.doubleGap) {
    add('rod', { x0: t, x1: x, y: underTop, ...rod })
    add('rod', { x0: t, x1: x, y: s.lowerRod, ...rod })
  } else {
    add('rod', { x0: t, x1: x, y: single, ...rod })
  }
  add('rod', { x0: x + t, x1: W - t, y: single, ...rod })
  return { parts, reason: null }
}

function refuse(reason) {
  return { parts: [], reason }
}