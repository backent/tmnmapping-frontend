import { describe, expect, it } from 'vitest'
import {
  ALL_ROLES,
  APPROVER_ROLES,
  ROLES,
  ROLES_WITHOUT_QUOTATIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_OPTIONS,
  isValidRole,
  normalizeRole,
  roleHasAny,
} from '@/config/roles'
import type { Role } from '@/config/roles'

describe('normalizeRole', () => {
  it.each(ALL_ROLES)('passes canonical role %s through', role => {
    expect(normalizeRole(role)).toBe(role)
  })

  // Kept in step with legacyRoleAliases in the backend's models/role.go.
  it.each([
    ['user', ROLES.ADMIN],
    ['author', ROLES.ADMIN],
    ['approver', ROLES.HEAD_OF_SALES],
    ['guest', ROLES.SALES],
  ])('maps legacy role %s to %s', (legacy, expected) => {
    expect(normalizeRole(legacy)).toBe(expected)
  })

  it.each([null, undefined, '', 'wizard', 'Admin'])('returns null for %s', input => {
    expect(normalizeRole(input as string | null | undefined)).toBeNull()
  })
})

describe('isValidRole', () => {
  it.each(ALL_ROLES)('accepts %s', role => {
    expect(isValidRole(role)).toBe(true)
  })

  it.each(['user', 'approver', '', 'wizard', 42, null])('rejects %s', input => {
    expect(isValidRole(input)).toBe(false)
  })
})

describe('APPROVER_ROLES', () => {
  // Approval authority follows the sales hierarchy, not system administration.
  it('does not include admin', () => {
    expect(APPROVER_ROLES).not.toContain(ROLES.ADMIN)
  })

  it('covers the three approval bands', () => {
    expect(APPROVER_ROLES).toEqual([
      ROLES.HEAD_OF_SALES,
      ROLES.HEAD_OF_BUSINESS_CONTROL,
      ROLES.CEO,
    ])
  })
})

describe('roleHasAny', () => {
  it('matches a listed role', () => {
    expect(roleHasAny(ROLES.CEO, APPROVER_ROLES)).toBe(true)
  })

  it('does not match an unlisted role', () => {
    expect(roleHasAny(ROLES.ADMIN, APPROVER_ROLES)).toBe(false)
  })

  it('never matches a null role', () => {
    expect(roleHasAny(null, ALL_ROLES)).toBe(false)
    expect(roleHasAny(null, [] as Role[])).toBe(false)
  })
})

// Freelance (2026-11-15): a role with no access, which a sales admin quotes for.
describe('freelance', () => {
  it('is a recognised role with a label and a description', () => {
    expect(isValidRole(ROLES.FREELANCE)).toBe(true)
    expect(ROLE_LABELS[ROLES.FREELANCE]).toBe('Freelance')
    expect(ROLE_DESCRIPTIONS[ROLES.FREELANCE]).toContain('No access')
    expect(ROLE_OPTIONS.map(o => o.value)).toContain('freelance')
  })

  it('is not an approver', () => {
    expect(APPROVER_ROLES).not.toContain(ROLES.FREELANCE)
  })
})

// Mapping user (2026-12-01): the mapping side without quotations or user accounts.
// What it may do is decided by the backend's permission map, which /current-user
// returns; these pin only what the frontend itself knows about the role.
describe('mapping user', () => {
  it('is a recognised role with a label and a description', () => {
    expect(isValidRole(ROLES.MAPPING_USER)).toBe(true)
    expect(normalizeRole('mapping_user')).toBe(ROLES.MAPPING_USER)
    expect(ROLE_LABELS[ROLES.MAPPING_USER]).toBe('Mapping User')
    expect(ROLE_DESCRIPTIONS[ROLES.MAPPING_USER]).toContain('No access to quotations')
    expect(ROLE_OPTIONS.map(o => o.value)).toContain('mapping_user')
  })

  it('is not an approver', () => {
    expect(APPROVER_ROLES).not.toContain(ROLES.MAPPING_USER)
  })

  it('cannot hold the quotation flag, like freelance', () => {
    expect(ROLES_WITHOUT_QUOTATIONS).toEqual(expect.arrayContaining([ROLES.MAPPING_USER, ROLES.FREELANCE]))
    expect(ROLES_WITHOUT_QUOTATIONS).not.toContain(ROLES.SALES)
  })
})

// Sales admin manages user accounts (2026-12-02). Whether the Users screen shows is
// decided by the users.view permission the backend returns; the description says so.
describe('sales admin', () => {
  it('is described as managing user accounts, and as not approving', () => {
    expect(ROLE_DESCRIPTIONS[ROLES.SALES_ADMIN]).toContain('Manages user accounts')
    expect(ROLE_DESCRIPTIONS[ROLES.SALES_ADMIN]).toContain('Does not approve')
    expect(APPROVER_ROLES).not.toContain(ROLES.SALES_ADMIN)
  })
})
