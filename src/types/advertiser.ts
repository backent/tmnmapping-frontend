/**
 * Advertiser master data: the customers and brands a quotation is raised for.
 *
 * Unrelated to `mother_brands`, which is the retail/competitor concept used by the
 * POI map layer.
 */

export type MasterDataStatus = 'active' | 'inactive'

export interface Customer {
  id: number
  code: string
  name: string

  /** Chosen from the industry list (2026-11-27); 0 is none. */
  industry_id: number

  /** That industry's name, read with it. Empty when there is none. */
  industry: string

  /** Tax ID (NPWP), free text; empty when none (2026-12-23). Printed on its quotations. */
  tax_id: string
  status: MasterDataStatus
  created_at: string
  updated_at: string
}

export interface CustomerPayload {
  code: string
  name: string

  /** An industry from the list, or 0 for none. */
  industry_id: number

  /** Tax ID (NPWP); empty clears it. At most 50 characters. */
  tax_id: string
  status: MasterDataStatus
}

/**
 * An industry a customer is chosen against (2026-11-27). Admin and sales admin
 * maintain the list, so one industry is spelled one way; it replaced free text.
 */
export interface Industry {
  id: number
  name: string
  status: MasterDataStatus

  /** How many customers use it. One in use cannot be deleted, only set inactive. */
  customer_count: number

  /** How many brands use it (2026-11-27: brands pick from the same list), same rule. */
  brand_count: number
  created_at: string
  updated_at: string
}

export interface IndustryPayload {
  name: string
  status: MasterDataStatus
}

export interface Brand {
  id: number
  code: string
  customer_id: number
  customer_code: string
  customer_name: string
  name: string
  status: MasterDataStatus

  /**
   * Chosen from the industry list, the one customers use (2026-11-27; replaced the
   * free-text category); 0 is none.
   */
  industry_id: number

  /** That industry's name, read with it. Empty when there is none. */
  industry: string

  /**
   * The person a quotation for this brand is addressed to.
   *
   * The quotation wizard prefills from here, and the quotation then keeps its own
   * copy — editing a brand never rewrites a quotation already sent.
   */
  attention_to: string
  job_title: string
  contact_phone: string
  contact_email: string

  /**
   * This brand's Terms Of Payment, one term per line (2026-11-27; on the customer at
   * first). Empty: the template wording. A new quotation for the brand starts from it.
   */
  payment_terms: string

  /**
   * This brand's Terms & Conditions, one clause per line (2026-12-23). Empty: the
   * template wording. A new quotation for the brand starts from it.
   */
  terms_conditions: string

  created_at: string
  updated_at: string
}

export interface BrandPayload {
  code: string
  customer_id: number
  name: string
  status: MasterDataStatus

  /** An industry from the list, or 0 for none. */
  industry_id: number

  /** Required: a brand must name the person its quotations are addressed to. */
  attention_to: string
  job_title: string
  contact_phone: string
  contact_email: string

  /** Empty for the template wording. */
  payment_terms: string

  /** Empty for the template wording (2026-12-23). */
  terms_conditions: string
}

export interface SalesAssignment {
  id: number
  customer_id: number
  customer_code: string
  customer_name: string
  brand_id: number
  brand_code: string
  brand_name: string
  sales_user_id: number
  sales_username: string
  sales_name: string
  status: SalesAssignmentStatus
  registration_date: string

  /** Set by the system: 3 months from registration, renewed by each approval. */
  expiry_date: string

  /** True once the term has ended, even before the daily job marks it expired. */
  is_expired: boolean
  expired_at: string
  created_at: string
  updated_at: string
}

/** `expired` is set only by the system; an admin chooses active or inactive. */
export type SalesAssignmentStatus = MasterDataStatus | 'expired'

/** No dates are sent: the backend registers an assignment today and owns its expiry. */
export interface SalesAssignmentPayload {
  customer_id: number
  brand_id: number
  sales_user_id: number
  status: MasterDataStatus
}

/** One rejected spreadsheet row. `row` is the number shown in Excel. */
export interface ImportError {
  row: number
  column: string
  value: string
  message: string
}

/**
 * Outcome of an upload. Imports are all-or-nothing, so `imported: false` always
 * means nothing was written and `errors` explains why.
 *
 * Building prices are the exception: a price upload lists its rejected rows in
 * `errors` and still applies the valid ones, and is always previewed first.
 */
export interface ImportResult {
  rows: number
  created: number
  updated: number
  imported: boolean
  errors: ImportError[]

  /** Valid rows deliberately not applied, e.g. a price of 0. */
  skipped?: number

  /** Rows that already matched. Reported by previews. */
  unchanged?: number

  /** A preview: every row was checked and counted, nothing written. */
  dry_run?: boolean

  /**
   * FIELDS, not rows, an upload will blank. Only imports where a blank cell CLEARS
   * report this -- building projects do; prices and brands leave blanks alone.
   * Clearing is the destructive half of such an upload, so a preview must show it.
   */
  cleared?: number

  /**
   * Fields this upload will EMPTY, one per field, with what each holds today.
   *
   * Separate from `notices` because they answer different questions: everything
   * here is about to be destroyed, while a notice is merely worth reading. They
   * shared one list until 2026-09-23, and the preview showed nine accepted-status
   * warnings under "What will be cleared" while the cleared count read zero.
   */
  clears?: ImportError[]

  /**
   * Per-row facts worth seeing that destroy nothing: a status this application does
   * not know but still stores, or a project code that will raise an empty project.
   */
  notices?: ImportError[]
}

export const STATUS_OPTIONS: { title: string; value: MasterDataStatus }[] = [
  { title: 'Active', value: 'active' },
  { title: 'Inactive', value: 'inactive' },
]
