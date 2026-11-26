import { describe, expect, it } from 'vitest'
import {
  changeActor,
  changeFieldLabel,
  changeHeadline,
  changeHow,
  changeRoleLabel,
  formatChangeTime,
  formatChangeValue,
  parseBuildingList,
} from '@/utils/changeHistory'
import type { ChangeEntry } from '@/types/changeHistory'

// Price and sales package change history (2026-11-26).

function entry(overrides: Partial<ChangeEntry> = {}): ChangeEntry {
  return {
    change_id: 'c1',
    action: 'updated',
    source: 'form',
    batch_id: '',
    file_name: '',
    actor_user_id: 7,
    actor_name: 'Sari',
    actor_role: 'sales_admin',
    created_at: '2026-11-26T22:40:13Z',
    fields: [],
    ...overrides,
  }
}

// Intl writes a non-breaking space between "Rp" and the amount.
const normalise = (value: string) => value.replace(/\s/g, ' ')

describe('formatChangeTime', () => {
  it('reads the stored Jakarta time as written, without a time-zone shift', () => {
    expect(formatChangeTime('2026-11-26T22:40:13Z')).toBe('26 Nov 2026 22:40')
    expect(formatChangeTime('2026-01-05 07:03:00')).toBe('5 Jan 2026 07:03')
  })

  it('returns anything unrecognised unchanged, and a dash for nothing', () => {
    expect(formatChangeTime('yesterday')).toBe('yesterday')
    expect(formatChangeTime('')).toBe('—')
  })
})

describe('formatChangeValue', () => {
  it('shows prices as rupiah', () => {
    expect(normalise(formatChangeValue('price_idr_per_week', '1100000'))).toBe('Rp 1.100.000')
  })

  it('groups the digits of counts', () => {
    expect(formatChangeValue('impressions', '1423000')).toBe('1.423.000')
  })

  it('lists the buildings of a building-list change', () => {
    expect(formatChangeValue('buildings', '["TB0432","Tower C"]')).toBe('TB0432, Tower C')
  })

  it('shows text as stored and an empty value as a dash', () => {
    expect(formatChangeValue('name', 'Paket hemat')).toBe('Paket hemat')
    expect(formatChangeValue('price_idr_per_week', '')).toBe('—')
  })
})

describe('parseBuildingList', () => {
  it('reads the JSON array the backend stores', () => {
    expect(parseBuildingList('["B002619"]')).toEqual(['B002619'])
  })

  it('treats empty as no buildings and keeps an unreadable value visible', () => {
    expect(parseBuildingList('')).toEqual([])
    expect(parseBuildingList('not json')).toEqual(['not json'])
  })
})

describe('changeFieldLabel', () => {
  it('names known fields and title-cases the rest', () => {
    expect(changeFieldLabel('price_idr_per_week')).toBe('Price / week')
    expect(changeFieldLabel('screen_count')).toBe('Screens')
    expect(changeFieldLabel('some_new_field')).toBe('Some new field')
    expect(changeFieldLabel('')).toBe('—')
  })
})

describe('who and how', () => {
  it('names the actor, falling back to their role', () => {
    expect(changeActor(entry())).toBe('Sari')
    expect(changeActor(entry({ actor_name: '' }))).toBe('Sales Admin')
    expect(changeActor(entry({ actor_name: '', actor_role: '' }))).toBe('Someone')
    expect(changeRoleLabel('head_of_sales')).toBe('Head of Sales')
    expect(changeRoleLabel('auditor')).toBe('auditor')
  })

  it('says whether it was the form or an upload, naming the file', () => {
    expect(changeHow(entry())).toBe('edited on the form')
    expect(changeHow(entry({ action: 'created' }))).toBe('created on the form')
    expect(changeHow(entry({ action: 'deleted' }))).toBe('deleted on the form')
    expect(changeHow(entry({ source: 'import', batch_id: 'b', file_name: 'prices Nov.xlsx' })))
      .toBe('imported from prices Nov.xlsx')
    expect(changeHow(entry({ source: 'import', batch_id: 'b' }))).toBe('imported from a spreadsheet')
  })

  it('puts when, who and how on one line', () => {
    expect(changeHeadline(entry())).toBe('26 Nov 2026 22:40 · Sari · edited on the form')
  })
})
