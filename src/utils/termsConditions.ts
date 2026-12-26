/**
 * Terms & Conditions per brand and per quotation (2026-12-23), with a master that
 * admin and sales admin keep (see @/composables/useTermsMaster).
 *
 * They work exactly as Terms Of Payment do (see ./paymentTerms): one clause per line,
 * the template wording when a brand has none, a copy kept on each quotation so
 * editing a brand never rewrites one already raised. The document numbers the
 * lines. The backend keeps the same default (DefaultTermsConditions in
 * services/quotation/terms_conditions.go) and the same tidying.
 */

import { TERMS_AND_CONDITIONS } from '@/config/quotationDocument'
import { normalizePaymentTerms } from '@/utils/paymentTerms'

/** The template wording, one clause per line: what a brand without its own uses. */
export const DEFAULT_TERMS_CONDITIONS = TERMS_AND_CONDITIONS.join('\n')

/** The backend refuses more than this: a little over twice the template wording. */
export const TERMS_CONDITIONS_MAX_LENGTH = 3000

/** Trims each line and drops blank ones, as Terms Of Payment are tidied. */
export const normalizeTermsConditions = normalizePaymentTerms

/** The clauses to print. A quotation with none stored prints the template's. */
export function termsConditionLines(text: string | null | undefined): string[] {
  const normalized = normalizeTermsConditions(text)

  return normalized ? normalized.split('\n') : [...TERMS_AND_CONDITIONS]
}

// Since 2026-12-23 a master set by admin and sales admin stands between a brand and
// the template: a brand's own clauses first, then the master, then the template.
// Each function below takes the master; left out, the template stands in for it.

/** True when the clauses differ from the master: worth an approver's attention. */
export function isCustomTermsConditions(
  text: string | null | undefined,
  master: string = DEFAULT_TERMS_CONDITIONS,
): boolean {
  const normalized = normalizeTermsConditions(text)

  return normalized !== '' && normalized !== normalizeTermsConditions(master)
}

/** The clauses a quotation for this brand starts from: its own, or the master. */
export function brandTermsConditions(
  brandText: string | null | undefined,
  master: string = DEFAULT_TERMS_CONDITIONS,
): string {
  return normalizeTermsConditions(brandText) || normalizeTermsConditions(master) || DEFAULT_TERMS_CONDITIONS
}

/** What the brand form stores: the master wording is stored as empty. */
export function brandTermsConditionsToStore(
  text: string | null | undefined,
  master: string = DEFAULT_TERMS_CONDITIONS,
): string {
  const normalized = normalizeTermsConditions(text)

  return normalized === normalizeTermsConditions(master) ? '' : normalized
}

/** True when the brand has clauses of its own. */
export function hasOwnTermsConditions(brandText: string | null | undefined): boolean {
  return normalizeTermsConditions(brandText) !== ''
}
