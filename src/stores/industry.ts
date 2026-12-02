/**
 * The industry list (2026-11-27): the page that maintains it, and the picker on the
 * customer form, which loads every industry once.
 */

import { defineStore } from 'pinia'
import { createIndustry, deleteIndustry, getIndustries, updateIndustry } from '@/http/industry'
import type { IndustryListParams } from '@/http/industry'
import type { Industry, IndustryPayload } from '@/types/advertiser'

// Far above any real list; the picker loads it whole.
const ALL = 1000

export const useIndustryStore = defineStore('industry', {
  state: () => ({
    items: [] as Industry[],
    total: 0,
    isLoading: false,

    /** Every industry, active and inactive, for the customer form's picker. */
    all: [] as Industry[],
  }),

  actions: {
    async fetchList(params: IndustryListParams) {
      this.isLoading = true
      try {
        const response = await getIndustries(params)

        this.items = response.data || []
        this.total = response.extras?.total ?? this.items.length
      }
      finally {
        this.isLoading = false
      }
    },

    async fetchAll() {
      const response = await getIndustries({ take: ALL, skip: 0 })

      this.all = response.data || []

      return this.all
    },

    async create(data: IndustryPayload) {
      return (await createIndustry(data)).data
    },

    async update(id: number, data: IndustryPayload) {
      return (await updateIndustry(id, data)).data
    },

    async remove(id: number) {
      await deleteIndustry(id)
    },
  },
})
