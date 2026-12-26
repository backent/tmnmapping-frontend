<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useAdvertiserBrandStore, useCustomerStore } from '@/stores/advertiser'
import { useIndustryStore } from '@/stores/industry'
import { useAuthStore } from '@/stores/auth'
import { industryOptions } from '@/utils/industryOptions'
import { STATUS_OPTIONS } from '@/types/advertiser'
import type { BrandPayload } from '@/types/advertiser'
import { extractApiError } from '@/utils/apiError'
import {
  DEFAULT_PAYMENT_TERMS,
  PAYMENT_TERMS_MAX_LENGTH,
  brandTermsToStore,
  hasOwnPaymentTerms,
} from '@/utils/paymentTerms'
import {
  TERMS_CONDITIONS_MAX_LENGTH,
  brandTermsConditionsToStore,
  hasOwnTermsConditions,
} from '@/utils/termsConditions'
import { useTermsMaster } from '@/composables/useTermsMaster'

const route = useRoute()
const router = useRouter()
const store = useAdvertiserBrandStore()
const customerStore = useCustomerStore()
const industryStore = useIndustryStore()
const authStore = useAuthStore()

const isEdit = computed(() => !!route.params.id)
const itemId = computed(() => (isEdit.value ? Number(route.params.id) : null))

// customer_id is required on the payload, but the form must represent "not chosen
// yet", and 0 is not that -- no option carries it, so VSelect renders a literal "0".
type BrandDraft = Omit<BrandPayload, 'customer_id'> & { customer_id: number | null }

const form = ref<BrandDraft>({
  code: '',
  customer_id: null,
  name: '',
  industry_id: 0,
  status: 'active',
  attention_to: '',
  job_title: '',
  contact_phone: '',
  contact_email: '',
  payment_terms: '',
  terms_conditions: '',
})

/**
 * This brand's Terms Of Payment (2026-11-27; on the customer at first). A new
 * quotation for the brand starts from them, and the seller can still change them on
 * that one quotation. Left empty, the brand uses the standard wording, shown as the
 * placeholder.
 */
const termsOwn = computed(() => hasOwnPaymentTerms(form.value.payment_terms))

const termsError = computed(() => (form.value.payment_terms.length > PAYMENT_TERMS_MAX_LENGTH
  ? `Keep the payment terms under ${PAYMENT_TERMS_MAX_LENGTH} characters`
  : ''))

/**
 * This brand's Terms & Conditions (2026-12-23), handled as its Terms Of Payment.
 * Left empty, the brand uses the master clauses, shown as the placeholder.
 */
const { master: masterConditions, load: loadMasterConditions } = useTermsMaster()

loadMasterConditions()

const conditionsOwn = computed(() => hasOwnTermsConditions(form.value.terms_conditions))

const conditionsError = computed(() => (form.value.terms_conditions.length > TERMS_CONDITIONS_MAX_LENGTH
  ? `Keep the terms & conditions under ${TERMS_CONDITIONS_MAX_LENGTH} characters`
  : ''))

/**
 * The brand's industry, from the list customers use (2026-11-27; it was a free-text
 * category). The picker holds null for none; the API takes 0.
 */
const industryId = computed<number | null>({
  get: () => form.value.industry_id || null,
  set: (value: number | null) => { form.value.industry_id = value ?? 0 },
})

// The brand's industry as loaded, which stays offered even if it has since been set
// inactive.
const loadedIndustryId = ref<number | null>(null)

const industryItems = computed(() => industryOptions(industryStore.all, loadedIndustryId.value))

const industriesLoading = ref(false)
const canManageIndustries = computed(() => authStore.can('industries.manage'))

const isLoading = ref(false)
const isSaving = ref(false)
const errorMessage = ref('')

const customerOptions = computed(() =>
  customerStore.items.map(customer => ({
    title: `${customer.name} (${customer.code})`,
    value: customer.id,
  })))

const loadCustomers = async () => {
  // The dropdown needs the full list, not the paginated first page.
  await customerStore.fetchList({ take: 1000, skip: 0, orderBy: 'name', orderDirection: 'ASC' })
}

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

