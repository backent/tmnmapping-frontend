import { describe, expect, it } from 'vitest'
import { PACKAGE_COLUMN_HEAD, firstColumnHead, firstColumnLines } from '@/utils/quotationDocumentLines'

const buildings = (...types: string[]) => types.map((type, i) => ({ building_id: i + 1, building_type: type })) as any

describe('firstColumnHead', () => {
  it('heads a package selection "Package Name", placement or bonus alike', () => {
    expect(firstColumnHead('placement', [{ mode: 'package' }])).toBe(PACKAGE_COLUMN_HEAD)
    expect(firstColumnHead('bonus', [{ mode: 'package' }])).toBe('Package Name')
  })

  it('keeps Placement and Bonus for a building selection', () => {
    expect(firstColumnHead('placement', [{ mode: 'building' }])).toBe('Placement')
    expect(firstColumnHead('bonus', [{ mode: 'building' }])).toBe('Bonus')
  })

  // Several lines per side (2026-11-27).
  it('heads a side of several packages "Package Name"', () => {
    expect(firstColumnHead('placement', [{ mode: 'package' }, { mode: 'package' }])).toBe(PACKAGE_COLUMN_HEAD)
  })

  it('keeps the side\'s name when packages and buildings are mixed', () => {
    expect(firstColumnHead('placement', [{ mode: 'package' }, { mode: 'building' }])).toBe('Placement')
    expect(firstColumnHead('bonus', [{ mode: 'building' }, { mode: 'package' }])).toBe('Bonus')
  })

  it('falls back to the kind when nothing is selected', () => {
    expect(firstColumnHead('bonus')).toBe('Bonus')
  })
})

describe('firstColumnLines', () => {
  it('names the selected package under the header', () => {
    expect(firstColumnLines({ mode: 'package', sales_package_name: 'Paket Lokal', items: [] }))
      .toEqual(['Paket Lokal'])
  })

  it('never leaves a package cell blank', () => {
    expect(firstColumnLines({ mode: 'package', sales_package_name: '', items: [] }))
      .toEqual(['Unnamed package'])
  })

  it('counts buildings and lists their types for a building selection', () => {
    expect(firstColumnLines({ mode: 'building', sales_package_name: '', items: buildings('Apartment', 'Office', 'Apartment') }))
      .toEqual(['3 buildings', 'Apartment, Office'])
  })

  it('shortens more than two types', () => {
    expect(firstColumnLines({ mode: 'building', sales_package_name: '', items: buildings('A', 'B', 'C', 'D') }))
      .toEqual(['4 buildings', 'A, B +2'])
  })

  it('says "1 building" and drops an empty type line', () => {
    expect(firstColumnLines({ mode: 'building', sales_package_name: '', items: buildings('') }))
      .toEqual(['1 building'])
  })

  it('is empty when nothing is selected', () => {
    expect(firstColumnLines(undefined)).toEqual([])
  })
})
