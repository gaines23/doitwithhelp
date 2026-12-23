import { UNITS_PER_INCH, toUnits, validateParts } from '../schema.js'
import { box, boxesOverlap } from '../geometry/boxes.js'
import { obstacleBox } from '../geometry/obstacles.js'
import { sections } from '../geometry/sections.jsx'
import { CHECK_DEFAULTS } from '../validate/index.js'
import { obstacleName } from '../validate/problem.js'
import { partLabel } from '../materials/boards.js'

// Starting values, in inches. The board thickness and rod radius are the buildability
// check's, so the two agree on what fills what space. The four for the rail and its screws
// are the owner's choice of 2026-12-23, taken from published guidance found by a web
// search. The pages were not read in full, and almost all of them are about hanging wall
// cabinets, which carry weight: here the panels carry the weight and the rail only keeps
// the unit from tipping. So each is a starting value, not a structural rule. Until all
// four have a value no screw is counted, and a rail has no width until railW has one.
export const MOUNT_DEFAULTS = {
  boardT: CHECK_DEFAULTS.boardT,
  rodR: CHECK_DEFAULTS.rodR,
  // How wide the rail is cut from the sheet. TODO(verify): weakly sourced. Trade forums
  // (WOODWEB, Fine Homebuilding) give 3 in and This Old House's closet built-ins article
  // "approximately 4 inches"; 3 1/2 in is the real width of a 1x4 board.
  railW: 3.5,
  // What the shopping list calls the screw, as text. TODO(verify): the size the cabinet
  // install guides of Homecrest, American Woodmark, Hampton Bay and Lowe's give for
  // fixing to a stud, with at least 1 in in the stud. Through a 3/4 in rail and 1/2 in
  // drywall a 2 1/2 in screw leaves 1 1/4 in.
  screw: '#10 x 2 1/2 in washer-head wood screw',
  // Screws at each stud a rail crosses. TODO(verify): American Woodmark's guide, and the
  // Container Store's Elfa guide ("a minimum of 1" for each rail at a stud).
  screwsPerStud: 1,
  // The nearest a screw may be to an end of a rail. TODO(verify): 1 in with a pilot hole
  // (Family Handyman, Bob Vila); the USDA Wood Handbook asks for no less than the board's
  // thickness, 3/4 in here.
  screwEnd: 1,
}

// The settings for the rail and its screws, in the order a note names them. A caller can
// still unset one (null), and then it is named as not chosen.
const TO_CHOOSE = ['railW', 'screw', 'screwsPerStud', 'screwEnd']

/**
 * How the unit is fixed to the back wall so it cannot tip. The panels stand on the floor
 * and carry the weight. A rail, a strip of board, goes at the back of a section, under the
 * shelf that lies on the panels across its top, and is screwed into every stud the user
 * has found behind it. Nothing here is stored: it is worked out from the design each time.
 * Resolves to { ready, rails, fixings, screws, notes }.
 *
 * - ready: false until the space has all three sizes and every part can be read. Then the
 *   lists are empty and screws is null. It gives no reason: the cut list's blockers name
 *   the same two cases. A design that is only estimated, or that has buildability errors,
 *   is still ready here, so rails reach a list only through a cut list that is itself ready.
 * - rails: one for each section with a shelf lying on the panels across its top, left to
 *   right: { id, x0, x1, y, under, length, width, thickness, studs, guessed, near, inWay }.
 *     x0, x1     the faces of the panels (or the side walls) the rail fits between
 *     y          its top edge: the underside of the shelf it sits under
 *     under      the ids of the shelves at that height that reach over the section, left
 *                to right: one shelf, or the halves of a split one
 *     width      from the railW setting, or null while that is not chosen
 *     studs      the ids of the found studs that take a screw, left to right
 *     guessed    the ids of the guessed studs behind it: none of them takes a screw
 *     near       the ids of the found studs nearer an end than the screwEnd setting
 *                allows: none of them takes a screw. Empty while screwEnd is not chosen.
 *     inWay      { parts, obstacles }: the ids of what is in the space the rail needs.
 *                Empty while the rail has no width.
 * - fixings: one for each stud in a rail's `studs`, in rail order then left to right:
 *   { id, rail, stud, x, y, screws }. x is the stud's middle. y is the middle of the
 *   rail's width, where the fixing is marked (not where each screw goes), or null while
 *   the rail has no width. screws is the screwsPerStud setting, or null.
 * - screws: what to buy for the wall, { name, count }, or null until all four settings
 *   are chosen. It covers the screws into the studs only: the ones that join a rail to
 *   the panels are joints, for the instructions.
 * - notes: what the user should know, as { what, message } with one more field each:
 *     'settings'  names: the settings not chosen yet, and choose: the same in words. The
 *                 user cannot choose them, so the message does not ask them to.
 *     'no_shelf'  sections: [{ x0, x1 }], the sections with no shelf lying on the panels
 *     'studs'     no stud at all is marked as found on the back wall
 *     'no_stud'   rails: the ids of the rails with no stud that takes a screw
 *     'in_way'    rails: the ids of the rails with something in their way. The message
 *                 names each rail and what is in its way: parts by the names the
 *                 editor gives them, obstacles by their kind.
 *   A note never stops anything: a stud that is not marked is something to do, not an error.
 *
 * Where a rail goes. A section gets a rail when a shelf standing against the back wall
 * covers it from side to side, and each side of the section is a side wall or a panel,
 * also against the back wall, whose top is that shelf's underside. So the rail meets the
 * panels it keeps from tipping. A top shelf lifted off the panels, a tower's own shelves
 * and a shelf over a panel that is too short get no rail. A side at a side wall needs no
 * panel, as in a design saved before panels stood at the walls.
 * Not checked: how short a rail may be, and whether it fits above the floor. Under a shelf
 * lower than the rail is wide, the space it needs reaches below the floor.
 *
 * Which studs. Only a stud the user found takes a screw, and only when its middle is
 * between the rail's ends. Two found studs at the same place count as one.
 *
 * `design` holds zone and parts, as stored, and the zone must have passed validateZone.
 * `settings` are laid over MOUNT_DEFAULTS, so a caller may pass only what it changes.
 * Lengths are in stored units. Async because mount/ is on the engine's cold path, like
 * materials/.
 */
