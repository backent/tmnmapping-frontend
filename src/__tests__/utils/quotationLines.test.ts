import { describe, expect, it } from 'vitest'
import {
  MAX_LINES_PER_SIDE,
  describeDiscounts,
  describeLines,
  describeSelection,
  discountNumber,
  emptyLineIndex,
  formatPercent,
  lineDiscountError,
  lineKey,
  lineName,
  linePayload,
  linesOf,
  longestWeeks,
  newLine,
  sidePayload,
  storedSide,
} from '@/utils/quotationLines'
import type { Selection, SelectionPayload } from '@/types/quotation'

// Several lines per side (2026-11-27).

const pkg = (id: number, weeks = 4): SelectionPayload => ({
  mode: 'package', sales_package_id: id, tvc_duration_seconds: 15, weeks, spots: 90, spots_base: 90,
})

const stored = (over: Partial<Selection>): Selection => ({
  kind: 'placement',
  position: 0,
  mode: 'package',
  sales_package_id: 1,
  sales_package_name: 'Paket Lokal',
  tvc_duration_seconds: 15,
  weeks: 4,
  spots: 90,
  spots_base: 90,
  spots_multiplier: 1,
  gross_price_per_week: 25_000_000,
  gross_price: 100_000_000,
  traffic: 0,
  impressions: 0,
  screen_count: 3,
  items: [],
  ...over,
})

describe('newLine', () => {
  it('starts an empty building line at the base campaign unit', () => {
    expect(newLine()).toEqual({
      mode: 'building', building_ids: [], tvc_duration_seconds: 15, weeks: 4, spots: 90, spots_base: 90, discount: 0,
    })
  })

  it('repeats the mode, campaign values and discount of the line the seller was on, but not its choice', () => {
    const from: SelectionPayload = { ...pkg(7, 6), tvc_duration_seconds: 30, spots: 120, spots_base: 60, discount: 35 }

    expect(newLine(from)).toEqual({
      mode: 'package', tvc_duration_seconds: 30, weeks: 6, spots: 120, spots_base: 60, discount: 35,
    })
  })
})

describe('linePayload and sidePayload', () => {
  it('drops the field the other mode uses', () => {
    expect(linePayload({ ...pkg(3), building_ids: [1, 2] })?.building_ids).toBeUndefined()
    expect(linePayload({ ...newLine(), building_ids: [5], sales_package_id: 3 })?.sales_package_id).toBeUndefined()
  })

  it('treats a line with nothing chosen as no line', () => {
    expect(linePayload(newLine())).toBeNull()
    expect(linePayload({ ...pkg(0) })).toBeNull()
  })

  it('coerces an emptied campaign field so the server can decode it', () => {
    expect(linePayload({ ...pkg(1), weeks: '' as any })?.weeks).toBe(0)
  })

  // Every line sends its own discount (2026-11-30); an emptied field is 0, not "".
  it('sends the line discount as a number', () => {
    expect(linePayload({ ...pkg(1), discount: 42.5 })?.discount).toBe(42.5)
    expect(linePayload({ ...pkg(1), discount: '' as any })?.discount).toBe(0)
    expect(linePayload(pkg(1))?.discount).toBe(0)
  })

  it('sends every chosen line in order and leaves the empty ones out', () => {
    expect(sidePayload([pkg(1), newLine(), pkg(2, 2)]).map(l => [l.sales_package_id, l.weeks]))
      .toEqual([[1, 4], [2, 2]])
    expect(sidePayload([newLine()])).toEqual([])
  })

  it('finds the first line that still needs a choice', () => {
    expect(emptyLineIndex([pkg(1), newLine(), newLine()])).toBe(1)
    expect(emptyLineIndex([pkg(1), pkg(2)])).toBe(-1)
  })
})

describe('lineName', () => {
  it('names the side alone when it has one line, and numbers lines when it has several', () => {
    expect(lineName('placement', 0, 1)).toBe('Placement')
    expect(lineName('bonus', 1, 3)).toBe('Bonus line 2')
  })
})

