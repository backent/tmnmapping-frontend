/**
 * Reading a change-history entry (2026-11-26): the headline ("26 Nov 2026 22:40 ·
 * Sales Admin · edited on the form") and each field's old → new, formatted for a
 * person rather than as stored.
 */

import { ROLE_LABELS, normalizeRole } from '@/config/roles'
import { formatIdr } from '@/types/quotation'
import type { ChangeEntry } from '@/types/changeHistory'

const FIELD_LABELS: Record<string, string> = {
  price_idr_per_week: 'Price / week',
  package_code: 'Package code',
  name: 'Name',
  description: 'Description',
  status: 'Status',
  screen_count: 'Screens',
  traffic: 'Traffic',
  impressions: 'Impressions',
  buildings: 'Buildings',
}

const PRICE_FIELDS = new Set(['price_idr_per_week'])
const COUNT_FIELDS = new Set(['screen_count', 'traffic', 'impressions'])

/** `screen_count` reads as `Screens`; an unknown field falls back to title case. */
export function changeFieldLabel(field: string): string {
  if (!field)
    return '—'

  return FIELD_LABELS[field]
    ?? field.replace(/_/g, ' ').replace(/^\w/, character => character.toUpperCase())
}

/**
 * The building list is stored as the buildings removed (old) and added (new), each a
 * JSON array of IRIS codes. Anything unreadable comes back as one label, so an odd
 * value still shows rather than vanishing.
 */
export function parseBuildingList(value: string): string[] {
  if (!value)
    return []

  try {
    const parsed = JSON.parse(value)

    return Array.isArray(parsed) ? parsed.map(String) : [value]
  }
  catch {
    return [value]
  }
}

/** A stored value as a person reads it: rupiah for prices, grouped digits for counts. */
export function formatChangeValue(field: string, value: string): string {
  if (value === '' || value === null || value === undefined)
    return '—'

  if (PRICE_FIELDS.has(field) || COUNT_FIELDS.has(field)) {
    const number = Number(value)
    if (Number.isFinite(number))
      return PRICE_FIELDS.has(field) ? formatIdr(number) : new Intl.NumberFormat('id-ID').format(number)
  }

  if (field === 'buildings')
    return parseBuildingList(value).join(', ')

  return value
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/

/**
 * "26 Nov 2026 22:40". Read from the string's own parts, not through Date: the
 * column is a plain TIMESTAMP in the server's Jakarta time, and the trailing "Z"
 * the driver adds would otherwise shift it by the browser's offset.
 */
export function formatChangeTime(value: string): string {
  const match = value ? TIMESTAMP.exec(value) : null
  if (!match)
    return value || '—'

  const [, year, month, day, hour, minute] = match

  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year} ${hour}:${minute}`
}

/** "Sales Admin" for `sales_admin`; a role this app does not know is shown as stored. */
export function changeRoleLabel(role: string): string {
  const known = normalizeRole(role)

  return known ? ROLE_LABELS[known] : role
}

/** Who made the change: their name, else their role, else "Someone". */
export function changeActor(entry: ChangeEntry): string {
  return entry.actor_name || changeRoleLabel(entry.actor_role) || 'Someone'
}

/** How the change was made: "edited on the form", "imported from prices.xlsx". */
export function changeHow(entry: ChangeEntry): string {
  if (entry.source === 'import')
    return entry.file_name ? `imported from ${entry.file_name}` : 'imported from a spreadsheet'

  if (entry.action === 'created')
    return 'created on the form'
  if (entry.action === 'deleted')
    return 'deleted on the form'

  return 'edited on the form'
}

/** "26 Nov 2026 22:40 · Sales Admin · edited on the form" */
export function changeHeadline(entry: ChangeEntry): string {
  return [formatChangeTime(entry.created_at), changeActor(entry), changeHow(entry)].join(' · ')
}
