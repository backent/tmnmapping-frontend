/**
 * Approval signatures on the printed quotation (2026-11-12).
 */

import { ROLE_LABELS } from '@/config/roles'
import type { Role } from '@/config/roles'
import type { ApprovalEvent, ApprovalSignature } from '@/types/quotation'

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