export async function wallMount(design, settings = MOUNT_DEFAULTS) {
  const W = design?.zone?.width?.value
  const H = design?.zone?.height?.value
  const D = design?.zone?.depth?.value
  const sized = W > 0 && H > 0 && D > 0
  if (!sized || validateParts(design?.parts).length > 0) return { ready: false, rails: [], fixings: [], screws: null, notes: [] }

  // A setting given as undefined is one not given: it does not wipe out the starting value.
  const given = Object.entries(settings ?? {}).filter(([, value]) => value !== undefined)
  const all = { ...MOUNT_DEFAULTS, ...Object.fromEntries(given) }
  const t = toUnits(all.boardT)
  const s = { boardT: t, rodR: toUnits(all.rodR) }
  const railW = lengthOf(all.railW)
  const screwEnd = lengthOf(all.screwEnd)
  const perStud = countOf(all.screwsPerStud)
  const screw = typeof all.screw === 'string' && all.screw.trim() !== '' ? all.screw.trim() : null

  const marked = (design.zone.studs?.back ?? []).toSorted((a, b) => a.x - b.x)
  // The found studs, left to right, one for each place.
  const found = marked.filter((stud, i) => stud.source === 'measured'
    && !marked.slice(0, i).some((other) => other.source === 'measured' && other.x === stud.x))
  const guessed = marked.filter((stud) => stud.source !== 'measured')
  const obstacles = (design.zone.obstacles ?? []).map((o) => ({ id: o.id, box: obstacleBox(o, { W, H, D }) }))
  const boxes = design.parts.map((part) => ({ id: part.id, box: box(part, s) })).filter((item) => item.box)

  const rails = []
  const fixings = []
  const bare = []   // the sections with no shelf lying on the panels across the top
  for (const section of sections(design.parts, W, t)) {
    const top = shelfOnPanels(design.parts, section, W, t)
    if (!top) { bare.push({ x0: section.x0, x1: section.x1 }); continue }

    const y = top.y - t
    const inside = (stud) => section.x0 < stud.x && stud.x < section.x1
    const tooNear = (stud) => screwEnd !== null && (stud.x - section.x0 < screwEnd || section.x1 - stud.x < screwEnd)
    const takes = found.filter((stud) => inside(stud) && !tooNear(stud))
    const space = railW === null ? null : { x0: section.x0, x1: section.x1, y0: y - railW, y1: y, z0: 0, z1: t }
    const hit = (items) => (space ? items.filter((item) => boxesOverlap(item.box, space)).map((item) => item.id) : [])
    const rail = {
      id: `rail-${rails.length + 1}`,
      x0: section.x0,
      x1: section.x1,
      y,
      under: top.ids,
      length: section.x1 - section.x0,
      width: railW,
      thickness: t,
      studs: takes.map((stud) => stud.id),
      guessed: guessed.filter(inside).map((stud) => stud.id),
      near: found.filter((stud) => inside(stud) && tooNear(stud)).map((stud) => stud.id),
      inWay: { parts: hit(boxes), obstacles: hit(obstacles) },
    }
    rails.push(rail)
    for (const stud of takes) {
      fixings.push({
        id: `fixing-${fixings.length + 1}`,
        rail: rail.id,
        stud: stud.id,
        x: stud.x,
        y: railW === null ? null : y - Math.floor(railW / 2),
        screws: perStud,
      })
    }
  }

  const unset = TO_CHOOSE.filter((name) => ({ railW, screw, screwsPerStud: perStud, screwEnd })[name] === null)
  const screws = unset.length === 0 ? { name: screw, count: fixings.length * perStud } : null
  // What is in a rail's way, in words: the parts by their labels, then the obstacles by
  // their kind. A name is said once, however many things carry it.
  const partsById = new Map(design.parts.map((part) => [part.id, part]))
  const obstaclesById = new Map((design.zone.obstacles ?? []).map((obstacle) => [obstacle.id, obstacle]))
  const inWayNames = (rail) => [...new Set([
    ...rail.inWay.parts.map((id) => partLabel(partsById.get(id))),
    ...rail.inWay.obstacles.map((id) => obstacleName(obstaclesById.get(id))),
  ])]
  return { ready: true, rails, fixings, screws, notes: notesOf(unset, rails, bare, found, inWayNames) }
}