/**
 * A new brand starts with its customer's industry, which it usually shares. Changing
 * the customer moves it along, unless the user picked one themselves.
 */
let prefilledIndustryId = 0

watch(() => form.value.customer_id, customerId => {
  if (isEdit.value || !customerId)
    return
  if (form.value.industry_id && form.value.industry_id !== prefilledIndustryId)
    return

  const customer = customerStore.items.find(c => c.id === customerId)
  const offered = industryItems.value.some(option => option.value === customer?.industry_id)

  prefilledIndustryId = offered && customer ? customer.industry_id : 0
  form.value.industry_id = prefilledIndustryId
})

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
        customer_id: item.customer_id,
        name: item.name,
        industry_id: item.industry_id || 0,
        status: item.status,
        attention_to: item.attention_to,
        job_title: item.job_title,
        contact_phone: item.contact_phone,
        contact_email: item.contact_email,
        payment_terms: item.payment_terms || '',
        terms_conditions: item.terms_conditions || '',
      }
      loadedIndustryId.value = item.industry_id || null
    }
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to load brand')
  }
  finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  loadIndustries()
  await loadCustomers()
  if (isEdit.value)
    await fetchItem()
})

const CONTACT_FIELDS: { key: 'attention_to' | 'job_title' | 'contact_phone' | 'contact_email'; label: string }[] = [
  { key: 'attention_to', label: 'Attention To' },
  { key: 'job_title', label: 'Job Title' },
  { key: 'contact_phone', label: 'Contact Phone' },
  { key: 'contact_email', label: 'Contact Email' },
]

const missingContact = (): string => {
  for (const field of CONTACT_FIELDS) {
    if (!form.value[field.key].trim())
      return `${field.label} is required`
  }

  return ''
}

