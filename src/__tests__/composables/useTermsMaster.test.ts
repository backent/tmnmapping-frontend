import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTermsMaster } from '@/composables/useTermsMaster'
import { DEFAULT_TERMS_CONDITIONS } from '@/utils/termsConditions'

const getTermsMaster = vi.fn()

vi.mock('@/http/quotationTerms', () => ({ getTermsMaster: () => getTermsMaster() }))

// The composable keeps one copy for the whole page, so these tests run in order
// against that one copy.
describe('useTermsMaster (2026-12-23)', () => {
  beforeEach(() => getTermsMaster.mockClear())

  it('keeps the template wording when the master cannot be read', async () => {
    getTermsMaster.mockImplementationOnce(() => Promise.reject(new Error('offline')))

    const { master, load } = useTermsMaster()

    expect(await load()).toBe(DEFAULT_TERMS_CONDITIONS)
    expect(master.value).toBe(DEFAULT_TERMS_CONDITIONS)
  })

  it('reads the master once and shares it', async () => {
    getTermsMaster.mockResolvedValue({ data: { terms_conditions: ' Master one \n\n Master two ' } })

    const first = useTermsMaster()
    const second = useTermsMaster()

    expect(await first.load()).toBe('Master one\nMaster two')
    await second.load()

    expect(second.master.value).toBe('Master one\nMaster two')
    expect(getTermsMaster).toHaveBeenCalledTimes(1)
  })

  it('takes a saved master without another read', async () => {
    const { master, load, set } = useTermsMaster()

    set('Saved clause')

    expect(master.value).toBe('Saved clause')
    expect(await load()).toBe('Saved clause')
    expect(getTermsMaster).not.toHaveBeenCalled()
  })
})
