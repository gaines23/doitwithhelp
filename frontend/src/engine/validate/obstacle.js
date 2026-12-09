import { boxesOverlap } from '../geometry/boxes.js'
import { obstacleBox } from '../geometry/obstacles.js'
import { name, obstacleName, problem } from './problem.js'

// A part fills space that something marked in the zone needs, such as an outlet or a
// soffit. A part that only touches an obstacle is fine. One problem for each part and
// obstacle, with the obstacle's id beside the part's.
export function obstacleProblems(items, obstacles, zone) {
  const marked = obstacles.map((obstacle) => ({ obstacle, box: obstacleBox(obstacle, zone) }))
  const problems = []
  for (const { part, box } of items) {
    for (const { obstacle, box: keepOut } of marked) {
      if (!boxesOverlap(box, keepOut)) continue
      const message = `A ${name(part)} runs into ${obstacleName(obstacle)}.`
      problems.push(problem('obstacle', 'error', [part], message, { obstacles: [obstacle.id] }))
    }
  }
  return problems
}
