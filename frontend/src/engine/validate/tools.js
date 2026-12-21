import { TOOL_NAMES, capabilities, drawerGaps } from '../tools/index.js'
import { problem } from './problem.js'

const ANSWERS = ['tools', 'cutting', 'experience']

// Drawer boxes need more than some tool answers cover. One problem for the whole design,
// naming every drawer, with the reasons that apply.
//
// Always a warning: as an error the editor would refuse to add a drawer. The materials
// and instructions steps leave drawer boxes out by reading capabilities themselves.
//
// Runs only once all three questions have an answer ('unknown' is an answer), so a
// design is not flagged before the user has reached the tool questions.
export function toolProblems(parts, profile) {
  if (!toolsAnswered(profile)) return []

  const drawers = parts.filter((part) => part.type === 'drawer')
  if (drawers.length === 0 || capabilities(profile).drawers) return []
  return [problem('tools', 'warning', drawers, drawerMessage(profile))]
}

// Whether all three tool questions have an answer. 'unknown' is an answer.
export function toolsAnswered(profile) {
  return profile !== null && typeof profile === 'object' && !Array.isArray(profile)
    && ANSWERS.every((key) => key in profile)
}

// "a", "a and b" or "a, b and c".
function listed(words) {
  if (words.length < 2) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

// Why the tool answers do not cover drawer boxes: the lead sentence, then one sentence
// for each thing in the way of drawers.
export function drawerMessage(profile) {
  const gaps = drawerGaps(profile)
  let text = 'Drawer boxes are more than your tool answers cover yet.'
  if (gaps.cutting) {
    text += profile.cutting === 'store'
      ? ' They need parts you cut yourself, and you chose store cuts.'
      : ' They need parts you cut yourself.'
  }
  if (gaps.experience) text += ' They are a big step for a first build.'
  if (gaps.toolSets.length > 0) text += ` They need ${listed(gaps.toolSets[0].map((tool) => TOOL_NAMES[tool]))}.`
  return text
}
