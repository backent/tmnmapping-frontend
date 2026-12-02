/**
 * The first column of the printed quotation's Placement and Bonus tables.
 *
 * Package selection (2026-11-26): the header reads "Package Name" and the cell under
 * it names the selected package. Until then the header itself was the package name
 * and the cell was left blank, because the template's "950 / Apartment" figure under
 * it is still unexplained (QUOTATION_DOCUMENT_ANALYSIS.md §4.2).
 *
 * Building selection, unchanged: the header is "Placement" or "Bonus", and the cell
 * says how many buildings and of which types -- a figure we can stand behind, where
 * a screen count is not.
 *
 * Several lines per side (2026-11-27): each line is its own row with its own cell.
 * The header reads "Package Name" only when every line of the side is a package; a
 * side that mixes packages and buildings keeps "Placement" or "Bonus".
 */
import type { Selection, SelectionKind } from '@/types/quotation'

type FirstColumnSource = Pick<Selection, 'mode' | 'sales_package_name' | 'items'>

export const PACKAGE_COLUMN_HEAD = 'Package Name'

export function firstColumnHead(kind: SelectionKind, lines: Pick<Selection, 'mode'>[] = []): string {
  if (lines.length && lines.every(line => line.mode === 'package'))
    return PACKAGE_COLUMN_HEAD

  return kind === 'placement' ? 'Placement' : 'Bonus'
}

/** The cell's lines, top to bottom. Empty lines are dropped. */
export function firstColumnLines(selection?: FirstColumnSource): string[] {
  if (!selection)
    return []

  if (selection.mode === 'package')
    return [selection.sales_package_name || 'Unnamed package']

  const n = selection.items.length
  const types = [...new Set(selection.items.map(i => i.building_type).filter(Boolean))]

  const typeLine = types.length > 2
    ? `${types.slice(0, 2).join(', ')} +${types.length - 2}`
    : types.join(', ')

  return [`${n} building${n === 1 ? '' : 's'}`, typeLine].filter(Boolean)
}