/**
 * Deliberately loose: something before the @, then dot-separated labels. The API
 * applies the real rule, so this only has to catch the typo that would otherwise
 * cost a round trip -- not adjudicate RFC 5322.
 *
 * The domain labels exclude dots rather than using `[^\s@]+\.[^\s@]+`, which is
 * ambiguous about where the dot falls and backtracks super-linearly on a long
 * input.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

const malformedContact = (): string => {
  if (!EMAIL_PATTERN.test(form.value.contact_email.trim()))
    return 'Contact Email must be a valid email address'

  return ''
}

const submit = async () => {
  errorMessage.value = ''
  if (!form.value.code.trim()) {
    errorMessage.value = 'Brand Code is required'

    return
  }
  if (!form.value.name.trim()) {
    errorMessage.value = 'Brand Name is required'

    return
  }
  const customerId = form.value.customer_id
  if (!customerId) {
    errorMessage.value = 'Customer is required'

    return
  }

  // A quotation is addressed to a person and the printed document carries all four,
  // so the brand must name one. The API refuses a blank; saying so here is kinder.
  const contactError = missingContact()
  if (contactError) {
    errorMessage.value = contactError

    return
  }

  const formatError = malformedContact()
  if (formatError) {
    errorMessage.value = formatError

    return
  }

  if (termsError.value) {
    errorMessage.value = termsError.value

    return
  }
  if (conditionsError.value) {
    errorMessage.value = conditionsError.value

    return
  }

  const payload: BrandPayload = {
    ...form.value,
    customer_id: customerId,
    payment_terms: brandTermsToStore(form.value.payment_terms),
    terms_conditions: brandTermsConditionsToStore(form.value.terms_conditions, masterConditions.value),
  }

  isSaving.value = true
  try {
    if (isEdit.value && itemId.value)
      await store.update(itemId.value, payload)
    else
      await store.create(payload)

    router.push({ name: 'advertiser-brands' })
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to save brand')
  }
  finally {
    isSaving.value = false
  }
}

const cancel = () => router.push({ name: 'advertiser-brands' })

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
        <span class="text-h4 ms-4">{{ isEdit ? 'Edit' : 'Create' }} Brand</span>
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

        <VAlert
          v-if="!customerOptions.length"
          type="info"
          variant="tonal"
          class="mb-4"
        >
          There are no customers yet. A brand always belongs to a customer, so create or
          import one first.
        </VAlert>

        <VForm @submit.prevent="submit">
          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.code"
                label="Brand Code"
                hint="Unique. Also the key used when importing a spreadsheet."
                persistent-hint
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VAutocomplete
                v-model="form.customer_id"
                :items="customerOptions"
                label="Customer"
                :disabled="isSaving || !customerOptions.length"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.name"
                label="Brand Name"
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
                The same list as customers.
                <template v-if="canManageIndustries">
                  Not on it?
                  <RouterLink :to="{ name: 'industries' }">
                    Add it under Industries
                  </RouterLink>
                </template>
                <template v-else>
                  Not on it? Ask an admin or sales admin to add it.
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
                :disabled="isSaving"
              />
            </VCol>
            <!--
              Quotation contact. Held on the brand because the same person is quoted
              campaign after campaign; the wizard prefills from here, and each
              quotation then keeps its own copy so editing this never rewrites a
              document already sent.
            -->
            <VCol cols="12">
              <VDivider class="mb-4" />
              <div class="text-subtitle-1 mb-1">
                Quotation contact
              </div>
              <div class="text-caption text-disabled mb-3">
                Printed on every quotation raised for this brand. The seller can still
                override it on an individual quotation.
              </div>
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.attention_to"
                label="Attention To"
                placeholder="Budi Santoso"
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.job_title"
                label="Job Title"
                placeholder="Marketing Director"
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.contact_phone"
                label="Contact Phone"
                placeholder="+62 812 3456 7890"
                :disabled="isSaving"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="form.contact_email"
                label="Contact Email"
                type="email"
                placeholder="budi@example.com"
                :disabled="isSaving"
              />
            </VCol>
            <VCol cols="12">
              <VTextarea
                v-model="form.payment_terms"
                label="Terms of payment"
                :placeholder="DEFAULT_PAYMENT_TERMS"
                persistent-placeholder
                rows="2"
                auto-grow
                :counter="PAYMENT_TERMS_MAX_LENGTH"
                :error-messages="termsError"
                hint="One term per line. New quotations for this brand start from these terms; the seller can still change them on a single quotation. Leave empty to use the standard wording shown."
                persistent-hint
                :disabled="isSaving"
              >
                <template #append-inner>
                  <VChip
                    v-if="termsOwn"
                    size="x-small"
                    color="info"
                    variant="tonal"
                  >
                    Own terms
                  </VChip>
                </template>
              </VTextarea>
              <div class="d-flex justify-end">
                <VBtn
                  v-if="form.payment_terms"
                  size="small"
                  variant="text"
                  prepend-icon="ri-arrow-go-back-line"
                  :disabled="isSaving"
                  @click="form.payment_terms = ''"
                >
                  Use the standard wording
                </VBtn>
              </div>
            </VCol>
            <VCol cols="12">
              <VTextarea
                v-model="form.terms_conditions"
                label="Terms & conditions"
                :placeholder="masterConditions"
                persistent-placeholder
                rows="16"
                auto-grow
                :counter="TERMS_CONDITIONS_MAX_LENGTH"
                :error-messages="conditionsError"
                hint="One clause per line, without numbers: the document numbers them. New quotations for this brand start from these clauses. Leave empty to use the master terms & conditions, shown here."
                persistent-hint
                :disabled="isSaving"
              >
                <template #append-inner>
                  <VChip
                    v-if="conditionsOwn"
                    size="x-small"
                    color="info"
                    variant="tonal"
                  >
                    Own terms
                  </VChip>
                </template>
              </VTextarea>
              <div class="d-flex justify-end">
                <VBtn
                  v-if="form.terms_conditions"
                  size="small"
                  variant="text"
                  prepend-icon="ri-arrow-go-back-line"
                  :disabled="isSaving"
                  @click="form.terms_conditions = ''"
                >
                  Use the master terms
                </VBtn>
              </div>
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
