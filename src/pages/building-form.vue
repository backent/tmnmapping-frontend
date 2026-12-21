<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BuildingChangeHistory from '@/components/building/BuildingChangeHistory.vue'
import BuildingPhotos from '@/components/building/BuildingPhotos.vue'
import { getBuildingById, saveBuilding } from '@/http/building'
import type { SaveBuildingRequest } from '@/types/building'
import { extractApiError } from '@/utils/apiError'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

// The route already requires buildings.manage, so this is belt and braces -- but the
// component is reusable, and a read-only caller should not be offered Upload.
const canManage = computed(() => authStore.can('buildings.manage'))

const buildingId = computed(() => Number(route.params.id))

const isLoading = ref(false)
const isSaving = ref(false)

const snackbar = ref(false)
const snackbarMessage = ref('')
const snackbarColor = ref<'success' | 'error'>('success')

const notify = (message: string, color: 'success' | 'error' = 'success') => {
  snackbarMessage.value = message
  snackbarColor.value = color
  snackbar.value = true
}

// What ERP holds for this building. Shown read-only: the ERP sync writes these
// columns on every cycle, so an edit here would be overwritten within half an hour.
interface ErpFields {
  external_building_id: string
  name: string
  iris_code: string
  latitude: number
  longitude: number
  subdistrict: string
  citytown: string
  province: string
  cbd_area: string
  building_type: string
  grade_resource: string
  completion_year: number
  building_status: string
  competitor_presence: boolean
  competitor_exclusive: boolean
  lcd_presence_status: string
  audience: number
  impression: number
  synced_at: string
}

const blankErp = (): ErpFields => ({
  external_building_id: '',
  name: '',
  iris_code: '',
  latitude: 0,
  longitude: 0,
  subdistrict: '',
  citytown: '',
  province: '',
  cbd_area: '',
  building_type: '',
  grade_resource: '',
  completion_year: 0,
  building_status: '',
  competitor_presence: false,
  competitor_exclusive: false,
  lcd_presence_status: '',
  audience: 0,
  impression: 0,
  synced_at: '',
})

const erp = ref<ErpFields>(blankErp())

// The only columns this application owns, and so the only ones the form edits.
const form = ref<SaveBuildingRequest>({
  project_id_iris: '',
  sellable: '',
  connectivity: '',
  resource_type: '',
})

const sellableOptions = [
  { value: 'sell', title: 'Sell' },
  { value: 'not_sell', title: 'Not Sell' },
]

const connectivityOptions = [
  { value: 'online', title: 'Online' },
  { value: 'manual', title: 'Manual' },
  { value: 'not_yet_checked', title: 'Not Yet Checked' },
]

const onMap = computed(() => !!erp.value.latitude && !!erp.value.longitude)

// Shown as stored, not converted. synced_at is a timestamp without a time zone that
// holds the server's local time, but the API renders it with a "Z"; parsing it as
// UTC would put it seven hours out for anyone in WIB.
const lastSynced = computed(() => (erp.value.synced_at || '').replace('T', ' ').slice(0, 16))

const load = async () => {
  isLoading.value = true
  try {
    const response = await getBuildingById(buildingId.value)
    const loaded = response.data

    if (!loaded)
      return

    erp.value = {
      external_building_id: loaded.external_building_id || '',
      name: loaded.name || '',
      iris_code: loaded.iris_code || '',
      latitude: loaded.latitude || 0,
      longitude: loaded.longitude || 0,
      subdistrict: loaded.subdistrict || '',
      citytown: loaded.citytown || '',
      province: loaded.province || '',
      cbd_area: loaded.cbd_area || '',
      building_type: loaded.building_type || '',
      grade_resource: loaded.grade_resource || '',
      completion_year: loaded.completion_year || 0,
      building_status: loaded.building_status || '',
      competitor_presence: !!loaded.competitor_presence,
      competitor_exclusive: !!loaded.competitor_exclusive,
      lcd_presence_status: loaded.lcd_presence_status || '',
      audience: loaded.audience || 0,
      impression: loaded.impression || 0,
      synced_at: loaded.synced_at || '',
    }

    form.value = {
      project_id_iris: loaded.project_id_iris || '',
      sellable: loaded.sellable || '',
      connectivity: loaded.connectivity || '',
      resource_type: loaded.resource_type || '',
    }
  }
  catch (error: any) {
    notify(extractApiError(error, 'Failed to load the building'), 'error')
  }
  finally {
    isLoading.value = false
  }
}

