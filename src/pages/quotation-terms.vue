<script setup lang="ts">
import { getTermsMaster, saveTermsMaster } from '@/http/quotationTerms'
import { useTermsMaster } from '@/composables/useTermsMaster'
import { extractApiError } from '@/utils/apiError'
import {
  DEFAULT_TERMS_CONDITIONS,
  TERMS_CONDITIONS_MAX_LENGTH,
  normalizeTermsConditions,
  termsConditionLines,
} from '@/utils/termsConditions'

/**
 * The master Terms & Conditions (2026-12-23). A new quotation takes its brand's own
 * clauses first; a brand without them takes these. Admin and sales admin keep them
 * (`quotation-terms.manage`, which the route requires).
 *
 * Saving changes only quotations raised afterwards: each quotation keeps its own copy.
 */
const { set: shareMaster } = useTermsMaster()

const text = ref('')
const saved = ref('')
const templateText = ref(DEFAULT_TERMS_CONDITIONS)
const updatedAt = ref('')
const updatedBy = ref('')
const isLoading = ref(false)
const isSaving = ref(false)
const errorMessage = ref('')
const snackbar = ref(false)

// updated_at is the database's CURRENT_TIMESTAMP, which is UTC; shown in WIB.
const lastSaved = computed(() => {
  const at = new Date(updatedAt.value)
  if (!updatedAt.value || Number.isNaN(at.getTime()))
    return ''

  return `${new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at)} WIB`
})

const changed = computed(() => normalizeTermsConditions(text.value) !== normalizeTermsConditions(saved.value))
const isTemplate = computed(() => normalizeTermsConditions(text.value) === normalizeTermsConditions(templateText.value))

const textError = computed(() => {
  if (!normalizeTermsConditions(text.value))
    return 'Enter at least one clause'
  if (text.value.length > TERMS_CONDITIONS_MAX_LENGTH)
    return `Keep the terms & conditions under ${TERMS_CONDITIONS_MAX_LENGTH} characters`

  return ''
})

const apply = (data: { terms_conditions: string; default_terms_conditions: string; updated_at: string; updated_by_name: string }) => {
  text.value = data.terms_conditions
  saved.value = data.terms_conditions
  templateText.value = data.default_terms_conditions || DEFAULT_TERMS_CONDITIONS
  updatedAt.value = data.updated_at
  updatedBy.value = data.updated_by_name
}

const load = async () => {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const response = await getTermsMaster()

    apply(response.data)
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to load the terms & conditions')
  }
  finally {
    isLoading.value = false
  }
}

const save = async () => {
  if (textError.value) {
    errorMessage.value = textError.value

    return
  }
  isSaving.value = true
  errorMessage.value = ''
  try {
    const response = await saveTermsMaster(normalizeTermsConditions(text.value))

    apply(response.data)
    shareMaster(response.data.terms_conditions)
    snackbar.value = true
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to save the terms & conditions')
  }
  finally {
    isSaving.value = false
  }
}

const useTemplate = () => {
  text.value = templateText.value
}

onMounted(load)
</script>

<template>
  <div>
    <h4 class="text-h4 mb-1">
      Terms &amp; Conditions
    </h4>
    <p class="text-body-2 text-medium-emphasis mb-6">
      The master clauses. A new quotation takes its brand's own terms &amp; conditions first;
      a brand without its own takes these. Saving changes only quotations raised afterwards.
    </p>

    <VAlert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
      closable
      @click:close="errorMessage = ''"
    >
      {{ errorMessage }}
    </VAlert>

    <VRow>
      <VCol
        cols="12"
        md="7"
      >
        <VCard :loading="isLoading">
          <VCardText>
            <VTextarea
              v-model="text"
              label="Master terms & conditions"
              persistent-placeholder
              rows="16"
              auto-grow
              :counter="TERMS_CONDITIONS_MAX_LENGTH"
              :error-messages="text && textError ? textError : ''"
              hint="One clause per line, without numbers: the document numbers them."
              persistent-hint
              :disabled="isLoading || isSaving"
            />
            <div class="d-flex flex-wrap align-center gap-2 mt-4">
              <VBtn
                color="primary"
                :loading="isSaving"
                :disabled="isLoading || !changed || !!textError"
                @click="save"
              >
                Save
              </VBtn>
              <VBtn
                variant="outlined"
                :disabled="isLoading || isSaving || !changed"
                @click="text = saved"
              >
                Discard changes
              </VBtn>
              <VSpacer />
              <VBtn
                v-if="!isTemplate"
                variant="text"
                prepend-icon="ri-arrow-go-back-line"
                :disabled="isLoading || isSaving"
                @click="useTemplate"
              >
                Use the template wording
              </VBtn>
            </div>
            <div
              v-if="updatedAt"
              class="text-caption text-disabled mt-3"
            >
              Last saved {{ lastSaved }}<template v-if="updatedBy">
                by {{ updatedBy }}
              </template>
            </div>
          </VCardText>
        </VCard>
      </VCol>
      <VCol
        cols="12"
        md="5"
      >
        <VCard>
          <VCardItem>
            <VCardTitle class="text-body-1 font-weight-medium">
              As printed on the quotation
            </VCardTitle>
          </VCardItem>
          <VCardText>
            <ol class="ps-4 text-body-2">
              <li
                v-for="(line, index) in termsConditionLines(text)"
                :key="index"
                class="mb-1"
              >
                {{ line }}
              </li>
            </ol>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <VSnackbar
      v-model="snackbar"
      color="success"
      :timeout="3000"
    >
      Terms &amp; conditions saved
    </VSnackbar>
  </div>
</template>
