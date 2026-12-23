import { describe, expect, it } from 'vitest'
import { TERMS_AND_CONDITIONS } from '@/config/quotationDocument'
import {
  DEFAULT_TERMS_CONDITIONS,
  TERMS_CONDITIONS_MAX_LENGTH,
  brandTermsConditions,
  brandTermsConditionsToStore,
  hasOwnTermsConditions,
  isCustomTermsConditions,
  normalizeTermsConditions,
  termsConditionLines,
} from '@/utils/termsConditions'

// Terms & Conditions per brand and quotation (2026-12-23), handled as Terms Of Payment.
describe('terms & conditions', () => {
  it('defaults to the template clauses, one per line', () => {
    expect(DEFAULT_TERMS_CONDITIONS.split('\n')).toEqual(TERMS_AND_CONDITIONS)
    expect(TERMS_AND_CONDITIONS).toHaveLength(10)
  })

  it('caps the clauses at 3000 characters, which the template wording fits inside', () => {
    expect(TERMS_CONDITIONS_MAX_LENGTH).toBe(3000)
    expect(DEFAULT_TERMS_CONDITIONS.length).toBeLessThan(TERMS_CONDITIONS_MAX_LENGTH)
  })

  it('tidies like the backend: trimmed lines, no blanks', () => {
    expect(normalizeTermsConditions('  Clause one \r\n\r\n Clause two \n')).toBe('Clause one\nClause two')
    expect(normalizeTermsConditions(null)).toBe('')
  })

  it('prints the stored clauses, or the template ones when none are stored', () => {
    expect(termsConditionLines('Clause one\nClause two')).toEqual(['Clause one', 'Clause two'])
    expect(termsConditionLines('')).toEqual(TERMS_AND_CONDITIONS)
    expect(termsConditionLines(undefined)).toEqual(TERMS_AND_CONDITIONS)
  })

  it('flags clauses that differ from the template', () => {
    expect(isCustomTermsConditions(DEFAULT_TERMS_CONDITIONS)).toBe(false)
    expect(isCustomTermsConditions('')).toBe(false)
    expect(isCustomTermsConditions('Clause one')).toBe(true)
  })

  it('starts a quotation from the brand clauses, or the template ones', () => {
    expect(brandTermsConditions(' Own clause ')).toBe('Own clause')
    expect(brandTermsConditions('')).toBe(DEFAULT_TERMS_CONDITIONS)
  })

  it('stores the template wording as empty, so a brand reads as standard', () => {
    expect(brandTermsConditionsToStore(DEFAULT_TERMS_CONDITIONS)).toBe('')
    expect(brandTermsConditionsToStore(`  ${TERMS_AND_CONDITIONS.join('\n\n')}  `)).toBe('')
    expect(brandTermsConditionsToStore('Own clause')).toBe('Own clause')
    expect(hasOwnTermsConditions('Own clause')).toBe(true)
    expect(hasOwnTermsConditions('  \n ')).toBe(false)
  })

  // The master clauses (2026-12-23): a brand's own first, then the master.
  describe('with a master', () => {
    const master = 'Master clause one\nMaster clause two'

    it('starts a brand without clauses from the master', () => {
      expect(brandTermsConditions('', master)).toBe(master)
      expect(brandTermsConditions('Own clause', master)).toBe('Own clause')
    })

    it('falls back to the template when the master is empty', () => {
      expect(brandTermsConditions('', '  ')).toBe(DEFAULT_TERMS_CONDITIONS)
    })

    it('stores the master wording as empty, so the brand follows the master', () => {
      expect(brandTermsConditionsToStore(` ${master} `, master)).toBe('')
      expect(brandTermsConditionsToStore(DEFAULT_TERMS_CONDITIONS, master)).toBe(DEFAULT_TERMS_CONDITIONS)
    })

    it('flags clauses that differ from the master, not from the template', () => {
      expect(isCustomTermsConditions(master, master)).toBe(false)
      expect(isCustomTermsConditions(DEFAULT_TERMS_CONDITIONS, master)).toBe(true)
    })
  })
})
