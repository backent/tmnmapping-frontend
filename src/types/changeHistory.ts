/**
 * Change history of building prices and sales packages (2026-11-26).
 *
 * One entry is one save: every field that save changed, who made it, when, and
 * whether it came from the form or a spreadsheet upload. Mirrors backend
 * `web.ChangeEntryResponse`.
 */

export type ChangeAction = 'created' | 'updated' | 'deleted'
export type ChangeSource = 'form' | 'import'

export interface ChangeField {
  field: string

  /** Empty means "had no value": no old value on creation, no new one on deletion. */
  old_value: string
  new_value: string
}

export interface ChangeEntry {
  change_id: string
  action: ChangeAction
  source: ChangeSource

  /** Set for an import only. */
  batch_id: string
  file_name: string

  actor_user_id: number
  actor_name: string
  actor_role: string

  created_at: string
  fields: ChangeField[]
}
