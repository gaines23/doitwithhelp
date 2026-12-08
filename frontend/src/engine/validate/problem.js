// What a part is called in a message.
const NAMES = { panel: 'panel', shelf: 'shelf', rod: 'rod', drawer: 'drawer', divider: 'divider', kick: 'toe kick' }
const PLURALS = { ...Object.fromEntries(Object.entries(NAMES).map(([type, name]) => [type, `${name}s`])), shelf: 'shelves' }

export const name = (part) => NAMES[part.type]
export const plural = (part) => PLURALS[part.type]

// What an obstacle is called in a message, by its kind.
const OBSTACLE_NAMES = {
  outlet: 'the outlet',
  switch: 'the switch',
  vent: 'the vent',
  pipe: 'the pipe',
  access: 'the access panel',
  light: 'the light',
  window: 'the window',
  soffit: 'the soffit',
  other: 'something you marked',
}

// A kind with no name of its own is named like 'other'.
export const obstacleName = (obstacle) => OBSTACLE_NAMES[obstacle.kind] ?? OBSTACLE_NAMES.other

// One buildability problem: the check that found it, whether it blocks the build ('error')
// or only warns ('warning'), the ids of the parts involved and a plain-language message.
// `extra` holds any other fields a check adds, such as the ids of the obstacles involved.
export function problem(check, severity, parts, message, extra) {
  return { check, severity, parts: parts.map((part) => part.id), message, ...extra }
}
