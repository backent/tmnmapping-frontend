/**
 * Terms Of Payment per quotation (2026-11-11).
 *
 * The down payment depends on the customer, so each quotation stores its own
 * payment terms, one term per line, starting from the template wording. The
 * backend keeps the same default (DefaultPaymentTerms in
 * services/quotation/payment_terms.go) and the same normalisation, so what is
 * typed here is exactly what is stored and printed.
 *
 * The launch-deadline line ("If client unable to launch the ads…") is not part of
 * it: it follows the campaign year, so the document prints it on its own.
 */

import { PAYMENT_TERMS } from '@/config/quotationDocument'

/** The template wording, one term per line: what a new quotation starts with. */
export const DEFAULT_PAYMENT_TERMS = PAYMENT_TERMS.join('\n')

/** The backend refuses more than this: 500 characters since 2026-11-27 (was 2000), about three times the template wording, so the terms fit on the printed document. */
export const PAYMENT_TERMS_MAX_LENGTH = 500

/** Trims each line and drops blank ones; Windows line endings become "\n". */
export function normalizePaymentTerms(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '')
    .join('\n')
}

/** The lines to print. A quotation with none stored prints the template wording. */
export function paymentTermLines(text: string | null | undefined): string[] {
  const normalized = normalizePaymentTerms(text)

  return normalized ? normalized.split('\n') : [...PAYMENT_TERMS]
}

/** True when the terms differ from the template: worth an approver's attention. */
export function isCustomPaymentTerms(text: string | null | undefined): boolean {
  const normalized = normalizePaymentTerms(text)

  return normalized !== '' && normalized !== DEFAULT_PAYMENT_TERMS
}

// ---------------------------------------------------------------------------
// Terms of payment per brand (2026-11-27; on the customer at first)
//
// A brand may carry its own terms; a new quotation starts from them and the seller
// may still change them for that one quotation. Whoever may edit a brand may edit
// its terms (brands.manage).
// ---------------------------------------------------------------------------

/** The terms a quotation for this brand starts from: its own, or the template's. */
export function brandPaymentTerms(brandTerms: string | null | undefined): string {
  return normalizePaymentTerms(brandTerms) || DEFAULT_PAYMENT_TERMS
}

/**
 * What the brand form stores. The template wording is stored as empty, so a brand
 * reads as "standard" until it has terms of its own.
 */
export function brandTermsToStore(text: string | null | undefined): string {
  const normalized = normalizePaymentTerms(text)

  return normalized === DEFAULT_PAYMENT_TERMS ? '' : normalized
}

/** True when the brand has terms of its own: the list marks it. */
export function hasOwnPaymentTerms(brandTerms: string | null | undefined): boolean {
  return brandTermsToStore(brandTerms) !== ''
}

/** True when two texts print the same terms. */
export function sameTerms(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizePaymentTerms(a) === normalizePaymentTerms(b)
}
