import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PAYMENT_TERMS,
  PAYMENT_TERMS_MAX_LENGTH,
  brandPaymentTerms,
  brandTermsToStore,
  hasOwnPaymentTerms,
  isCustomPaymentTerms,
  normalizePaymentTerms,
  paymentTermLines,
  sameTerms,
} from '@/utils/paymentTerms'

describe('payment terms', () => {
  it('defaults to the 2026 template wording, two terms', () => {
    expect(DEFAULT_PAYMENT_TERMS.split('\n')).toEqual([
      '50% Down Payment before campaign start (The invoice need to be pay within 30 days after received the invoice)',
      '50% Final Payment after campaign end',
    ])
  })

  it('caps the terms at 500 characters, which the template wording fits well inside', () => {
    expect(PAYMENT_TERMS_MAX_LENGTH).toBe(500)
    expect(DEFAULT_PAYMENT_TERMS.length).toBeLessThan(PAYMENT_TERMS_MAX_LENGTH)
  })

  it('normalises like the backend: trimmed lines, no blanks, \\n endings', () => {
    expect(normalizePaymentTerms('  30% DP  \r\n\r\n 70% Final \n')).toBe('30% DP\n70% Final')
    expect(normalizePaymentTerms('  \n\t ')).toBe('')
    expect(normalizePaymentTerms(undefined)).toBe('')
  })

  it('prints the stored lines, or the template wording when none are stored', () => {
    expect(paymentTermLines('30% DP\n70% Final')).toEqual(['30% DP', '70% Final'])
    expect(paymentTermLines('')).toEqual(DEFAULT_PAYMENT_TERMS.split('\n'))
    expect(paymentTermLines(null)).toEqual(DEFAULT_PAYMENT_TERMS.split('\n'))
  })

  it('flags terms that differ from the template, ignoring whitespace', () => {
    expect(isCustomPaymentTerms('30% DP\n70% Final')).toBe(true)
    expect(isCustomPaymentTerms(DEFAULT_PAYMENT_TERMS)).toBe(false)
    expect(isCustomPaymentTerms(` ${DEFAULT_PAYMENT_TERMS.replace('\n', '\r\n\r\n')} `)).toBe(false)
    expect(isCustomPaymentTerms('')).toBe(false)
  })
})

// Terms of payment per brand (2026-11-27; on the customer at first).
describe('brand payment terms', () => {
  const own = '30% Down Payment\n70% Final Payment'

  it('starts a quotation from the brand\'s terms, or the standard wording', () => {
    expect(brandPaymentTerms(' 30% Down Payment \n\n70% Final Payment ')).toBe(own)
    expect(brandPaymentTerms('')).toBe(DEFAULT_PAYMENT_TERMS)
    expect(brandPaymentTerms(null)).toBe(DEFAULT_PAYMENT_TERMS)
  })

  it('stores the standard wording on a brand as empty, so it reads as standard', () => {
    expect(brandTermsToStore(DEFAULT_PAYMENT_TERMS)).toBe('')
    expect(brandTermsToStore(`  ${DEFAULT_PAYMENT_TERMS.replace('\n', '\n\n')}  `)).toBe('')
    expect(brandTermsToStore(own)).toBe(own)
    expect(brandTermsToStore('   ')).toBe('')
  })

  it('marks only a brand with terms of its own', () => {
    expect(hasOwnPaymentTerms(own)).toBe(true)
    expect(hasOwnPaymentTerms(DEFAULT_PAYMENT_TERMS)).toBe(false)
    expect(hasOwnPaymentTerms('')).toBe(false)
  })

  it('compares terms as they print', () => {
    expect(sameTerms(' 30% Down Payment\r\n70% Final Payment ', own)).toBe(true)
    expect(sameTerms(own, DEFAULT_PAYMENT_TERMS)).toBe(false)
  })
})
