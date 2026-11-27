/**
 * The industry list a customer is chosen against (2026-11-27).
 *
 * Everyone who reads customers reads it; only admin and sales admin
 * (`industries.manage`) change it.
 */

import { deleteApi, getApi, postApi, putApi } from '@/utils/http'
import { apiConfig } from '@/config/api'
import type { ApiResponse } from '@/types/api'
import type { Industry, IndustryPayload, MasterDataStatus } from '@/types/advertiser'

export interface IndustryListParams {
  take?: number
  skip?: number
  search?: string

  /** Omitted: active and inactive alike. */
  status?: MasterDataStatus
}

export function getIndustries(params?: IndustryListParams): Promise<ApiResponse<Industry[]>> {
  return getApi<ApiResponse<Industry[]>>(apiConfig.endpoints.industries_list, { ...params })
}

export function createIndustry(data: IndustryPayload): Promise<ApiResponse<Industry>> {
  return postApi<ApiResponse<Industry>>(apiConfig.endpoints.industries_create, data)
}

export function updateIndustry(id: number, data: IndustryPayload): Promise<ApiResponse<Industry>> {
  return putApi<ApiResponse<Industry>>(apiConfig.endpoints.industries_update, data, { id })
}

export function deleteIndustry(id: number): Promise<ApiResponse<string>> {
  return deleteApi<ApiResponse<string>>(apiConfig.endpoints.industries_delete, {}, { id })
}