describe('linesOf and storedSide', () => {
  const selections = [
    stored({ kind: 'bonus', position: 0, sales_package_id: 9 }),
    stored({ kind: 'placement', position: 1, sales_package_id: 2, weeks: 2 }),
    stored({ kind: 'placement', position: 0, sales_package_id: 1 }),
  ]

  it('keeps one side, in position order', () => {
    expect(linesOf(selections, 'placement').map(s => s.sales_package_id)).toEqual([1, 2])
    expect(linesOf(selections, 'bonus').map(s => s.sales_package_id)).toEqual([9])
    expect(linesOf(undefined, 'bonus')).toEqual([])
  })

  it('reads an older backend with no position as one line per side', () => {
    expect(linesOf([{ ...stored({}), position: undefined }], 'placement')).toHaveLength(1)
  })

  it('turns a stored side back into what the form edits', () => {
    expect(storedSide(selections, 'placement').map(l => [l.sales_package_id, l.weeks])).toEqual([[1, 4], [2, 2]])
  })
})

describe('describeSelection and describeLines', () => {
  const lokal = stored({})
  const baru = stored({ sales_package_name: 'Paket Baru' })
  const buildings = stored({ mode: 'building', sales_package_name: '', items: [{} as any, {} as any, {} as any] })

  it('names a package, or counts buildings', () => {
    expect(describeSelection(lokal)).toBe('Paket Lokal')
    expect(describeSelection(buildings)).toBe('3 buildings')
    expect(describeSelection(stored({ mode: 'building', items: [{} as any] }))).toBe('1 building')
    expect(describeSelection(stored({ sales_package_name: '' }))).toBe('Unnamed package')
  })

  it('names one or two lines in full and shortens more', () => {
    expect(describeLines([])).toBe('')
    expect(describeLines([lokal])).toBe('Paket Lokal')
    expect(describeLines([lokal, baru])).toBe('Paket Lokal + Paket Baru')
    expect(describeLines([lokal, baru, buildings])).toBe('Paket Lokal + 2 more')
  })
})

describe('longestWeeks', () => {
  it('is the longest line, since the lines run alongside each other', () => {
    expect(longestWeeks([{ weeks: 4 }, { weeks: 6 }, { weeks: 2 }])).toBe(6)
    expect(longestWeeks([])).toBe(0)
  })
})

describe('lineKey', () => {
  it('stays unique across both sides', () => {
    expect(lineKey({ kind: 'placement', position: 0 }, 5)).not.toBe(lineKey({ kind: 'bonus', position: 0 }, 6))
    expect(lineKey({ kind: 'placement' }, 2)).toBe('placement-2')
  })
})

it('matches the server cap', () => {
  expect(MAX_LINES_PER_SIDE).toBe(20)
})

// A discount on every Placement line (2026-11-30).
describe('line discounts', () => {
  it('reads a discount the server would take', () => {
    expect(lineDiscountError(0)).toBe('')
    expect(lineDiscountError(100)).toBe('')
    expect(lineDiscountError(12.5)).toBe('')
    expect(lineDiscountError('')).not.toBe('')
    expect(lineDiscountError(-1)).not.toBe('')
    expect(lineDiscountError(100.01)).not.toBe('')
    expect(lineDiscountError(undefined)).not.toBe('')
  })

  it('turns an emptied field into 0', () => {
    expect(discountNumber('')).toBe(0)
    expect(discountNumber(undefined)).toBe(0)
    expect(discountNumber('20')).toBe(20)
  })

  it('prints a percentage without trailing zeros', () => {
    expect(formatPercent(20)).toBe('20%')
    expect(formatPercent(82.857142)).toBe('82.86%')
  })

  it('names one shared discount, or the range when the lines differ', () => {
    expect(describeDiscounts([stored({ discount: 20 }), stored({ discount: 20 })])).toBe('20%')
    expect(describeDiscounts([stored({ discount: 80 }), stored({ discount: 20 })])).toBe('20–80%')
    expect(describeDiscounts([stored({})])).toBe('')
  })
})
