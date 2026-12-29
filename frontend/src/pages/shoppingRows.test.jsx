// The rows of the shopping sheet and the PDF's file name. The lines come from the engine's
// own golden cases, so these tests break if the engine's list and the sheet's rows drift apart.
import { describe, it, expect } from 'vitest'
import { STATUS_WORDS, materialRows, pdfName, toolRows } from './shoppingRows'
import { joinery, joineryLines, toolList } from '../engine'
import fixtures from '../engine/fixtures/shopping.json'
import plans from '../engine/fixtures/assembly.json'

const linesOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result.lines
const row = (fields) => ({ spec: null, lengths: null, total_length: null, unverified: false, ...fields })

describe('materialRows', () => {
  it('turns the closet\'s four lines into the four rows of the design', () => {
    expect(materialRows(linesOf('a closet of two panels'))).toMatchObject([
      row({ id: 'sheets-24', qty: 2, unit: 'sheets', name: '3/4 in board, birch', spec: '48 x 96 in each' }),
      row({ id: 'edge_banding-24', qty: '357', unit: 'inches', name: 'Edge banding, birch', spec: 'For 3/4 in board' }),
      row({ id: 'rods', qty: 3, unit: 'rods', name: 'Closet rod, metal, 1 5/16 in across', lengths: [960, 960, 696], total_length: 2616 }),
      row({ id: 'rod_sockets', qty: 6, unit: 'sockets', name: 'Rod sockets', spec: 'For a 1 5/16 in rod, one closed and one open for each rod' }),
    ])
  })

  it('names the color and the rod material the list gives', () => {
    const rows = materialRows(linesOf('the same closet in white with wood rods'))
    expect(rows.map((r) => r.name)).toEqual(['3/4 in board, white', 'Edge banding, white', 'Closet rod, wood, 1 5/16 in across', 'Rod sockets'])
  })

  it('writes one sheet and one rod in the singular', () => {
    const rows = materialRows(linesOf('one rod has two sockets'))
    expect(rows.map((r) => [r.qty, r.unit])).toEqual([[1, 'sheet'], ['30', 'inches'], [1, 'rod'], [2, 'sockets']])
    expect(rows[2]).toMatchObject({ lengths: [960], total_length: 960 })
  })

  it('writes a length of edge banding that is not whole inches as a fraction', () => {
    expect(materialRows(linesOf('a shelf too long for a sheet'))[1]).toMatchObject({ qty: '118 3/4', unit: 'inches' })
  })

  it('gives every golden list rows with an id, a figure, a unit and a name', () => {
    for (const c of fixtures.cases.filter((c) => c.result.ready)) {
      const rows = materialRows(c.result.lines)
      expect(rows.map((r) => r.id), c.name).toEqual(c.result.lines.map((line) => line.id))
      for (const r of rows) {
        expect(Object.keys(r).sort(), c.name).toEqual(['id', 'lengths', 'links', 'name', 'qty', 'spec', 'total_length', 'unit', 'unverified'])
        expect(`${r.qty} ${r.unit} ${r.name} ${r.spec ?? ''}`, c.name).not.toMatch(/undefined|null|NaN/)
        expect(r.unverified, c.name).toBe(false)
      }
    }
  })

  it('gives each row a search link for each store, made of the item\'s words only', () => {
    const rows = materialRows(linesOf('a closet of two panels'))
    expect(rows.map((r) => r.links.map((link) => link.store))).toEqual(Array(4).fill(['Home Depot', "Lowe's"]))
    expect(rows.map((r) => r.links[0].url)).toEqual([
      'https://www.homedepot.com/s/3%2F4%20in%20birch%20board%2048%20x%2096%20in',
      'https://www.homedepot.com/s/birch%20edge%20banding%203%2F4%20in',
      'https://www.homedepot.com/s/closet%20rod%20metal%201%205%2F16%20in',
      'https://www.homedepot.com/s/closet%20rod%20socket%201%205%2F16%20in',
    ])
    expect(rows[0].links[1].url).toBe('https://www.lowes.com/search?searchTerm=3%2F4%20in%20birch%20board%2048%20x%2096%20in')
    // The words follow the finish.
    const white = materialRows(linesOf('the same closet in white with wood rods'))
    expect(decodeURIComponent(white[0].links[0].url)).toBe('https://www.homedepot.com/s/3/4 in white board 48 x 96 in')
    expect(decodeURIComponent(white[2].links[1].url)).toBe('https://www.lowes.com/search?searchTerm=closet rod wood 1 5/16 in')
  })

  it('gives the wall screws a row by their name and count, searched for by the name alone', () => {
    const [screws] = materialRows(linesOf('wall screws the cut list carries')).slice(-1)
    expect(screws).toMatchObject(row({ id: 'wall_screws', qty: 4, unit: 'screws', name: 'a made-up screw', spec: 'To fix the rails to the wall studs' }))
    expect(decodeURIComponent(screws.links[0].url)).toBe('https://www.homedepot.com/s/a made-up screw')
    expect(materialRows([{ id: 'wall_screws', what: 'wall_screws', count: 1, name: 'a made-up screw' }])[0]).toMatchObject({ qty: 1, unit: 'screw' })
  })

  it('gives no rows for no lines', () => {

    expect(materialRows([])).toEqual([])
  })
})