// A length setting in stored units: a whole number of 1/32 in above zero, or null when it
// is not chosen or is not such a number. Nothing is rounded: a rail is not cut at a guess.
function lengthOf(inches) {
  if (typeof inches !== 'number') return null
  const units = inches * UNITS_PER_INCH
  return Number.isInteger(units) && units > 0 ? units : null
}

// A count setting: a whole number above zero, or null.
function countOf(count) {
  return Number.isInteger(count) && count > 0 ? count : null
}

// The shelf that lies on the panels across the top of a section: the highest shelf,
// standing against the back wall, that covers the section from side to side and whose
// underside is the top of the panel at each side. A side at a side wall needs no panel.
// Shelves at one height that meet or overlap count as one, so a split shelf does.
// Returns { y, ids }, or null when there is none.
function shelfOnPanels(parts, section, W, t) {
  const shelves = parts.filter((part) => part.type === 'shelf' && part.z === 0)
  const panels = parts.filter((part) => part.type === 'panel' && part.z === 0)
  // Whether a side of the section is held at this height: by a side wall, or by a panel
  // standing at that face whose top is at it.
  const held = (atWall, atFace, top) => atWall || panels.some((panel) => atFace(panel) && panel.h === top)

  const heights = [...new Set(shelves.map((shelf) => shelf.y))].sort((a, b) => b - a)
  for (const y of heights) {
    // The shelves at this height that reach over the section, left to right.
    const row = shelves
      .filter((shelf) => shelf.y === y && shelf.x0 < section.x1 && section.x0 < shelf.x1)
      .sort((a, b) => a.x0 - b.x0)
    if (row.length === 0 || row[0].x0 > section.x0) continue
    let reach = row[0].x1
    for (const shelf of row.slice(1)) {
      if (shelf.x0 > reach) break   // a gap: the shelves do not meet
      reach = Math.max(reach, shelf.x1)
    }
    if (reach < section.x1) continue

    const left = held(section.x0 === 0, (panel) => panel.x + t === section.x0, y - t)
    const right = held(section.x1 === W, (panel) => panel.x === section.x1, y - t)
    if (left && right) return { y, ids: row.map((shelf) => shelf.id) }
  }
  return null
}

const SETTING_NAMES = {
  railW: 'the width of the rail',
  screw: 'the screw',
  screwsPerStud: 'the number of screws at each stud',
  screwEnd: 'how near the end of a rail a screw may go',
}

// "a", "a and b" or "a, b and c".
function listed(words) {
  if (words.length < 2) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`)

// What is in one rail's way, as a sentence: "The outlet is in the way of Rail 1." `names`
// are what is in the way, as the reader knows them. The rail's number is its place from
// the left wall, the number in its id.
export function inWaySentence(rail, names) {
  const what = listed(names)
  return `${what[0].toUpperCase()}${what.slice(1)} ${names.length === 1 ? 'is' : 'are'} in the way of Rail ${rail.id.slice('rail-'.length)}.`
}

function notesOf(unset, rails, bare, found, inWayNames) {
  const notes = []

  if (unset.length > 0) {
    // The user cannot choose these, so the message says only what is missing from the lists.
    // `names` and `choose` are for the owner's screens and tests.
    const choose = `Still to choose: ${listed(unset.map((name) => SETTING_NAMES[name]))}.`
    // A rail with a width is a row of the cut list, and the sheets to buy count it. Then
    // only its wall screws are missing.
    const message = unset.includes('railW')
      ? 'The rails and their wall screws are not in the cut list or the shopping list yet.'
      : 'The wall screws for the rails are not in the shopping list yet.'
    notes.push({ what: 'settings', names: unset, choose, message })
  }

  if (bare.length > 0) {
    const message = `${count(bare.length, 'section has', 'sections have')} no shelf lying on the panels across the top, so no rail goes there.`
    notes.push({ what: 'no_shelf', sections: bare, message })
  }

  if (rails.length > 0 && found.length === 0) {
    notes.push({ what: 'studs', message: 'No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.' })
  } else {
    const loose = rails.filter((rail) => rail.studs.length === 0).map((rail) => rail.id)
    if (loose.length > 0) {
      const message = `${count(loose.length, 'rail has', 'rails have')} no found stud a screw can go into.`
      notes.push({ what: 'no_stud', rails: loose, message })
    }
  }

  const crowded = rails.filter((rail) => rail.inWay.parts.length + rail.inWay.obstacles.length > 0).map((rail) => rail.id)
  if (crowded.length > 0) {
    const sentences = rails.filter((rail) => crowded.includes(rail.id)).map((rail) => inWaySentence(rail, inWayNames(rail)))
    notes.push({ what: 'in_way', rails: crowded, message: sentences.join(' ') })
  }
  return notes
}
