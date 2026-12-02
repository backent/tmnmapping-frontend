/**
 * Lines of a quotation (2026-11-27).
 *
 * Each side, Placement and Bonus, is a list of lines. A line is one package, or a group
 * of buildings, with its own TVC duration, spots and weeks. The server prices each line
 * on its own values and adds a side up. Before this, a side held exactly one selection.
 *
 * Since 2026-11-30 every Placement line also carries its own discount, and the
 * quotation is approved on the whole deal's discount, the free Bonus included.
 */
import { selectionPayloadFrom } from '@/types/quotation'
import type { Selection, SelectionKind, SelectionPayload } from '@/types/quotation'
import { toCampaignNumber } from '@/utils/campaignUnits'

/** The server's cap (MaxLinesPerSide). Far above any real quotation. */
export const MAX_LINES_PER_SIDE = 20

export const SIDE_LABELS: Record<SelectionKind, string> = { placement: 'Placement', bonus: 'Bonus' }

const DEFAULT_CAMPAIGN = { tvc_duration_seconds: 15, weeks: 4, spots: 90, spots_base: 90 }

/**
 * A new, empty line. Given the line the seller was on, it starts in that line's mode
 * with that line's campaign values, which is what the next line usually repeats.
 */
export function newLine(from?: SelectionPayload): SelectionPayload {
  const mode = from?.mode ?? 'building'

  const source = from ?? DEFAULT_CAMPAIGN

  const campaign = {
    tvc_duration_seconds: source.tvc_duration_seconds,
    weeks: source.weeks,
    spots: source.spots,
    spots_base: source.spots_base,
    discount: from?.discount ?? 0,
  }

  return mode === 'package'
    ? { mode, ...campaign }
    : { mode, building_ids: [], ...campaign }
}

/**
 * The line as the API should receive it, or null while it holds nothing.
 *
 * Campaign numbers are coerced on the way out: an emptied field holds `''`, which a
 * Go `int` cannot decode, and that surfaced as a 500 instead of a validation message.
 */
export function linePayload(line: SelectionPayload): SelectionPayload | null {
  const campaign = {
    ...line,
    weeks: toCampaignNumber(line.weeks),
    tvc_duration_seconds: toCampaignNumber(line.tvc_duration_seconds),
    spots: toCampaignNumber(line.spots),
    spots_base: toCampaignNumber(line.spots_base),
    discount: discountNumber(line.discount),
  }

  if (campaign.mode === 'package')
    return campaign.sales_package_id ? { ...campaign, building_ids: undefined } : null

  return campaign.building_ids?.length ? { ...campaign, sales_package_id: undefined } : null
}

/**
 * A discount as a number the API can decode. An emptied field holds "" (Vue's
 * v-model.number keeps unparseable input as a string), and "" into a Go float is a 500.
 */
export function discountNumber(value: unknown): number {
  const number = Number(value)

  return value !== '' && Number.isFinite(number) ? number : 0
}

/** What is wrong with a line's discount, or '' when it is a percentage the server takes. */
export function lineDiscountError(value: unknown): string {
  const raw = String(value ?? '').trim()
  const number = Number(raw)

  return raw === '' || !Number.isFinite(number) || number < 0 || number > 100
    ? 'Discount must be between 0 and 100%'
    : ''
}

/** A percentage as the pages print it: "20%", "12.5%". */
export function formatPercent(value: number): string {
  return `${Number((value ?? 0).toFixed(2))}%`
}

/**
 * The discount a side's lines carry, in a few words: "20%" when they share one,
 * "20–80%" when they differ (2026-11-30). Empty for lines from an older backend.
 */
export function describeDiscounts(lines: Pick<Selection, 'discount'>[]): string {
  const discounts = lines.map(line => line.discount).filter((d): d is number => typeof d === 'number')
  if (!discounts.length)
    return ''

  const low = Math.min(...discounts)
  const high = Math.max(...discounts)

  return low === high ? formatPercent(low) : `${Number(low.toFixed(2))}–${formatPercent(high)}`
}

/** A side as the API should receive it. A line with nothing chosen yet is left out. */
export function sidePayload(lines: SelectionPayload[]): SelectionPayload[] {
  return lines.map(linePayload).filter((line): line is SelectionPayload => line !== null)
}

/** The first line that holds nothing yet, or -1. */
export function emptyLineIndex(lines: SelectionPayload[]): number {
  return lines.findIndex(line => linePayload(line) === null)
}

/** "Placement" when the side has one line, "Placement line 2" when it has several. */
export function lineName(kind: SelectionKind, index: number, count: number): string {
  return count > 1 ? `${SIDE_LABELS[kind]} line ${index + 1}` : SIDE_LABELS[kind]
}

/** One side's stored lines, in order. An older backend sends no position: one line. */
export function linesOf<T extends Pick<Selection, 'kind' | 'position'>>(selections: T[] | undefined, kind: SelectionKind): T[] {
  return (selections ?? [])
    .filter(s => s.kind === kind)
    .map((s, index) => ({ s, index }))
    .sort((a, b) => ((a.s.position ?? 0) - (b.s.position ?? 0)) || (a.index - b.index))
    .map(({ s }) => s)
}

/** One side of a stored quotation, as the form edits it and the API takes it back. */
export function storedSide(selections: Selection[] | undefined, kind: SelectionKind): SelectionPayload[] {
  return linesOf(selections, kind).map(selectionPayloadFrom)
}

type Describable = Pick<Selection, 'mode' | 'sales_package_name' | 'items'>

/** What a stored or priced line holds: the package's name, or "3 buildings". */
export function describeSelection(line: Describable): string {
  if (line.mode === 'package')
    return line.sales_package_name || 'Unnamed package'

  const n = line.items?.length ?? 0

  return `${n} building${n === 1 ? '' : 's'}`
}

/** A side's lines in a few words: "Paket Lokal", "Paket Lokal + Paket Baru", "Paket Lokal + 2 more". */
export function describeLines(lines: Describable[]): string {
  if (!lines.length)
    return ''
  if (lines.length === 2)
    return `${describeSelection(lines[0])} + ${describeSelection(lines[1])}`
  if (lines.length > 2)
    return `${describeSelection(lines[0])} + ${lines.length - 1} more`

  return describeSelection(lines[0])
}

/**
 * The campaign length the document prints: the longest line. The lines run alongside
 * each other, so adding their weeks up would overstate the campaign (2026-11-27; it
 * was placement weeks + bonus weeks).
 */
export function longestWeeks(lines: Pick<Selection, 'weeks'>[]): number {
  return lines.reduce((longest, line) => Math.max(longest, line.weeks || 0), 0)
}

/** A key that stays unique across both sides of one quotation. */
export function lineKey(line: Pick<Selection, 'kind' | 'position'>, index: number): string {
  return `${line.kind}-${line.position ?? index}`
}
