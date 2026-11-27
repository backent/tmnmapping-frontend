import { describe, expect, it } from 'vitest'
import { approverSigner, clientSigner, signerTitle } from '@/utils/approvalSignature'
import type { ApprovalEvent } from '@/types/quotation'

// Approval signatures on the printed quotation (2026-11-12).

const event = (action: ApprovalEvent['action'], role: string): ApprovalEvent => ({
  version: 1, actor_name: 'X', actor_role: role, action, comment: '', created_at: '2026-11-12',
})

describe('signerTitle', () => {
  it('prints the job title copied at approval', () => {
    expect(signerTitle({
      approval_signature: { name: 'Thomas', job_title: 'Chief Executive Officer', has_signature: true },
      approvals: [event('approved', 'ceo')],
    })).toBe('Chief Executive Officer')
  })

  it('falls back to the label of the role the approver approved as', () => {
    expect(signerTitle({
      approval_signature: { name: 'Ayu', job_title: '', has_signature: true },
      approvals: [event('submitted', 'sales'), event('returned', 'ceo'), event('approved', 'head_of_sales')],
    })).toBe('Head of Sales')
  })

  it('prints nothing before approval or without an approval record', () => {
    expect(signerTitle({ approval_signature: null, approvals: [event('submitted', 'sales')] })).toBe('')
    expect(signerTitle({ approval_signature: { name: 'A', job_title: '', has_signature: false }, approvals: [] })).toBe('')
    expect(signerTitle(null)).toBe('')
  })
})

// The client's half of the signatures (2026-11-27): printed from the quotation's own
// contact, blank where it has none, so it can be written in by hand.
describe('clientSigner', () => {
  it('prints the quotation\'s Attention To and Job Title', () => {
    expect(clientSigner({ attention_to: ' Budi Santoso ', job_title: 'Marketing Manager' }))
      .toEqual({ name: 'Budi Santoso', title: 'Marketing Manager' })
  })

  it('leaves a missing field blank', () => {
    expect(clientSigner({ attention_to: 'Budi Santoso', job_title: '' })).toEqual({ name: 'Budi Santoso', title: '' })
    expect(clientSigner({ attention_to: null, job_title: '   ' })).toEqual({ name: '', title: '' })
    expect(clientSigner(null)).toEqual({ name: '', title: '' })
  })
})

// The approver is printed while the quotation waits for them (2026-11-27), not only
// once approved. Each approver role has one holder, so routing names the person.
describe('approverSigner', () => {
  const waiting = {
    status: 'pending_business_control' as const,
    required_approver_name: 'Business Control Tester',
    required_approver_job_title: 'Head of Business Control Dept.',
    approval_signature: null,
    approvals: [event('submitted', 'admin')],
  }

  it('prints the waiting approver\'s name and job title before approval', () => {
    expect(approverSigner(waiting)).toEqual({
      name: 'Business Control Tester', title: 'Head of Business Control Dept.',
    })
  })

  it('falls back to the role the quotation waits on when the approver has no job title', () => {
    expect(approverSigner({ ...waiting, required_approver_job_title: '' }).title).toBe('Head of Business Control')
    expect(approverSigner({ ...waiting, status: 'pending_manager', required_approver_job_title: undefined }).title)
      .toBe('Head of Sales')
    expect(approverSigner({ ...waiting, status: 'pending_ceo', required_approver_job_title: null }).title).toBe('CEO')
  })

  it('prints the approver as they approved, once approved', () => {
    expect(approverSigner({
      ...waiting,
      status: 'approved',
      required_approver_name: '',
      approval_signature: { name: 'Thomas', job_title: 'Chief Executive Officer', has_signature: true },
      approvals: [event('approved', 'ceo')],
    })).toEqual({ name: 'Thomas', title: 'Chief Executive Officer' })
  })

  it('leaves the space blank while there is no approver yet', () => {
    const blank = { name: '', title: '' }

    expect(approverSigner({ ...waiting, status: 'draft' })).toEqual(blank)
    expect(approverSigner({ ...waiting, status: 'returned' })).toEqual(blank)
    expect(approverSigner({ ...waiting, required_approver_name: '' })).toEqual(blank)
    expect(approverSigner({ ...waiting, status: 'approved' })).toEqual(blank)
    expect(approverSigner(null)).toEqual(blank)
  })
})
