<script setup lang="ts">
import { useIndustryStore } from '@/stores/industry'
import { useAuthStore } from '@/stores/auth'
import { STATUS_OPTIONS } from '@/types/advertiser'
import type { Industry, IndustryPayload, MasterDataStatus } from '@/types/advertiser'
import { extractApiError } from '@/utils/apiError'
import { industryUsage, isDuplicateIndustryName, normalizeIndustryName } from '@/utils/industryOptions'

/**
 * The industry list a customer's industry is chosen from (2026-11-27), and a brand's
 * too (migration 040, in place of its free-text category). It replaced free text, so
 * one industry is spelled one way. Everyone who reads customers sees it; admin and
 * sales admin maintain it.
 */
const store = useIndustryStore()
const authStore = useAuthStore()

const canManage = computed(() => authStore.can('industries.manage'))

const snackbar = ref(false)
const snackbarMessage = ref('')
const snackbarColor = ref<'success' | 'error'>('success')

const notify = (message: string, color: 'success' | 'error' = 'success') => {
  snackbarMessage.value = message
  snackbarColor.value = color
  snackbar.value = true
}

const currentPage = ref(1)
const itemsPerPage = ref(25)
const searchQuery = ref('')
const statusFilter = ref<MasterDataStatus | null>(null)
let searchTimeout: ReturnType<typeof setTimeout> | null = null

const STATUS_FILTERS = [{ title: 'All statuses', value: null }, ...STATUS_OPTIONS]

const totalPages = computed(() => Math.ceil(store.total / itemsPerPage.value) || 1)

const fetchItems = async () => {
  try {
    await store.fetchList({
      take: itemsPerPage.value,
      skip: (currentPage.value - 1) * itemsPerPage.value,
      search: searchQuery.value.trim() || undefined,
      status: statusFilter.value ?? undefined,
    })
  }
  catch (error: any) {
    notify(extractApiError(error, 'Failed to load industries'), 'error')
  }
}

const refetchFromFirstPage = () => {
  currentPage.value = 1
  fetchItems()
}

const handleSearch = () => {
  if (searchTimeout)
    clearTimeout(searchTimeout)
  searchTimeout = setTimeout(refetchFromFirstPage, 300)
}

onMounted(async () => {
  await fetchItems()

  // The dialog checks a name against every industry, not only the page shown.
  store.fetchAll().catch(() => null)
})

// ---------------------------------------------------------------------------
// Add and edit, in one dialog
// ---------------------------------------------------------------------------

const editDialog = ref(false)
const editing = ref<Industry | null>(null)
const form = ref<IndustryPayload>({ name: '', status: 'active' })
const formError = ref('')
const isSaving = ref(false)

const duplicate = computed(() => isDuplicateIndustryName(store.all, form.value.name, editing.value?.id))

const nameError = computed(() => {
  if (!formError.value && !form.value.name)
    return ''
  if (!normalizeIndustryName(form.value.name))
    return 'Enter a name'
  if (duplicate.value)
    return 'This industry is already on the list'

  return ''
})

const openAdd = () => {
  editing.value = null
  form.value = { name: '', status: 'active' }
  formError.value = ''
  editDialog.value = true
}

const openEdit = (item: Industry) => {
  editing.value = item
  form.value = { name: item.name, status: item.status }
  formError.value = ''
  editDialog.value = true
}

const save = async () => {
  formError.value = ''
  if (!normalizeIndustryName(form.value.name) || duplicate.value) {
    formError.value = nameError.value || 'Enter a name'

    return
  }

  isSaving.value = true
  try {
    const payload = { ...form.value, name: normalizeIndustryName(form.value.name) }
    if (editing.value)
      await store.update(editing.value.id, payload)
    else
      await store.create(payload)

    notify(editing.value ? 'Industry updated' : 'Industry added')
    editDialog.value = false
    await Promise.all([fetchItems(), store.fetchAll().catch(() => null)])
  }
  catch (error: any) {
    formError.value = extractApiError(error, 'Failed to save the industry')
  }
  finally {
    isSaving.value = false
  }
}

// ---------------------------------------------------------------------------
// Delete: only an industry nobody uses
// ---------------------------------------------------------------------------

const deleteDialog = ref(false)
const itemToDelete = ref<Industry | null>(null)

const confirmDelete = (item: Industry) => {
  itemToDelete.value = item
  deleteDialog.value = true
}

const handleDelete = async () => {
  if (!itemToDelete.value)
    return
  try {
    await store.remove(itemToDelete.value.id)
    notify('Industry deleted')
    deleteDialog.value = false
    itemToDelete.value = null
    await Promise.all([fetchItems(), store.fetchAll().catch(() => null)])
  }
  catch (error: any) {
    notify(extractApiError(error, 'Failed to delete the industry'), 'error')
  }
}
</script>

