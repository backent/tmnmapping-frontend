/**
 * The master Terms & Conditions (2026-12-23): what a quotation starts from when its
 * brand has none of its own. Everyone who reads brands reads it; only admin and
 * sales admin (`quotation-terms.manage`) change it.
 */

import { getApi, putApi } from '@/utils/http'
import { apiConfig } from '@/config/api'
import type { ApiResponse } from '@/types/api'

export interface TermsMaster {

  /** One clause per line. */
  terms_conditions: string
  updated_at: string
  updated_by_name: string

  /** The 2026 template wording, for "reset to the template". */
  default_terms_conditions: string
}

export function getTermsMaster(): Promise<ApiResponse<TermsMaster>> {
  return getApi<ApiResponse<TermsMaster>>(apiConfig.endpoints.quotation_terms_master)
}

export function saveTermsMaster(termsConditions: string): Promise<ApiResponse<TermsMaster>> {
  return putApi<ApiResponse<TermsMaster>>(apiConfig.endpoints.quotation_terms_master, {
    terms_conditions: termsConditions,
  })
}
