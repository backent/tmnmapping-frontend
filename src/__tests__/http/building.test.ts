import { beforeEach, describe, expect, it, vi } from 'vitest'

// ERP is the source of buildings again (2026-12-21): the form edits four local
// columns, and there is no create or spreadsheet import any more.

const putApi = vi.fn()

vi.mock('@/utils/http', () => ({
  deleteApi: vi.fn(),
  getApi: vi.fn(),
  postApi: vi.fn(),
  postFormApi: vi.fn(),
  putApi: (...args: unknown[]) => putApi(...args),
}))

describe('building http', () => {
  beforeEach(() => {
    putApi.mockReset()
    putApi.mockResolvedValue({ data: {} })
  })

  it('saves only the columns ERP does not hold', async () => {
    const { saveBuilding } = await import('@/http/building')

    await saveBuilding(5, {
      project_id_iris: 'PRJ-0001',
      sellable: 'sell',
      connectivity: 'online',
      resource_type: 'LCD',
    })

    expect(putApi).toHaveBeenCalledWith('/buildings/5/save', {
      project_id_iris: 'PRJ-0001',
      sellable: 'sell',
      connectivity: 'online',
      resource_type: 'LCD',
    })
  })

  it('offers no way to create or import buildings', async () => {
    const building = await import('@/http/building')
    const { apiConfig } = await import('@/config/api')

    expect(building).not.toHaveProperty('createBuilding')
    expect(building).not.toHaveProperty('importBuildings')
    expect(building).not.toHaveProperty('downloadBuildingTemplate')
    expect(apiConfig.endpoints).not.toHaveProperty('buildings_create')
    expect(apiConfig.endpoints).not.toHaveProperty('buildings_import')
    expect(apiConfig.endpoints).toHaveProperty('buildings_export')
  })

  it('has no route for a new building', async () => {
    const { routes } = await import('@/plugins/router/routes')
    const names = JSON.stringify(routes)

    expect(names).not.toContain('building-new')
    expect(names).toContain('building-edit')
  })
})
