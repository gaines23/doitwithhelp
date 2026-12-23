// ---------------------------------------------------------------------------
// Studs: guessing where the rest of a wall's studs are from the ones the user found.
// Nothing here checks shape: that is validateZone.
// ---------------------------------------------------------------------------

// The stud spacings offered for a guess, in inches. A spacing is the distance from the
// middle of one stud to the middle of the next.
// TODO(verify): IRC Table R602.3(5) gives 16 in and 24 in as the widest spacing allowed
// when a stud wall is built. That is a limit for new framing, not where the studs in a
// wall are, so a stud placed from one of these is only ever a guess.
export const STUD_SPACINGS = [16, 24]

// A wall length or a spacing the guess can work with: a whole number of 1/32 in above zero.
const isLength = (units) => Number.isSafeInteger(units) && units > 0

// One wall's studs with the guesses made again: every stud the user found ('measured') is
// kept, every old guess is dropped, and new guesses ('estimated') are placed one `spacing`
// apart: going left from the first found stud, and going right from every found stud.
// - `studs` is one wall's list, such as zone.studs.back. `length` is how long that wall
//   is and `spacing` the distance between studs, both in 1/32 in.
// - A guess is placed from 0 to `length`, both ends included. A found stud is kept
//   wherever it is.
// - Going right from a found stud, the guesses stop before the next found stud. A guess
//   that would be closer to that stud than half the spacing is left out: it is taken to
//   be the same stud.
// - Guesses get their ids left to right: "stud-1", "stud-2" and so on, skipping any id a
//   found stud has. So guessing twice gives the same list.
// - Ids are kept apart inside this one list only. When a second wall takes studs, the ids
//   used on the other walls must be passed in too: validateZone wants each stud's id to
//   be the only one in the whole zone.
// Returns the studs in order from the left wall; found studs at the same place keep their
// order. The list is returned as it was given when nothing changes: there is no found
// stud to guess from, the length or spacing can't be used, or the new guesses are the
// ones it already holds. A missing list is returned as an empty one.
export function withGuessedStuds(studs, length, spacing) {
  const list = studs ?? []
  const found = list.filter((stud) => stud.source === 'measured')
  if (found.length === 0 || !isLength(length) || !isLength(spacing)) return list

  // Where the found studs are, left to right.
  const xs = found.map((stud) => stud.x).sort((a, b) => a - b)
  const guesses = []
  // Left of the first found stud, starting from the guess nearest the left wall, so a
  // found stud far past the wall costs no more steps than the wall is long.
  for (let x = xs[0] % spacing; x < xs[0] && x <= length; x += spacing) guesses.push(x)
  xs.forEach((from, i) => {
    const next = xs[i + 1] ?? null
    for (let x = from + spacing; x <= length; x += spacing) {
      if (next !== null && (next - x) * 2 < spacing) break
      guesses.push(x)
    }
  })

  const used = new Set(found.map((stud) => stud.id))
  let n = 0
  const guessed = guesses.map((x) => {
    do {
      n += 1
    } while (used.has(`stud-${n}`))
    return { id: `stud-${n}`, x, source: 'estimated' }
  })
  const next = [...found, ...guessed].sort((a, b) => a.x - b.x)

  // The same studs in the same order: the list as it was given, so the caller can tell
  // that nothing changed.
  const same = next.length === list.length
    && next.every((stud, i) => stud.id === list[i].id && stud.x === list[i].x && stud.source === list[i].source)
  return same ? list : next
}