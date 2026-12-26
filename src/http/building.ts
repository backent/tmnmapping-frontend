import { deleteApi, getApi, postApi, postFormApi, putApi } from '@/utils/http'
import { apiConfig } from '@/config/api'
import type { ApiResponse, QueryParams } from '@/types/api'
import type { Building, BuildingChange, BuildingDropdownOption, BuildingUpdateData, FilterOptions, PaginationParams, HostedBuildingImage, SaveBuildingRequest } from '@/types/building'

// GET /buildings - List all buildings with optional pagination
export function getBuildings(params?: PaginationParams): Promise<ApiResponse<Building[]>> {
  return getApi<ApiResponse<Building[]>>(
    apiConfig.endpoints.buildings_list,
    (params || {}) as QueryParams,
  )
}

// GET /buildings/:id - Get single building
export function getBuildingById(id: number): Promise<ApiResponse<Building>> {
  return getApi<ApiResponse<Building>>(
    apiConfig.endpoints.buildings_get,
    {},
    { id },
  )
}

// PUT /buildings/:id - Update building (user fields only)
export function putBuilding(id: number, data: BuildingUpdateData): Promise<ApiResponse<Building>> {
  return putApi<ApiResponse<Building>>(
    apiConfig.endpoints.buildings_update,
    data,
    { id },
  )
}

/**
 * Save the building form: the project link, sellable, connectivity and
 * resource_type. Everything else on a building comes from the ERP sync.
 *
 * Distinct from putBuilding, the mapping screen's inline edit, which leaves the
 * project link alone.
 */
export function saveBuilding(id: number, payload: SaveBuildingRequest): Promise<ApiResponse<Building>> {
  return putApi<ApiResponse<Building>>(
    apiConfig.endpoints.buildings_save.replace(':id', String(id)), payload)
}

/** The photos this application hosts for one building. ERP's are not listed here. */
export function getHostedBuildingImages(id: number): Promise<ApiResponse<HostedBuildingImage[]>> {
  return getApi<ApiResponse<HostedBuildingImage[]>>(
    apiConfig.endpoints.building_images.replace(':id', String(id)))
}

/** Upload or replace the photo in one slot. */
export function uploadBuildingImage(id: number, slot: string, file: File): Promise<ApiResponse<HostedBuildingImage>> {
  const formData = new FormData()

  formData.append('file', file)

  return postFormApi<ApiResponse<HostedBuildingImage>>(
    apiConfig.endpoints.building_image_slot.replace(':id', String(id)).replace(':slot', slot), formData)
}

/** Stop overriding ERP's photo for one slot. ERP's becomes visible again. */
export function deleteBuildingImage(id: number, slot: string): Promise<ApiResponse<string>> {
  return deleteApi<ApiResponse<string>>(
    apiConfig.endpoints.building_image_slot.replace(':id', String(id)).replace(':slot', slot))
}

// POST /buildings/sync - Run the ERP sync now rather than waiting for the timer
export function syncBuildings(): Promise<ApiResponse<string>> {
  return postApi<ApiResponse<string>>(
    apiConfig.endpoints.buildings_sync,
    {},
  )
}

export function exportBuildings(): Promise<Blob> {
  return downloadBuildingFile(apiConfig.endpoints.buildings_export)
}

/** Who changed what on one building, and when: the ERP sync or a person in the form. */
export function getBuildingChanges(
  id: number,
  params: Record<string, string | number> = {},
): Promise<ApiResponse<BuildingChange[]>> {
  return getApi<ApiResponse<BuildingChange[]>>(
    apiConfig.endpoints.building_changes.replace(':id', String(id)), params)
}

async function downloadBuildingFile(endpoint: string): Promise<Blob> {
  const response = await fetch(`${apiConfig.baseUrl}${endpoint}`, {
    method: 'GET',
    credentials: 'include',
  })

  if (!response.ok)
    throw new Error(`HTTP error! Status: ${response.status}`)

  return response.blob()
}

export function getFilterOptions(): Promise<ApiResponse<FilterOptions>> {
  return getApi<ApiResponse<FilterOptions>>(
    apiConfig.endpoints.buildings_filter_options,
  )
}

// GET /building-dropdown - Get lightweight building list for dropdown selection
export function getBuildingDropdownOptions(): Promise<ApiResponse<BuildingDropdownOption[]>> {
  return getApi<ApiResponse<BuildingDropdownOption[]>>(
    apiConfig.endpoints.buildings_dropdown,
  )
}