const save = async () => {
  isSaving.value = true
  try {
    await saveBuilding(buildingId.value, {
      project_id_iris: (form.value.project_id_iris || '').trim(),
      sellable: form.value.sellable || '',
      connectivity: form.value.connectivity || '',
      resource_type: (form.value.resource_type || '').trim(),
    })
    notify('Building saved.')
    await load()
  }
  catch (error: any) {
    notify(extractApiError(error, 'Failed to save the building'), 'error')
  }
  finally {
    isSaving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <VCard :loading="isLoading">
      <VCardItem>
        <VCardTitle>{{ erp.name || 'Building' }}</VCardTitle>
        <VCardSubtitle v-if="erp.external_building_id">
          {{ erp.external_building_id }}
        </VCardSubtitle>
        <template #append>
          <VBtn
            variant="text"
            @click="router.push('/buildings')"
          >
            Back
          </VBtn>
        </template>
      </VCardItem>

      <VCardText>
        <!--
          ERP is the source of buildings. The sync rewrites every column below on each
          cycle, so they are shown, not edited: a change has to be made in ERP.
        -->
        <VAlert
          type="info"
          variant="tonal"
          density="compact"
          class="mb-6"
        >
          Building data comes from ERP and is refreshed by the sync. Change it in ERP;
          only the Project link, Sellable, Connectivity and Resource Type are edited here.
          <span v-if="lastSynced"> Last written by the sync: {{ lastSynced }}.</span>
        </VAlert>

        <div class="text-subtitle-1 mb-3">
          Identity
          <VChip
            size="x-small"
            class="ms-2"
          >
            From ERP
          </VChip>
        </div>
        <VRow>
          <VCol
            cols="12"
            md="4"
          >
            <VTextField
              :model-value="erp.external_building_id"
              label="Building Code"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="8"
          >
            <VTextField
              :model-value="erp.name"
              label="Building Name"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <VTextField
              :model-value="erp.iris_code"
              label="IRIS Code"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <VTextField
              :model-value="erp.building_type"
              label="Building Type"
              readonly
            />
          </VCol>
        </VRow>

        <VDivider class="my-6" />

        <div class="text-subtitle-1 mb-1">
          Location
          <VChip
            size="x-small"
            class="ms-2"
          >
            From ERP
          </VChip>
        </div>
        <div
          class="text-caption mb-3"
          :class="onMap ? 'text-disabled' : 'text-warning'"
        >
          {{ onMap ? 'This building appears on the map.' : 'Without both coordinates it stays off the map. Add them in ERP.' }}
        </div>
        <VRow>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.latitude"
              label="Latitude"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.longitude"
              label="Longitude"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.subdistrict"
              label="Subdistrict"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.citytown"
              label="City / Town"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.province"
              label="Province"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.cbd_area"
              label="CBD Area"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.grade_resource"
              label="Grade Resource"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.completion_year || ''"
              label="Completion Year"
              readonly
            />
          </VCol>
        </VRow>

        <VDivider class="my-6" />

        <div class="text-subtitle-1 mb-3">
          Status, competitors and audience
          <VChip
            size="x-small"
            class="ms-2"
          >
            From ERP
          </VChip>
        </div>
        <VRow>
          <VCol
            cols="12"
            md="4"
          >
            <VTextField
              :model-value="erp.building_status"
              label="Building Status"
              hint="The latest Acquisition's workflow state in ERP."
              persistent-hint
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="2"
          >
            <VTextField
              :model-value="erp.competitor_presence ? 'Yes' : 'No'"
              label="Competitor Presence"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="2"
          >
            <VTextField
              :model-value="erp.competitor_exclusive ? 'Yes' : 'No'"
              label="Competitor Exclusive"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="4"
          >
            <VTextField
              :model-value="erp.lcd_presence_status || '—'"
              label="LCD Presence"
              hint="Calculated from Building Status and the two competitor flags."
              persistent-hint
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.audience"
              label="Audience"
              readonly
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              :model-value="erp.impression"
              label="Impressions"
              readonly
            />
          </VCol>
        </VRow>

        <VDivider class="my-6" />

        <div class="text-subtitle-1 mb-3">
          Project and operations
        </div>
        <VRow>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              v-model="form.project_id_iris"
              label="Project ID IRIS"
              hint="An unknown code raises an empty project rather than failing. Blank removes the link."
              persistent-hint
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VSelect
              v-model="form.sellable"
              :items="sellableOptions"
              item-title="title"
              item-value="value"
              label="Sellable"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VSelect
              v-model="form.connectivity"
              :items="connectivityOptions"
              item-title="title"
              item-value="value"
              label="Connectivity"
              clearable
            />
          </VCol>
          <VCol
            cols="12"
            md="3"
          >
            <VTextField
              v-model="form.resource_type"
              label="Resource Type"
            />
          </VCol>
        </VRow>

        <!--
          One URL per slot serves both sources: ours when we host a photo, ERP's
          when we do not. Uploading overrides, removing stops overriding.
        -->
        <VDivider class="my-6" />
        <BuildingPhotos
          :building-id="buildingId"
          :can-manage="canManage"
        />
      </VCardText>

      <VCardActions>
        <VSpacer />
        <VBtn
          variant="text"
          @click="router.push('/buildings')"
        >
          Cancel
        </VBtn>
        <VBtn
          color="primary"
          :loading="isSaving"
          @click="save"
        >
          Save
        </VBtn>
      </VCardActions>
    </VCard>

    <!-- Every change is recorded: what the ERP sync wrote, and what was edited here. -->
    <BuildingChangeHistory
      v-if="buildingId"
      :building-id="buildingId"
    />

    <VSnackbar
      v-model="snackbar"
      :color="snackbarColor"
      location="top end"
    >
      {{ snackbarMessage }}
    </VSnackbar>
  </div>
</template>
