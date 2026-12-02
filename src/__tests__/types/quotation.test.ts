import { describe, expect, it } from 'vitest'
import {
  APPROVAL_BANDS,
  DISCOUNT_THRESHOLDS,
  PENDING_STATUS_FILTER,
  QUOTATION_STATUS_LABELS,
  approvalBandFor,
  approvalHintFor,
  campaignSummary,
  discountBandColor,
  formatIdrCompact,
  isUnpriced,
  selectionPayloadFrom,
  trackForOwnerRole,
} from '@/types/quotation'
import type { CampaignLine, QuotationStatus, Selection } from '@/types/quotation'

describe('approvalHintFor', () => {
  // The detail page used to pass an empty band, which the pricing card reads as
  // "Standard approval" -- so a quotation waiting on the CEO said standard.
  it.each([
    ['pending_manager', 'standard', 'head_of_sales'],
    ['pending_business_control', 'elevated', 'head_of_business_control'],
    ['pending_ceo', 'executive', 'ceo'],
  ] as const)('reads the band of %s from the status', (status, band, role) => {
    const hint = approvalHintFor({ status, required_approver_name: 'Rina Kusuma' })

    expect(hint).toMatchObject({ band, approver_role: role, approver_name: 'Rina Kusuma', resolvable: true })
  })

  it.each(['draft', 'returned', 'approved'] as const)('has no current approver when %s', status => {
    expect(approvalHintFor({ status, required_approver_name: 'Rina Kusuma' })).toBeNull()
  })
})

describe('isUnpriced', () => {
  it('treats only a draft as unpriced', () => {
    const statuses = Object.keys(QUOTATION_STATUS_LABELS) as QuotationStatus[]

    expect(statuses.filter(isUnpriced)).toEqual(['draft'])
  })
})

describe('PENDING_STATUS_FILTER', () => {
  // It is a filter the server expands, so it must never collide with a real status.
  it('is not itself a quotation status', () => {
    expect(Object.keys(QUOTATION_STATUS_LABELS)).not.toContain(PENDING_STATUS_FILTER)
  })
})

describe('selectionPayloadFrom', () => {
  const stored: Selection = {
    kind: 'placement',
    mode: 'building',
    sales_package_id: 0,
    sales_package_name: '',
    tvc_duration_seconds: 30,
    weeks: 4,
    spots: 360,
    spots_base: 90,
    spots_multiplier: 4,
    gross_price_per_week: 6_400_000,
    gross_price: 25_600_000,
    discount: 20,
    discount_amount: 5_120_000,
    net_price: 20_480_000,
    traffic: 0,
    impressions: 0,
    screen_count: 2,
    items: [
      { building_id: 11, building_name: 'A', building_iris_code: 'X1', building_type: 'Office', citytown: 'Jakarta', unit_price_idr: 3_200_000, traffic: 0, impressions: 0 },
      { building_id: 12, building_name: 'B', building_iris_code: 'X2', building_type: 'Office', citytown: 'Jakarta', unit_price_idr: 3_200_000, traffic: 0, impressions: 0 },
    ],
  }

  // The payload carries what was chosen and never a price: the server prices it. The
  // placement line's own discount is a choice, so it is kept (2026-11-30).
  it('keeps the choice and drops every figure', () => {
    expect(selectionPayloadFrom(stored)).toEqual({
      mode: 'building',
      building_ids: [11, 12],
      sales_package_id: 0,
      tvc_duration_seconds: 30,
      weeks: 4,
      spots: 360,
      spots_base: 90,
      discount: 20,
    })
  })

  // A bonus line is free; the 100% the server stores for it is not sent back.
  it('sends no discount for a bonus line', () => {
    expect(selectionPayloadFrom({ ...stored, kind: 'bonus', discount: 100 })).not.toHaveProperty('discount')
  })

  // A line stored before 2026-11-30 from an older backend carries none: 0%.
  it('reads a missing placement discount as none', () => {
    expect(selectionPayloadFrom({ ...stored, discount: undefined }).discount).toBe(0)
  })

  // A selection priced before 2026-11-15 carries the old 180 base; editing it starts
  // from the base the server would reprice it on.
  it('edits a legacy selection on the inferred base', () => {
    expect(selectionPayloadFrom({ ...stored, spots: 180, spots_base: 180 }).spots_base).toBe(90)
  })
})

