/**
 * Who may act on a quotation, and which list views a user gets (2026-11-26).
 *
 * Mirrors the backend rules so the app only offers actions the server will accept:
 * the owner, the person who entered it on the owner's behalf, and a quotation admin
 * (admin, sales admin) may change a draft or returned quotation. The server still
 * enforces all of it; this only avoids offering a guaranteed 403.
 *
 * Before this, only the owner was offered Edit, Submit and Delete, and the list only
 * ever asked for the owner's own quotations, so an admin or sales admin who entered
 * a quotation for a seller lost sight of it once it was saved.
 */
import type { Quotation } from '@/types/quotation'

export interface QuotationViewer {
  userId?: number
  isQuotationAdmin: boolean
}

type Ownership = Pick<Quotation, 'sales_user_id' | 'created_by_user_id'>

/** The owner, whoever entered it, or a quotation admin. */
export function canManageQuotation(quotation: Ownership, viewer: QuotationViewer): boolean {
  if (viewer.isQuotationAdmin)
    return true
  if (!viewer.userId)
    return false

  return quotation.sales_user_id === viewer.userId || quotation.created_by_user_id === viewer.userId
}

/** Editable (draft or returned, per the server's is_editable) and manageable. */
export function canEditQuotation(
  quotation: Ownership & Pick<Quotation, 'is_editable'>, viewer: QuotationViewer,
): boolean {
  return quotation.is_editable && canManageQuotation(quotation, viewer)
}

/**
 * Only a draft is deleted. A returned quotation is on the approval record and is
 * resubmitted, not thrown away.
 */
export function canDeleteQuotation(
  quotation: Ownership & Pick<Quotation, 'status'>, viewer: QuotationViewer,
): boolean {
  return quotation.status === 'draft' && canManageQuotation(quotation, viewer)
}

/**
 * all: every quotation (quotation admins only).
 * mine: what the user owns or entered for someone else.
 * queue: what is waiting on the user's approval (approvers only).
 */
export type QuotationListView = 'all' | 'mine' | 'queue'

export function listViews(isQuotationAdmin: boolean, canApprove: boolean): QuotationListView[] {
  const views: QuotationListView[] = []
  if (isQuotationAdmin)
    views.push('all')
  views.push('mine')
  if (canApprove)
    views.push('queue')

  return views
}

export const LIST_VIEW_LABELS: Record<QuotationListView, string> = {
  all: 'All quotations',
  mine: 'My quotations',
  queue: 'Awaiting my approval',
}

/** The list query for a view. Status tabs apply to all and mine, not the queue. */
export function listQueryFor(view: QuotationListView, status: string): {
  status?: string
  mine?: boolean
  awaiting_me?: boolean
} {
  if (view === 'queue')
    return { awaiting_me: true }

  return {
    status: status || undefined,
    mine: view === 'mine' || undefined,
  }
}