describe('toolRows', () => {
  it('names each tool as the tool questions do, and keeps its status and the order', () => {
    const list = toolList({ tools: ['drill', 'level'], cutting: 'self' })
    expect(toolRows(list)).toEqual([
      { id: 'tape_measure', name: 'Tape measure', status: 'have' },
      { id: 'drill', name: 'Drill', status: 'have' },
      { id: 'level', name: 'Level', status: 'have' },
      { id: 'stud_finder', name: 'Stud finder', status: 'get' },
      { id: 'circular_saw', name: 'Circular saw', status: 'get' },
      { id: 'saw_guide', name: 'Saw guide', status: 'get' },
    ])
  })

  it('has a name for every tool the engine can list, and words for every status', () => {
    for (const cutting of ['self', 'store']) {
      for (const tools of [['drill'], 'unknown']) {
        for (const row of toolRows(toolList({ tools, cutting }))) {
          expect(row.name, row.id).toMatch(/^[A-Z]/)
          expect(STATUS_WORDS[row.status], row.status).toMatch(/\w/)
        }
      }
    }
    expect(toolRows([])).toEqual([])
  })
})

describe('pdfName', () => {

  it('is the design\'s name in lower case with hyphens, then the revision', () => {
    expect(pdfName({ design_name: 'Closet Test', revision: 194 })).toBe('closet-test-shopping-list-rev194.pdf')
  })

  it('turns every run of other characters into one hyphen, and none at the ends', () => {
    expect(pdfName({ design_name: "  Mel's Very Long Closet / Hall #2 ", revision: 7 })).toBe('mel-s-very-long-closet-hall-2-shopping-list-rev7.pdf')
  })

  it('still gives a name when the design\'s name has no letter or digit', () => {
    expect(pdfName({ design_name: ' -- ', revision: 1 })).toBe('design-shopping-list-rev1.pdf')
  })

  it('names the cut list\'s PDF when asked for that kind', () => {
    expect(pdfName({ design_name: 'Closet Test', revision: 194 }, 'cut-list')).toBe('closet-test-cut-list-rev194.pdf')
    expect(pdfName({ design_name: ' -- ', revision: 1 }, 'cut-list')).toBe('design-cut-list-rev1.pdf')
  })
})

describe('the rows of the joinery', () => {
  const SCREW = '1 1/4 in coarse-thread washer-head pocket-hole screw'
  const line = (count) => ({ id: 'pocket_screws', what: 'pocket_screws', count, name: SCREW })

  it('gives the pocket-hole screws a row by their name and count, searched for by the name alone', () => {
    const [screws] = materialRows([line(52)])
    expect(screws).toMatchObject(row({ id: 'pocket_screws', qty: 52, unit: 'screws', name: SCREW, spec: 'To join the boards to each other' }))
    expect(screws.links.map((link) => link.store)).toEqual(['Home Depot', "Lowe's"])
    expect(decodeURIComponent(screws.links[0].url)).toBe(`https://www.homedepot.com/s/${SCREW}`)
    expect(decodeURIComponent(screws.links[1].url)).toBe(`https://www.lowes.com/search?searchTerm=${SCREW}`)
  })

  it('writes one screw in the singular', () => {
    expect(materialRows([line(1)])[0]).toMatchObject({ qty: 1, unit: 'screw' })
    expect(materialRows([line(2)])[0]).toMatchObject({ qty: 2, unit: 'screws' })
  })

  it('makes the row from the line the engine gives for a golden plan', () => {
    const plan = joinery(plans.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result)
    const rows = materialRows(joineryLines(plan))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'pocket_screws', qty: 52, unit: 'screws', name: SCREW })
    expect(Object.keys(rows[0]).sort()).toEqual(['id', 'lengths', 'links', 'name', 'qty', 'spec', 'total_length', 'unit', 'unverified'])
  })

  it('takes its place after the other rows, and leaves them as they are', () => {
    const lines = linesOf('wall screws the cut list carries')
    const rows = materialRows([...lines, line(52)])
    expect(rows.slice(0, -1)).toEqual(materialRows(lines))
    expect(rows.slice(-2).map((r) => [r.id, r.spec])).toEqual([['wall_screws', 'To fix the rails to the wall studs'], ['pocket_screws', 'To join the boards to each other']])
  })

  it('says on the row of the sockets that each rod takes one closed and one open', () => {
    const sockets = materialRows(linesOf('one rod has two sockets')).find((r) => r.id === 'rod_sockets')
    expect(sockets).toMatchObject({ qty: 2, unit: 'sockets', name: 'Rod sockets', spec: 'For a 1 5/16 in rod, one closed and one open for each rod' })
    // It is still searched for by what it is, not by that sentence.
    expect(decodeURIComponent(sockets.links[0].url)).toBe('https://www.homedepot.com/s/closet rod socket 1 5/16 in')
  })
})