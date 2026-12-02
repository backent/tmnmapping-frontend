/**
 * The industry picker on the customer and brand forms (2026-11-27; brands use the same
 * list since migration 040, in place of their free-text category).
 *
 * Active industries are offered. An inactive one is offered only to the customer that
 * already has it, labelled as inactive, so editing that customer does not silently
 * drop its industry; the server keeps it on the same terms.
 */
import type { Industry } from '@/types/advertiser'

export interface IndustryOption {
  title: string
  value: number
}

export function industryOptions(industries: Industry[], currentId?: number | null): IndustryOption[] {
  return industries
    .filter(i => i.status === 'active' || i.id === currentId)
    .map(i => ({ title: i.status === 'active' ? i.name : `${i.name} (inactive)`, value: i.id }))
    .sort((a, b) => a.title.localeCompare(b.title))
}

/** The name an industry is saved under: trimmed, inner spaces collapsed, as the server does. */
export function normalizeIndustryName(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).join(' ')
}

/**
 * Whether a name is already on the list, ignoring case, other than on the industry
 * being edited. Lets the dialog say so before the server refuses it.
 */
export function isDuplicateIndustryName(industries: Industry[], name: string, editingId?: number | null): boolean {
  const wanted = normalizeIndustryName(name).toLowerCase()

  return !!wanted && industries.some(i => i.id !== editingId && i.name.toLowerCase() === wanted)
}

/**
 * Who holds an industry: "3 customers", "1 brand", "2 customers and 1 brand". Empty
 * when nobody does, which is when it can be deleted.
 */
export function industryUsage(industry: Pick<Industry, 'customer_count' | 'brand_count'>): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const parts: string[] = []
  if (industry.customer_count > 0)
    parts.push(count(industry.customer_count, 'customer', 'customers'))
  if (industry.brand_count > 0)
    parts.push(count(industry.brand_count, 'brand', 'brands'))

  return parts.join(' and ')
}
