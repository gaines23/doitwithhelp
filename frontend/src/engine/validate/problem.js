// What a part is called in a message.
const NAMES = { panel: 'panel', shelf: 'shelf', rod: 'rod', drawer: 'drawer', divider: 'divider', kick: 'toe kick' }
const PLURALS = { ...Object.fromEntries(Object.entries(NAMES).map(([type, name]) => [type, `${name}s`])), shelf: 'shelves' }

export const name = (part) => NAMES[part.type]
export const plural = (part) => PLURALS[part.type]

// One buildability problem: the check that found it, whether it blocks the build ('error')
// or only warns ('warning'), the ids of the parts involved and a plain-language message.
export function problem(check, severity, parts, message) {
  return { check, severity, parts: parts.map((part) => part.id), message }
}
