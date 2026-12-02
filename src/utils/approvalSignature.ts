/**
 * Approval signatures on the printed quotation (2026-11-12).
 */

import { ROLES, ROLE_LABELS } from '@/config/roles'
import type { Role } from '@/config/roles'
import type { ApprovalEvent, ApprovalSignature, QuotationStatus } from '@/types/quotation'

interface Signed {
  approval_signature?: ApprovalSignature | null
  approvals?: ApprovalEvent[]
}

/**
 * The title printed under the approver's name: the job title copied at approval, or,
 * when none was set, the label of the role they approved as.
 */
export function signerTitle(quotation: Signed | null | undefined): string {
  const signature = quotation?.approval_signature
  if (!signature)
    return ''
  if (signature.job_title)
    return signature.job_title

  const approved = [...(quotation?.approvals ?? [])].reverse().find(a => a.action === 'approved')
  if (!approved)
    return ''

  return ROLE_LABELS[approved.actor_role as Role] ?? approved.actor_role
}

/** The role a quotation waits on at each pending status. */
const WAITING_ON: Partial<Record<QuotationStatus, Role>> = {
  pending_manager: ROLES.HEAD_OF_SALES,
  pending_business_control: ROLES.HEAD_OF_BUSINESS_CONTROL,
  pending_ceo: ROLES.CEO,
}

interface Approvable extends Signed {
  status?: QuotationStatus
  required_approver_name?: string | null
  required_approver_job_title?: string | null
}

/**
 * Who is printed under "Approved by:" (2026-11-27).
 *
 * Once approved: the approver as they were when they approved, from the approval
 * record. Before that, while the quotation waits: the one person routing assigned it
 * to (each approver role has exactly one holder), with their job title, or the role's
 * label when they have none. The signature itself prints only once they approve.
 *
 * A draft or returned quotation has no approver yet (the discount picks one on
 * submit), so the space stays blank, as does one approved before signatures existed.
 */
export function approverSigner(quotation: Approvable | null | undefined): { name: string; title: string } {
  const signature = quotation?.approval_signature
  if (signature)
    return { name: signature.name, title: signerTitle(quotation) }

  const role = quotation?.status ? WAITING_ON[quotation.status] : undefined
  const name = (quotation?.required_approver_name ?? '').trim()
  if (!role || !name)
    return { name: '', title: '' }

  const title = (quotation?.required_approver_job_title ?? '').trim()

  return { name, title: title || (ROLE_LABELS[role] ?? role) }
}

/**
 * Who signs for the client, printed under the blank "Accepted by:" line (2026-11-27):
 * the quotation's Attention To and Job Title, in the same layout as the approver. The
 * client signs the printed copy by hand; nothing is recorded in the app. A field left
 * empty prints nothing, so it can be written in.
 */
export function clientSigner(
  quotation: { attention_to?: string | null; job_title?: string | null } | null | undefined,
): { name: string; title: string } {
  return {
    name: (quotation?.attention_to ?? '').trim(),
    title: (quotation?.job_title ?? '').trim(),
  }
}