describe('campaignSummary', () => {
  const placement: CampaignLine = { kind: 'placement', mode: 'building', package_name: '', building_count: 42, weeks: 4 }

  it('names the placement and its weeks, and says when there is no bonus', () => {
    expect(campaignSummary([placement])).toEqual({ main: '42 buildings · 4 wk', sub: 'No bonus' })
  })

  // Several lines per side (2026-11-27): the first line, how many follow, and the
  // longest placement line's weeks, never a sum.
  it('summarises several lines per side', () => {
    expect(campaignSummary([
      { kind: 'placement', mode: 'package', package_name: 'Paket Lokal', building_count: 0, weeks: 4 },
      { kind: 'placement', mode: 'package', package_name: 'Paket Baru', building_count: 0, weeks: 6 },
      { kind: 'placement', mode: 'building', package_name: '', building_count: 3, weeks: 2 },
      { kind: 'bonus', mode: 'package', package_name: 'Paket Baru', building_count: 0, weeks: 1 },
      { kind: 'bonus', mode: 'building', package_name: '', building_count: 1, weeks: 1 },
    ])).toEqual({ main: 'Package: Paket Lokal + 2 more · 6 wk', sub: '+ bonus Package: Paket Baru + 1 more' })
  })

  it('names a package placement and a building bonus', () => {
    expect(campaignSummary([
      { kind: 'placement', mode: 'package', package_name: 'Jakarta CBD', building_count: 0, weeks: 8 },
      { kind: 'bonus', mode: 'building', package_name: '', building_count: 1, weeks: 2 },
    ])).toEqual({ main: 'Package: Jakarta CBD · 8 wk', sub: '+ bonus 1 building' })
  })

  it('says when nothing is selected', () => {
    expect(campaignSummary([])).toEqual({ main: 'Nothing selected yet', sub: '' })
    expect(campaignSummary(undefined)).toEqual({ main: 'Nothing selected yet', sub: '' })
  })
})

describe('approval bands', () => {
  // The dot in the list, the meter in the wizard and the label on the pricing card
  // all read the same thresholds, so they cannot disagree about a boundary.
  it('colours a discount by the same thresholds the band labels name', () => {
    expect(discountBandColor(DISCOUNT_THRESHOLDS.standard)).toBe(APPROVAL_BANDS.standard.color)
    expect(discountBandColor(DISCOUNT_THRESHOLDS.executive - 0.01)).toBe(APPROVAL_BANDS.elevated.color)
    expect(discountBandColor(DISCOUNT_THRESHOLDS.executive)).toBe(APPROVAL_BANDS.executive.color)
  })

  it('names each band with its range in words', () => {
    expect(APPROVAL_BANDS.standard.range).toBe('up to 65%')
    expect(APPROVAL_BANDS.elevated.range).toBe('above 65% and below 70%')
    expect(APPROVAL_BANDS.executive.range).toBe('70% and above')
  })
})

describe('formatIdrCompact', () => {
  // Intl separates the currency with a no-break space; compare on plain spaces.
  const plain = (value: number) => formatIdrCompact(value).replace(/\s/g, ' ')

  it('shortens millions and billions the Indonesian way', () => {
    expect(plain(420_201_600)).toBe('Rp 420,2 jt')
    expect(plain(1_154_400_000)).toBe('Rp 1,2 M')
  })
})

// Approval tracks (2026-11-15).
describe('approval tracks', () => {
  it('puts only sales owners on the sales track, anyone else (sales admin included) on the executive one', () => {
    expect(trackForOwnerRole('sales')).toBe('sales')
    expect(trackForOwnerRole('sales_admin')).toBe('executive')
    for (const role of ['admin', 'head_of_sales', 'head_of_business_control', 'ceo', 'anything', null, undefined])
      expect(trackForOwnerRole(role)).toBe('executive')
  })

  it('reads a band on its track', () => {
    expect(approvalBandFor({ band: 'standard', approval_track: 'sales' })).toBe(APPROVAL_BANDS.standard)
    expect(approvalBandFor({ band: 'standard', approval_track: 'executive' })?.label).toBe('Business Control approval')
    expect(approvalBandFor({ band: 'elevated', approval_track: 'executive' })?.range).toBe('below 70%')
    expect(approvalBandFor({ band: 'executive', approval_track: 'executive' })).toBe(APPROVAL_BANDS.executive)
    expect(approvalBandFor({ band: 'executive', approval_track: 'executive', auto_approved: true })?.label).toBe('Approved on submit')
    expect(approvalBandFor(null)).toBeNull()
  })

  it('carries the track on a hint built from a pending status', () => {
    const hint = approvalHintFor({ status: 'pending_business_control', required_approver_name: 'April', approval_track: 'executive' })

    expect(hint?.approval_track).toBe('executive')
    expect(approvalBandFor(hint)?.label).toBe('Business Control approval')
  })
})
