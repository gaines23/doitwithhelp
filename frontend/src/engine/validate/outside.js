import { name, problem } from './problem.js'

// A part reaches past a side of the zone. One problem for each side it passes.
// Obstacle keep-out areas are not checked yet: their shape is defined with the
// Check and measure step.
export function outsideProblems(items, zone) {
  const problems = []
  for (const { part, box } of items) {
    const sides = [
      [box.x0 < 0, 'goes past the left wall'],
      [box.x1 > zone.W, 'goes past the right wall'],
      [box.y0 < 0, 'goes below the floor'],
      [box.y1 > zone.H, 'goes above the ceiling'],
      [box.z0 < 0, 'goes past the back wall'],
      [box.z1 > zone.D, 'sticks out past the front of the space'],
    ]
    for (const [past, what] of sides) {
      if (past) problems.push(problem('outside', 'error', [part], `A ${name(part)} ${what}.`))
    }
  }
  return problems
}
