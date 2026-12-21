// The numbered cuts and the leftovers of one sheet, as the editor and the cut list page show
// them. The wording itself is tested in cutText.test.js.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'

import SheetCuts from './SheetCuts.jsx'
import SheetOffcuts from './SheetOffCuts.jsx'
import fixtures from '../../engine/fixtures/sheets.json'

const sheetsOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result.sheets
const [CLOSET] = sheetsOf('ten boards on two sheets')
// A board as big as the sheet: nothing to cut and nothing left.
const [WHOLE] = sheetsOf('a board as wide and as long as the sheet')

afterEach(cleanup)

describe('SheetCuts', () => {
  it('lists the cuts of the sheet in order, one item each', () => {
    render(<SheetCuts sheet={CLOSET} />)
    const items = within(screen.getByRole('list', { name: 'Cuts for sheet 1' })).getAllByRole('listitem')
    expect(items).toHaveLength(9)
    expect(items[0]).toHaveTextContent('Rip the sheet at 14 in: strip A.')
    expect(items[4]).toHaveTextContent('Crosscut strip A at 83 1/4 in: Panel 1.')
  })

  it('shows nothing, not an empty list, for a sheet with no cuts', () => {
    const { container } = render(<SheetCuts sheet={WHOLE} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('SheetOffcuts', () => {
  it('lists what is left of the sheet on one line', () => {
    render(<SheetOffcuts sheet={CLOSET} />)
    expect(screen.getByText(/^Left over:/)).toHaveTextContent('Left over: 2 x 96 in, 14 x 12 5/8 in, 14 x 12 5/8 in, 14 x 2 in, 3 1/2 x 77 1/8 in')
  })

  it('shows nothing for a sheet with nothing left', () => {
    const { container } = render(<SheetOffcuts sheet={WHOLE} />)
    expect(container).toBeEmptyDOMElement()
  })
})
