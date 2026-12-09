import { READINGS } from '../schema.js'

// One axis of an obstacle as a span from the near wall. `side` is the wall its two
// numbers were measured from: the near wall, the far wall, or 'both' for wall to wall.
function span(a0, a1, side, far, size) {
  if (side === 'both') return [0, size]
  if (side === far) return [size - a1, size - a0]
  return [a0, a1]
}

// The space an obstacle keeps clear, in zone coordinates: { x0, x1, y0, y1, z0, z1 }.
// An obstacle measured from the right wall, the ceiling or the front follows that wall
// when the size of the space changes.
export function obstacleBox(obstacle, { W, H, D }) {
  const from = obstacle.from ?? {}
  const [x0, x1] = span(obstacle.x0, obstacle.x1, from.x, 'right', W)
  const [y0, y1] = span(obstacle.y0, obstacle.y1, from.y, 'ceiling', H)
  const [z0, z1] = span(obstacle.z0, obstacle.z1, from.z, 'front', D)
  return { x0, x1, y0, y1, z0, z1 }
}

// The largest a dimension gets: its largest tape reading when every reading is in,
// otherwise its value. Null when it has no value. A space that is out of square is
// wider in some places than its size, which is the smallest reading.
export function largest(zone, dim) {
  const dimension = zone?.[dim]
  const readings = READINGS[dim].map((key) => dimension?.readings?.[key] ?? null)
  if (readings.every((reading) => reading !== null)) return Math.max(...readings)
  return dimension?.value ?? null
}

// The ids of the obstacles marked past a wall, the ceiling or the front of the space.
// Each is compared with the largest the space gets, so one in the wider part of an
// out-of-square space is not reported. An axis that runs wall to wall can't be outside.
// Empty until the space has all three sizes.
export function obstaclesOutside(zone) {
  const W = largest(zone, 'width')
  const H = largest(zone, 'height')
  const D = largest(zone, 'depth')
  if (W === null || H === null || D === null) return []
  const past = (a1, side, size) => side !== 'both' && a1 > size
  return (zone.obstacles ?? [])
    .filter((o) => past(o.x1, o.from?.x, W) || past(o.y1, o.from?.y, H) || past(o.z1, o.from?.z, D))
    .map((o) => o.id)
}