<template>
  <VRow>
    <VCol cols="12">
      <VCard>
        <VCardTitle class="d-flex align-center justify-space-between flex-wrap gap-2">
          <span>Industries</span>
          <VBtn
            v-if="canManage"
            color="primary"
            @click="openAdd"
          >
            <VIcon
              icon="ri-add-line"
              class="me-1"
            />
            Add Industry
          </VBtn>
        </VCardTitle>

        <VCardText>
          <div class="text-body-2 text-medium-emphasis mb-4">
            The list a customer's or brand's industry is chosen from. Renaming an
            industry renames it on every customer and brand that uses it. An industry in
            use cannot be deleted; set it inactive to stop offering it.
          </div>

          <div class="d-flex flex-wrap gap-4 mb-4">
            <VTextField
              v-model="searchQuery"
              label="Search industries"
              prepend-inner-icon="ri-search-line"
              variant="outlined"
              density="compact"
              clearable
              hide-details
              style="max-inline-size: 320px; min-inline-size: 220px"
              @input="handleSearch"
              @click:clear="searchQuery = ''; handleSearch()"
            />
            <VSelect
              v-model="statusFilter"
              :items="STATUS_FILTERS"
              label="Status"
              density="compact"
              hide-details
              style="max-inline-size: 200px; min-inline-size: 160px"
              @update:model-value="refetchFromFirstPage"
            />
          </div>

          <div
            v-if="store.isLoading"
            class="d-flex justify-center align-center py-8"
          >
            <VProgressCircular
              indeterminate
              color="primary"
            />
          </div>

          <div v-else>
            <VTable>
              <thead>
                <tr>
                  <th class="text-uppercase">
                    Name
                  </th>
                  <th class="text-uppercase">
                    Status
                  </th>
                  <th class="text-uppercase text-end">
                    Customers
                  </th>
                  <th class="text-uppercase text-end">
                    Brands
                  </th>
                  <th
                    v-if="canManage"
                    class="text-uppercase text-center"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in store.items"
                  :key="item.id"
                >
                  <td class="font-weight-medium">
                    {{ item.name }}
                  </td>
                  <td>
                    <VChip
                      size="small"
                      :color="item.status === 'active' ? 'success' : 'secondary'"
                      variant="tonal"
                    >
                      {{ item.status === 'active' ? 'Active' : 'Inactive' }}
                    </VChip>
                  </td>
                  <td class="text-end">
                    {{ item.customer_count }}
                  </td>
                  <td class="text-end">
                    {{ item.brand_count }}
                  </td>
                  <td
                    v-if="canManage"
                    class="text-center text-no-wrap"
                  >
                    <VBtn
                      icon
                      size="small"
                      color="primary"
                      variant="text"
                      :aria-label="`Edit ${item.name}`"
                      @click="openEdit(item)"
                    >
                      <VIcon icon="ri-edit-line" />
                    </VBtn>
                    <VBtn
                      icon
                      size="small"
                      color="error"
                      variant="text"
                      :aria-label="`Delete ${item.name}`"
                      :disabled="!!industryUsage(item)"
                      @click="confirmDelete(item)"
                    >
                      <VIcon icon="ri-delete-bin-line" />
                      <VTooltip
                        v-if="industryUsage(item)"
                        activator="parent"
                        location="top"
                      >
                        In use by {{ industryUsage(item) }}. Set it inactive instead.
                      </VTooltip>
                    </VBtn>
                  </td>
                </tr>
                <tr v-if="store.items.length === 0">
                  <td
                    :colspan="canManage ? 5 : 4"
                    class="text-center text-disabled py-8"
                  >
                    {{ searchQuery || statusFilter ? 'No industry matches.' : 'No industries yet.' }}
                    <span v-if="canManage && !searchQuery && !statusFilter"> Add one to choose it on a customer.</span>
                  </td>
                </tr>
              </tbody>
            </VTable>

            <div
              v-if="store.total > itemsPerPage"
              class="d-flex justify-end mt-4"
            >
              <VPagination
                v-model="currentPage"
                :length="totalPages"
                :total-visible="5"
                density="compact"
                @update:model-value="fetchItems"
              />
            </div>
          </div>
        </VCardText>
      </VCard>
    </VCol>

    <VDialog
      v-model="editDialog"
      max-width="460"
    >
      <VCard>
        <VCardTitle>{{ editing ? 'Edit Industry' : 'Add Industry' }}</VCardTitle>
        <VCardText>
          <VAlert
            v-if="formError && formError !== nameError"
            type="error"
            density="compact"
            class="mb-4"
          >
            {{ formError }}
          </VAlert>
          <VForm @submit.prevent="save">
            <VTextField
              v-model="form.name"
              label="Name"
              autofocus
              :counter="100"
              maxlength="100"
              :error-messages="nameError"
              :hint="editing && industryUsage(editing) ? `Renaming changes it on ${industryUsage(editing)}.` : ''"
              persistent-hint
              :disabled="isSaving"
              class="mb-4"
            />
            <VSelect
              v-model="form.status"
              :items="STATUS_OPTIONS"
              label="Status"
              hint="Inactive industries are not offered for new choices. Customers that already have one keep it."
              persistent-hint
              :disabled="isSaving"
            />
          </VForm>
        </VCardText>
        <VCardActions class="justify-end">
          <VBtn
            variant="outlined"
            :disabled="isSaving"
            @click="editDialog = false"
          >
            Cancel
          </VBtn>
          <VBtn
            color="primary"
            :loading="isSaving"
            @click="save"
          >
            {{ editing ? 'Save' : 'Add' }}
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VDialog
      v-model="deleteDialog"
      max-width="440"
    >
      <VCard>
        <VCardTitle>Confirm Delete</VCardTitle>
        <VCardText>
          Delete "<strong>{{ itemToDelete?.name }}</strong>"? No customer or brand uses it.
        </VCardText>
        <VCardActions class="justify-end">
          <VBtn
            variant="outlined"
            @click="deleteDialog = false"
          >
            Cancel
          </VBtn>
          <VBtn
            color="error"
            @click="handleDelete"
          >
            Delete
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <VSnackbar
      v-model="snackbar"
      :color="snackbarColor"
      :timeout="4000"
    >
      {{ snackbarMessage }}
    </VSnackbar>
  </VRow>
</template>
