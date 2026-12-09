import { READINGS } from '../schema.js'
import { largest, obstaclesOutside } from '../geometry/obstacles.js'
import { obstacleName, problem } from './problem.js'

// Readings of the space that don't agree with each other. Both are warnings about the
// zone, not about a part: a reading to check again, not something that stops the build.
// openingSlack is in stored units.
export function spaceProblems(zone, openingSlack) {
  return [...sumProblems(zone, openingSlack), ...strayProblems(zone)]
}

// The opening and the return wall on each side of it run the full width of the space, so
// the three should add up to the width, give or take the slack. An out-of-square space
// has more than one width, and any sum from its narrowest to its widest reading passes.
// Not checked until the width and all three sizes are in.
function sumProblems(zone, slack) {
  const width = zone.width?.value ?? null
  const sizes = ['left', 'width', 'right'].map((key) => zone.opening?.[key]?.value ?? null)
  if (width === null || sizes.includes(null)) return []

  const readings = READINGS.width.map((key) => zone.width.readings?.[key] ?? null)
  const lo = readings.includes(null) ? width : Math.min(...readings)
  const hi = largest(zone, 'width')
  const sum = sizes[0] + sizes[1] + sizes[2]
  if (sum >= lo - slack && sum <= hi + slack) return []

  const message = "The opening and the two return walls don't add up to the width. Check those readings."
  return [problem('zone', 'warning', [], message)]
}

// An obstacle marked past a wall, the ceiling or the front of the space. One problem for
// each, with the obstacle's id.
function strayProblems(zone) {
  return obstaclesOutside(zone).map((id) => {
    const what = obstacleName(zone.obstacles.find((obstacle) => obstacle.id === id))
    const message = `${what[0].toUpperCase()}${what.slice(1)} is outside the space. Check where it is.`
    return problem('zone', 'warning', [], message, { obstacles: [id] })
  })
}
