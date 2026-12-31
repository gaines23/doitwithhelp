// fitWithin: the size a photo is shrunk to before upload. shrinkPhoto itself needs a real
// browser (a canvas), so it has no test here.
import { describe, it, expect } from 'vitest'

import { PHOTO_MAX_SIDE, fitWithin } from './photoFile'

describe('fitWithin', () => {
  it('shrinks a wide photo so its width is the limit, and keeps its shape', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2048, height: 1536 })
  })

  it('shrinks a tall photo so its height is the limit', () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1536, height: 2048 })
  })

  it('leaves a photo alone when it is already small enough', () => {
    expect(fitWithin(1600, 1200)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(PHOTO_MAX_SIDE, 10)).toEqual({ width: PHOTO_MAX_SIDE, height: 10 })
  })

  it('gives whole pixels, and at least one on the short side', () => {
    expect(fitWithin(4031, 3023)).toEqual({ width: 2048, height: 1536 })
    expect(fitWithin(10000, 2)).toEqual({ width: 2048, height: 1 })
  })

  it('takes another limit when given one', () => {
    expect(fitWithin(1000, 500, 100)).toEqual({ width: 100, height: 50 })
  })
})