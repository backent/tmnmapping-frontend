import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useIndustryStore } from '@/stores/industry'
import { createIndustry, deleteIndustry, getIndustries, updateIndustry } from '@/http/industry'
import type { Industry } from '@/types/advertiser'

vi.mock('@/http/industry', () => ({
  getIndustries: vi.fn(),
  createIndustry: vi.fn(),
  updateIndustry: vi.fn(),
  deleteIndustry: vi.fn(),
}))

const retail: Industry = {
  id: 1, name: 'Retail', status: 'active', customer_count: 2, brand_count: 0, created_at: '', updated_at: '',
}

describe('industry store (2026-11-27)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('lists a page and keeps the total the server reports', async () => {
    vi.mocked(getIndustries).mockResolvedValue({ data: [retail], extras: { total: 31 } } as any)

    const store = useIndustryStore()

    await store.fetchList({ take: 25, skip: 0, status: 'active' })

    expect(getIndustries).toHaveBeenCalledWith({ take: 25, skip: 0, status: 'active' })
    expect(store.items).toEqual([retail])
    expect(store.total).toBe(31)
    expect(store.isLoading).toBe(false)
  })

  it('loads every industry, active and inactive, for the picker', async () => {
    vi.mocked(getIndustries).mockResolvedValue({ data: [retail] } as any)

    const store = useIndustryStore()

    await store.fetchAll()

    expect(getIndustries).toHaveBeenCalledWith({ take: 1000, skip: 0 })
    expect(store.all).toEqual([retail])
  })

  it('clears loading when the list fails', async () => {
    vi.mocked(getIndustries).mockRejectedValue(new Error('down'))

    const store = useIndustryStore()

    await expect(store.fetchList({})).rejects.toThrow('down')
    expect(store.isLoading).toBe(false)
  })

  it('creates, updates and deletes through the API', async () => {
    vi.mocked(createIndustry).mockResolvedValue({ data: retail } as any)
    vi.mocked(updateIndustry).mockResolvedValue({ data: { ...retail, name: 'Retail & Malls' } } as any)
    vi.mocked(deleteIndustry).mockResolvedValue({ data: 'ok' } as any)

    const store = useIndustryStore()

    expect(await store.create({ name: 'Retail', status: 'active' })).toEqual(retail)
    expect((await store.update(1, { name: 'Retail & Malls', status: 'active' }))?.name).toBe('Retail & Malls')
    await store.remove(1)

    expect(updateIndustry).toHaveBeenCalledWith(1, { name: 'Retail & Malls', status: 'active' })
    expect(deleteIndustry).toHaveBeenCalledWith(1)
  })
})
