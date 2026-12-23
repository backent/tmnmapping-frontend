/**
 * Quotations.
 *
 * The client sends WHAT was selected, never what it costs. Every price comes back
 * from the server, resolved against the published rate card, so the figure shown
 * here is always the figure that will be charged.
 */

import { editableSpotsBase } from '@/utils/campaignUnits'

export type QuotationStatus =
  | 'draft'
  | 'pending_manager'
  | 'pending_business_control'
  | 'pending_ceo'
  | 'returned'
  | 'approved'

export type SelectionKind = 'placement' | 'bonus'
export type SelectionMode = 'building' | 'package'

/**
 * One line of a quotation as the API takes it: one package, or a group of buildings,
 * with its own campaign values. A side (Placement or Bonus) is a list of these
 * (2026-11-27; a side held exactly one before).
 */
export interface SelectionPayload {
  mode: SelectionMode
  building_ids?: number[]
  sales_package_id?: number
  tvc_duration_seconds: number
  weeks: number
  spots: number

  /** The base the spots are counted on: 60 or 90 (2026-11-15). */
  spots_base: number

  /**
   * The line's own discount in percent (2026-11-30). A Placement line only: a Bonus
   * line is always free and the server ignores what it sends.
   */
  discount?: number
}

export interface QuotationPayload {
  sales_owner_user_id?: number
  customer_id: number
  brand_id: number
  attention_to: string
  job_title: string
  contact_phone: string
  contact_email: string
  campaign_year?: number
  valid_until?: string

  /**
   * Only the discount for a line that sends none (2026-11-30): every line carries its
   * own. The quotation's stored discount is worked out by the server from the lines.
   */
  discount: number
  tax_rate?: number

  /** Terms Of Payment, one per line. Empty: the template wording, or unchanged. */
  payment_terms?: string

  /** Terms & Conditions, one per line (2026-12-23). Empty: the brand's or template's, or unchanged. */
  terms_conditions?: string
  placement?: SelectionPayload[]
  bonus?: SelectionPayload[]
}

export interface SelectionItem {
  building_id: number
  building_name: string
  building_iris_code: string
  building_type: string
  citytown: string
  unit_price_idr: number
  traffic: number
  impressions: number
}

/** One stored line. Several may share a side; `position` orders them, from 0. */
export interface Selection {
  kind: SelectionKind

  /** The line's place within its side, from 0. Absent from older backends. */
  position?: number
  mode: SelectionMode
  sales_package_id: number
  sales_package_name: string
  tvc_duration_seconds: number
  weeks: number
  spots: number

  /** 60 or 90; 180 on a selection priced before 2026-11-15. */
  spots_base: number
  spots_multiplier: number
  gross_price_per_week: number
  gross_price: number

  /**
   * The line's own discount in percent and what it comes to (2026-11-30). A Bonus line
   * reads 100%, nett 0: it is free. Absent from older backends.
   */
  discount?: number
  discount_amount?: number
  net_price?: number
  traffic: number
  impressions: number
  screen_count: number
  items: SelectionItem[]
}

export interface Pricing {
  placement_gross: number
  placement_discount_amount: number
  placement_net: number
  bonus_gross: number
  bonus_net: number
  total_gross: number
  total_net: number

  /**
   * The whole deal's discount, the free bonus included: (total gross − total nett) /
   * total gross. Since 2026-11-30 this is what decides the approver, to two decimals;
   * it was analytics only while one customer discount routed.
   */
  effective_discount_amount: number
  effective_discount_rate: number
  tax: number
  total_including_tax: number
}

/** Who would approve at the current discount, shown before anything is submitted. */
export interface ApprovalHint {
  band: string

  /**
   * The discount the band was read from: the whole deal's, bonus included, to two
   * decimals (2026-11-30). Absent on hints built from a status, and from older backends.
   */
  discount?: number
  approver_role: string
  approver_name: string
  resolvable: boolean
  reason: string

  /** The owner's track (2026-11-15). Absent on hints built from a status. */
  approval_track?: ApprovalTrack

  /** The owner is the CEO, so the quotation is approved on submit. */
  auto_approved?: boolean
}

export interface PricingPreview {
  pricing: Pricing
  approval: ApprovalHint

  /** One per line: Placement lines first, each side in order. */
  sections: Selection[]
}

export interface ApprovalEvent {
  version: number
  actor_name: string
  actor_role: string
  action: 'submitted' | 'resubmitted' | 'approved' | 'returned'
  comment: string
  created_at: string
}

/** One line, summarised for a list row, which does not load the selections. */
export interface CampaignLine {
  kind: SelectionKind
  mode: SelectionMode
  package_name: string
  building_count: number
  weeks: number
}

export interface Quotation {
  id: number
  quote_number: string
  sales_user_id: number
  sales_name: string

