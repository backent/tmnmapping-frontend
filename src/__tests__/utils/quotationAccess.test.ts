import { describe, expect, it } from 'vitest'
import {
  canDeleteQuotation,
  canEditQuotation,
  canManageQuotation,
  listQueryFor,
  listViews,
} from '@/utils/quotationAccess'

const owner = 7
const proxy = 9
const other = 11

const quotation = (over: Record<string, unknown> = {}) => ({
  sales_user_id: owner,
  created_by_user_id: proxy,
  is_editable: true,
  status: 'draft' as const,
  ...over,
})

describe('canManageQuotation', () => {
  it('lets the owner act', () => {
    expect(canManageQuotation(quotation(), { userId: owner, isQuotationAdmin: false })).toBe(true)
  })

  it('lets whoever entered it on the owner\'s behalf act', () => {
    expect(canManageQuotation(quotation(), { userId: proxy, isQuotationAdmin: false })).toBe(true)
  })

  it('lets a quotation admin act on anyone\'s quotation', () => {
    expect(canManageQuotation(quotation(), { userId: other, isQuotationAdmin: true })).toBe(true)
  })

  it('refuses anyone else', () => {
    expect(canManageQuotation(quotation(), { userId: other, isQuotationAdmin: false })).toBe(false)
  })

  it('refuses a signed-out viewer', () => {
    expect(canManageQuotation(quotation(), { userId: undefined, isQuotationAdmin: false })).toBe(false)
  })
})

describe('canEditQuotation / canDeleteQuotation', () => {
  const admin = { userId: other, isQuotationAdmin: true }

  it('offers edit only while the server says it is editable', () => {
    expect(canEditQuotation(quotation(), admin)).toBe(true)
    expect(canEditQuotation(quotation({ is_editable: false, status: 'pending_ceo' }), admin)).toBe(false)
  })

  it('offers delete only on a draft', () => {
    expect(canDeleteQuotation(quotation(), admin)).toBe(true)
    expect(canDeleteQuotation(quotation({ status: 'returned' }), admin)).toBe(false)
  })

  it('offers neither to someone who cannot manage it', () => {
    const stranger = { userId: other, isQuotationAdmin: false }

    expect(canEditQuotation(quotation(), stranger)).toBe(false)
    expect(canDeleteQuotation(quotation(), stranger)).toBe(false)
  })
})

describe('listViews', () => {
  it('gives a quotation admin All quotations first', () => {
    expect(listViews(true, false)).toEqual(['all', 'mine'])
  })

  it('gives an approver their queue', () => {
    expect(listViews(false, true)).toEqual(['mine', 'queue'])
  })

  it('gives a seller their own pipeline only', () => {
    expect(listViews(false, false)).toEqual(['mine'])
  })
})

describe('listQueryFor', () => {
  it('asks for everything on All, with the status tab', () => {
    expect(listQueryFor('all', 'draft')).toEqual({ status: 'draft', mine: undefined })
  })

  it('asks for mine on My quotations', () => {
    expect(listQueryFor('mine', '')).toEqual({ status: undefined, mine: true })
  })

  it('ignores the status tab on the queue', () => {
    expect(listQueryFor('queue', 'draft')).toEqual({ awaiting_me: true })
  })
})
