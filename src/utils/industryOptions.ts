/**
 * The industry picker on the customer form (2026-11-27).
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