  /** Who entered it: the owner, or a proxy (admin, sales admin) entering for them. */
  created_by_user_id: number
  created_by_name: string
  is_proxy_entry: boolean
  customer_id: number
  customer_name: string

  /** The customer's Tax ID (NPWP) as it is now, empty when none (2026-12-23). */
  customer_tax_id: string
  brand_id: number
  brand_name: string
  rate_card_version_code: string
  attention_to: string
  job_title: string
  contact_phone: string
  contact_email: string
  campaign_year: number
  valid_until: string
  discount: number
  tax_rate: number

  /** Terms Of Payment printed on the document, one term per line. */
  payment_terms: string

  /** Terms & Conditions printed on the document, one clause per line (2026-12-23). */
  terms_conditions: string
  status: QuotationStatus
  is_editable: boolean
  required_approver_name: string

  /**
   * The waiting approver's job title (2026-11-27), printed under their name on the
   * document before they approve. Absent from older backends.
   */
  required_approver_job_title?: string
  version: number
  pricing: Pricing
  selections: Selection[]
  approvals: ApprovalEvent[]

  /** Set on list rows, in place of the selections they do not load. */
  campaign?: CampaignLine[]
  created_at: string
  updated_at: string
  approved_at: string

  /**
   * "sales" (Head of Sales, Business Control or CEO) or "executive" (no Head of Sales),
   * from the owner's role (2026-11-15). Fixed at submit; on a draft, the owner's current one.
   */
  approval_track: ApprovalTrack

  /**
   * Who signed the approval, as they were when they approved (2026-11-12). Null until
   * approved, and on quotations approved before signatures existed.
   */
  approval_signature: ApprovalSignature | null
}

export interface DashboardCounts {
  draft: number
  pending: number
  returned: number
  approved: number
  all: number

  /** Waiting on this user's approval, whoever owns them. Absent from older backends. */
  awaiting_me?: number
}

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  pending_manager: 'Pending Head of Sales',
  pending_business_control: 'Pending Business Control',
  pending_ceo: 'Pending CEO',
  returned: 'Returned',
  approved: 'Approved',
}

export const QUOTATION_STATUS_COLORS: Record<QuotationStatus, string> = {
  draft: 'secondary',
  pending_manager: 'warning',
  pending_business_control: 'warning',
  pending_ceo: 'warning',
  returned: 'error',
  approved: 'success',
}

export function isPending(status: QuotationStatus): boolean {
  return status === 'pending_manager'
    || status === 'pending_business_control'
    || status === 'pending_ceo'
}

/**
 * The list filter for "with an approver", whichever one. The server expands it to all
 * three pending statuses; no quotation has this as its status.
 */
export const PENDING_STATUS_FILTER = 'pending'

/**
 * Who a pending quotation is waiting on, for the pricing card's approval strip.
 *
 * The status already records which band routing chose, so the band is read from it
 * rather than guessed from the discount: the thresholds are configurable on the
 * server, and an approved or returned quotation has no current approver at all, so
 * those get no strip.
 */
export function approvalHintFor(
  quotation: Pick<Quotation, 'status' | 'required_approver_name'> & Partial<Pick<Quotation, 'approval_track'>>,
): ApprovalHint | null {
  const route = ({
    pending_manager: { band: 'standard', approver_role: 'head_of_sales' },
    pending_business_control: { band: 'elevated', approver_role: 'head_of_business_control' },
    pending_ceo: { band: 'executive', approver_role: 'ceo' },
  } as Partial<Record<QuotationStatus, { band: string; approver_role: string }>>)[quotation.status]

  if (!route)
    return null

  return {
    ...route,
    approver_name: quotation.required_approver_name,
    resolvable: true,
    reason: '',
    approval_track: quotation.approval_track,
  }
}

/** A stored selection as the API takes it back, for editing or for a preview. */
export function selectionPayloadFrom(selection: Selection): SelectionPayload {
  return {
    mode: selection.mode,
    building_ids: selection.items.map(i => i.building_id),
    sales_package_id: selection.sales_package_id,
    tvc_duration_seconds: selection.tvc_duration_seconds,
    weeks: selection.weeks,
    spots: selection.spots,
    spots_base: editableSpotsBase(selection.spots, selection.spots_base),

    // A Placement line keeps its own discount (2026-11-30); a Bonus line is free.
    ...(selection.kind === 'placement' ? { discount: selection.discount ?? 0 } : {}),
  }
}

function describeLine(line: CampaignLine): string {
  if (line.mode === 'package')
    return line.package_name ? `Package: ${line.package_name}` : 'Package'

  return `${line.building_count} building${line.building_count === 1 ? '' : 's'}`
}

/** One side's lines in a few words: the first line, and how many more follow it. */
function describeSide(lines: CampaignLine[]): string {
  const [first, ...rest] = lines

  return rest.length ? `${describeLine(first)} + ${rest.length} more` : describeLine(first)
}

