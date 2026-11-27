import { describe, expect, it } from 'vitest'
import { industryOptions, isDuplicateIndustryName, normalizeIndustryName } from '@/utils/industryOptions'
import type { Industry } from '@/types/advertiser'

// The industry list (2026-11-27).

const industry = (id: number, name: string, status: Industry['status'] = 'active'): Industry => ({
  id, name, status, customer_count: 0, created_at: '', updated_at: '',
})

const list = [
  industry(1, 'Retail'),
  industry(2, 'Banking'),
  industry(3, 'Tobacco', 'inactive'),
  industry(4, 'Food & Beverage'),
]

describe('industryOptions', () => {
  it('offers the active industries by name', () => {
    expect(industryOptions(list)).toEqual([
      { title: 'Banking', value: 2 },
      { title: 'Food & Beverage', value: 4 },
      { title: 'Retail', value: 1 },
    ])
  })

  it('keeps an inactive industry for the customer that already has it, labelled', () => {
    expect(industryOptions(list, 3)).toContainEqual({ title: 'Tobacco (inactive)', value: 3 })
    expect(industryOptions(list, 1).map(o => o.value)).not.toContain(3)
  })

  it('is empty when nothing is loaded', () => {
    expect(industryOptions([], null)).toEqual([])
  })
})

describe('normalizeIndustryName', () => {
  it('trims and collapses inner spaces, keeping case', () => {
    expect(normalizeIndustryName('  Food   &  Beverage ')).toBe('Food & Beverage')
    expect(normalizeIndustryName('   ')).toBe('')
  })
})

describe('isDuplicateIndustryName', () => {
  it('finds a name already on the list in any case and spacing', () => {
    expect(isDuplicateIndustryName(list, ' food  &  BEVERAGE ')).toBe(true)
    expect(isDuplicateIndustryName(list, 'Telco')).toBe(false)
    expect(isDuplicateIndustryName(list, '  ')).toBe(false)
  })

  it('lets an industry keep or re-case its own name', () => {
    expect(isDuplicateIndustryName(list, 'retail', 1)).toBe(false)
    expect(isDuplicateIndustryName(list, 'retail', 2)).toBe(true)
  })
})
