import { readonly, ref } from 'vue'
import { getTermsMaster } from '@/http/quotationTerms'
import { DEFAULT_TERMS_CONDITIONS, normalizeTermsConditions } from '@/utils/termsConditions'

/**
 * The master Terms & Conditions (2026-12-23), read once per page load and shared.
 * Until it arrives, or if it cannot be read, the template wording stands in, as it
 * does on the server.
 */
const master = ref(DEFAULT_TERMS_CONDITIONS)
let loading: Promise<string> | null = null

export function useTermsMaster() {
  const load = (force = false): Promise<string> => {
    if (!loading || force) {
      loading = getTermsMaster()
        .then(response => {
          master.value = normalizeTermsConditions(response.data?.terms_conditions) || DEFAULT_TERMS_CONDITIONS

          return master.value
        })
        .catch(() => {
          loading = null

          return master.value
        })
    }

    return loading
  }

  /** After a save on the master page, so other pages read the new clauses. */
  const set = (text: string) => {
    master.value = normalizeTermsConditions(text) || DEFAULT_TERMS_CONDITIONS
    loading = Promise.resolve(master.value)
  }

  return { master: readonly(master), load, set }
}