/**
 * The Campaign cell of a list row: the placement and its weeks, then the bonus.
 *
 * Only the placement's weeks are shown on the first line, and with several placement
 * lines it is the longest: the lines run alongside each other, as the bonus does, and
 * adding them up would read as a longer campaign than was sold.
 */
export function campaignSummary(lines: CampaignLine[] | undefined): { main: string; sub: string } {
  const placement = (lines ?? []).filter(l => l.kind === 'placement')
  const bonus = (lines ?? []).filter(l => l.kind === 'bonus')

  if (!placement.length)
    return { main: 'Nothing selected yet', sub: bonus.length ? `+ bonus ${describeSide(bonus)}` : '' }

  const weeks = Math.max(...placement.map(l => l.weeks || 0))

  return {
    main: `${describeSide(placement)} · ${weeks} wk`,
    sub: bonus.length ? `+ bonus ${describeSide(bonus)}` : 'No bonus',
  }
}

/**
 * Whether the stored figures are real yet.
 *
 * Pricing is written on submit, not on save, so a draft's totals are all zero. A
 * returned quotation keeps the figures it was submitted with.
 */
export function isUnpriced(status: QuotationStatus): boolean {
  return status === 'draft'
}

/**
 * The backend's default discount thresholds (QUOTATION_DISCOUNT_THRESHOLD_*), for
 * display only: they colour and label hints while the seller types. The server
 * decides the real routing and can be configured differently, which is why the
 * approver itself is always taken from the server's preview, never from these.
 *
 * `standard` is the inclusive upper bound for Head of Sales; `executive` is where
 * the CEO starts, inclusive. Since 2026-11-11 the CEO approves from 70% (it was
 * above 75%), so Business Control covers above 65% and below 70%.
 */
export const DISCOUNT_THRESHOLDS = { standard: 65, executive: 70 } as const

export function discountBandColor(discount: number): string {
  if (discount <= DISCOUNT_THRESHOLDS.standard)
    return 'success'
  if (discount < DISCOUNT_THRESHOLDS.executive)
    return 'warning'

  return 'error'
}

/** How each approval band reads, with its range in words so colour is never the only signal. */
export const APPROVAL_BANDS: Record<string, { label: string; range: string; color: string }> = {
  standard: { label: 'Standard approval', range: `up to ${DISCOUNT_THRESHOLDS.standard}%`, color: 'success' },
  elevated: {
    label: 'Elevated approval',
    range: `above ${DISCOUNT_THRESHOLDS.standard}% and below ${DISCOUNT_THRESHOLDS.executive}%`,
    color: 'warning',
  },
  executive: { label: 'Executive approval', range: `${DISCOUNT_THRESHOLDS.executive}% and above`, color: 'error' },
}

/**
 * Approval tracks (2026-11-15). The quotation's owner (the brand's PIC) picks it, not
 * whoever entered it. Only owners with the sales role go through Head of Sales; anyone
 * else, sales admin included, skips it: Business Control below the executive threshold
 * and the CEO from it.
 * A CEO's own quotation in the CEO's band is approved on submit.
 */
export type ApprovalTrack = 'sales' | 'executive'

export function trackForOwnerRole(role: string | null | undefined): ApprovalTrack {
  return role === 'sales' ? 'sales' : 'executive'
}

/** The executive track's lower band: everything below the CEO goes to Business Control. */
const EXECUTIVE_TRACK_BELOW = {
  label: 'Business Control approval',
  range: `below ${DISCOUNT_THRESHOLDS.executive}%`,
  color: 'warning',
}

const AUTO_APPROVED_BAND = { label: 'Approved on submit', range: 'the owner is the CEO', color: 'success' }

/** How an approval hint reads, on its owner's track. */
export function approvalBandFor(
  hint: Pick<ApprovalHint, 'band' | 'approval_track' | 'auto_approved'> | null | undefined,
): { label: string; range: string; color: string } | null {
  if (!hint)
    return null
  if (hint.auto_approved)
    return AUTO_APPROVED_BAND
  if (hint.approval_track === 'executive' && hint.band !== 'executive')
    return EXECUTIVE_TRACK_BELOW

  return APPROVAL_BANDS[hint.band] ?? null
}

export const APPROVER_ROLE_LABELS: Record<string, string> = {
  head_of_sales: 'Head of Sales',
  head_of_business_control: 'Head of Business Control',
  ceo: 'CEO',
}

/** "Rp 420,2 jt": short enough for a phone's pricing bar. The full figure is a tap away. */
export function formatIdrCompact(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value || 0)
}

/** Whole rupiah. The backend rejects fractions, so none are rendered. */
export function formatIdr(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

/** Printed under "Approved by:" on the document. */
export interface ApprovalSignature {
  name: string
  job_title: string
  has_signature: boolean
}
