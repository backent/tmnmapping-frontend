<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useCustomerStore } from '@/stores/advertiser'
import { useIndustryStore } from '@/stores/industry'
import { useAuthStore } from '@/stores/auth'
import { industryOptions } from '@/utils/industryOptions'
import { STATUS_OPTIONS } from '@/types/advertiser'
import type { CustomerPayload } from '@/types/advertiser'
import { extractApiError } from '@/utils/apiError'

const route = useRoute()
const router = useRouter()
const store = useCustomerStore()
const industryStore = useIndustryStore()
const authStore = useAuthStore()

const isEdit = computed(() => !!route.params.id)
const itemId = computed(() => (isEdit.value ? Number(route.params.id) : null))

const isLoading = ref(false)
const isSaving = ref(false)
const errorMessage = ref('')

// Terms of payment are set on the brand (2026-11-27), not here.
const form = ref<CustomerPayload>({ code: '', name: '', industry_id: 0, tax_id: '', status: 'active' })

/** customers.tax_id is VARCHAR(50) (migration 043, 2026-12-23). */
const TAX_ID_MAX_LENGTH = 50

/**
 * The industry is chosen from the list (2026-11-27), so it is spelled one way. The
 * picker holds null for none; the API takes 0.
 */
const industryId = computed<number | null>({
  get: () => form.value.industry_id || null,
  set: (value: number | null) => { form.value.industry_id = value ?? 0 },
})

// The customer's industry as loaded, which stays offered even if it has since been
// set inactive.
const loadedIndustryId = ref<number | null>(null)

const industryItems = computed(() => industryOptions(industryStore.all, loadedIndustryId.value))

const industriesLoading = ref(false)
const canManageIndustries = computed(() => authStore.can('industries.manage'))

const loadIndustries = async () => {
  industriesLoading.value = true
  try {
    await industryStore.fetchAll()
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to load the industry list')
  }
  finally {
    industriesLoading.value = false
  }
}

const fetchItem = async () => {
  if (!itemId.value)
    return
  isLoading.value = true
  try {
    await store.fetchById(itemId.value)

    const item = store.currentItem
    if (item) {
      form.value = {
        code: item.code,
        name: item.name,
        industry_id: item.industry_id || 0,
        tax_id: item.tax_id || '',
        status: item.status,
      }
      loadedIndustryId.value = item.industry_id || null
    }
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to load customer')
  }
  finally {
    isLoading.value = false
  }
}

onMounted(() => {
  loadIndustries()
  if (isEdit.value)
    fetchItem()
})

const submit = async () => {
  errorMessage.value = ''
  if (!form.value.code.trim()) {
    errorMessage.value = 'Customer Code is required'

    return
  }
  if (!form.value.name.trim()) {
    errorMessage.value = 'Customer Name is required'

    return
  }
  if (form.value.tax_id.trim().length > TAX_ID_MAX_LENGTH) {
    errorMessage.value = `Tax ID must be at most ${TAX_ID_MAX_LENGTH} characters`

    return
  }
  isSaving.value = true
  try {
    const payload = { ...form.value, tax_id: form.value.tax_id.trim() }
    if (isEdit.value && itemId.value)
      await store.update(itemId.value, payload)
    else
      await store.create(payload)

    router.push({ name: 'customers' })
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to save customer')
  }
  finally {
    isSaving.value = false
  }
}

const cancel = () => router.push({ name: 'customers' })

onUnmounted(() => store.clearCurrentItem())
</script>

<template>
  <div>
    <VRow class="mb-4">
      <VCol cols="12">
        <VBtn
          icon
          variant="text"
          @click="cancel"
        >
          <VIcon icon="ri-arrow-left-s-line" />
        </VBtn>
        <span class="text-h4 ms-4">{{ isEdit ? 'Edit' : 'Create' }} Customer</span>
      </VCol>
    </VRow>

    <VProgressLinear
      v-if="isLoading"
      indeterminate
    />

    <VCard v-else>
      <VCardText>
        <VAlert
          v-if="errorMessage"
          type="error"
          class="mb-4"
        >
          {{ errorMessage }}
        </VAlert>

        <VForm @submit.prevent="submit">
          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.code"
                label="Customer Code"
                hint="Unique. Also the key used when importing a spreadsheet."
                persistent-hint
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.name"
                label="Customer Name"
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.tax_id"
                label="Tax ID (NPWP)"
                placeholder="01.234.567.8-901.000"
                hint="Optional. Printed on this customer's quotations, under the company name."
                persistent-hint
                :counter="TAX_ID_MAX_LENGTH"
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VAutocomplete
                v-model="industryId"
                :items="industryItems"
                label="Industry"
                placeholder="Choose from the list"
                clearable
                :loading="industriesLoading"
                :disabled="isSaving"
                no-data-text="No industry matches"
                hide-details
              />
              <div class="text-caption text-medium-emphasis mt-1 ms-4">
                <template v-if="canManageIndustries">
                  Not on the list?
                  <RouterLink :to="{ name: 'industries' }">
                    Add it under Industries
                  </RouterLink>
                </template>
                <template v-else>
                  Not on the list? Ask an admin or sales admin to add it.
                </template>
              </div>
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VSelect
                v-model="form.status"
                :items="STATUS_OPTIONS"
                label="Status"
                hint="Inactive customers stay in history but are hidden from the quotation wizard."
                persistent-hint
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              class="d-flex gap-2"
            >
              <VBtn
                type="submit"
                color="primary"
                :loading="isSaving"
              >
                {{ isEdit ? 'Update' : 'Create' }}
              </VBtn>
              <VBtn
                variant="outlined"
                :disabled="isSaving"
                @click="cancel"
              >
                Cancel
              </VBtn>
            </VCol>
          </VRow>
        </VForm>
      </VCardText>
    </VCard>
  </div>
</template>
