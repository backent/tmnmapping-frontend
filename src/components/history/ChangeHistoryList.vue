<script setup lang="ts">
import type { ApiResponse } from '@/types/api'
import type { ChangeEntry } from '@/types/changeHistory'
import {
  changeActor,
  changeFieldLabel,
  changeHow,
  changeRoleLabel,
  formatChangeTime,
  formatChangeValue,
  parseBuildingList,
} from '@/utils/changeHistory'

/**
 * Who changed a price or a sales package, when, and from what to what (2026-11-26).
 *
 * One entry per save, so a form save that touched three fields reads as one entry
 * with three lines. Used by the Prices page's History dialog and the sales package
 * form's History tab; `fetchPage` is the only thing that differs between them.
 */
const props = defineProps<{
  fetchPage: (params: { take: number; skip: number }) => Promise<ApiResponse<ChangeEntry[]>>
}>()

const PAGE_SIZE = 20

const entries = ref<ChangeEntry[]>([])
const total = ref(0)
const isLoading = ref(false)
const failed = ref(false)

const load = async (append = false) => {
  isLoading.value = true
  failed.value = false
  try {
    const response = await props.fetchPage({ take: PAGE_SIZE, skip: append ? entries.value.length : 0 })
    const page = response.data || []

    entries.value = append ? [...entries.value, ...page] : page
    total.value = response.extras?.total ?? entries.value.length
  }
  catch {
    failed.value = true
  }
  finally {
    isLoading.value = false
  }
}

watch(() => props.fetchPage, () => load())
onMounted(() => load())

defineExpose({ reload: () => load() })

const ACTION_COLOURS: Record<string, string> = {
  created: 'success',
  updated: 'info',
  deleted: 'error',
}
</script>

<template>
  <div>
    <div
      v-if="isLoading && !entries.length"
      class="d-flex justify-center py-6"
    >
      <VProgressCircular
        indeterminate
        color="primary"
      />
    </div>

    <div
      v-else-if="failed && !entries.length"
      class="text-disabled py-4"
    >
      Could not load the history.
    </div>

    <div
      v-else-if="!entries.length"
      class="text-disabled py-4"
    >
      No changes recorded yet. Edits made here, and every spreadsheet upload, appear
      in this list. Changes made before 26 Nov 2026 were not recorded.
    </div>

    <template v-else>
      <div class="text-caption text-medium-emphasis mb-3">
        {{ total }} change{{ total === 1 ? '' : 's' }} recorded, newest first
      </div>

      <div
        v-for="entry in entries"
        :key="entry.change_id"
        class="change-entry mb-4"
      >
        <div class="d-flex align-center flex-wrap gap-2 mb-1">
          <span class="font-weight-medium">{{ formatChangeTime(entry.created_at) }}</span>
          <span class="text-disabled">·</span>
          <span>{{ changeActor(entry) }}</span>
          <span
            v-if="entry.actor_name && entry.actor_role && changeRoleLabel(entry.actor_role) !== entry.actor_name"
            class="text-caption text-disabled"
          >
            ({{ changeRoleLabel(entry.actor_role) }})
          </span>
          <span class="text-disabled">·</span>
          <span>{{ changeHow(entry) }}</span>
          <VChip
            :color="ACTION_COLOURS[entry.action] || 'info'"
            size="x-small"
          >
            {{ entry.action }}
          </VChip>
        </div>

        <VTable density="compact">
          <tbody>
            <tr
              v-for="field in entry.fields"
              :key="field.field"
            >
              <td
                class="text-medium-emphasis"
                style="inline-size: 140px;"
              >
                {{ changeFieldLabel(field.field) }}
              </td>

              <!-- The building list stores what was removed and what was added. -->
              <td v-if="field.field === 'buildings'">
                <div v-if="parseBuildingList(field.old_value).length">
                  <span class="text-error">Removed:</span>
                  {{ formatChangeValue(field.field, field.old_value) }}
                </div>
                <div v-if="parseBuildingList(field.new_value).length">
                  <span class="text-success">Added:</span>
                  {{ formatChangeValue(field.field, field.new_value) }}
                </div>
              </td>
              <td v-else-if="entry.action === 'deleted'">
                <span class="text-disabled">{{ formatChangeValue(field.field, field.old_value) }}</span>
                → removed
              </td>
              <td v-else>
                <span
                  v-if="field.old_value"
                  class="text-disabled"
                >
                  {{ formatChangeValue(field.field, field.old_value) }} →
                </span>
                <span class="font-weight-medium">{{ formatChangeValue(field.field, field.new_value) }}</span>
              </td>
            </tr>
          </tbody>
        </VTable>
      </div>

      <div
        v-if="entries.length < total"
        class="d-flex justify-center"
      >
        <VBtn
          variant="tonal"
          size="small"
          :loading="isLoading"
          @click="load(true)"
        >
          Show older changes
        </VBtn>
      </div>
    </template>
  </div>
</template>
