<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import { useQuotationStore } from '@/stores/quotation'
import { useSalesPackageStore } from '@/stores/salespackage'
import { useAuthStore } from '@/stores/auth'
import { getQuotationOwners } from '@/http/user'
import type { QuotationOwner } from '@/types/user'
import { getAllBuildingPrices } from '@/http/buildingprice'
import {
  addBuildings,
  countSelected,
  filterBuildings,
  indexPriceableBuildings,
  removeBuildings,
  sortedUnique,
  toggleBuilding as toggleBuildingId,
} from '@/utils/buildingPicker'
import type { PriceableBuilding } from '@/utils/buildingPicker'
import { useAdvertiserBrandStore } from '@/stores/advertiser'
import { getBrandById, getSalesAssignments } from '@/http/advertiser'
import type { SalesAssignment } from '@/types/advertiser'
import { brandOptionsFrom, customerOptionsFrom } from '@/utils/assignmentOptions'
import type { CurrentPair } from '@/utils/assignmentOptions'
import PricingSummary from '@/components/quotation/PricingSummary.vue'
import PricingBar from '@/components/quotation/PricingBar.vue'
import {
  APPROVER_ROLE_LABELS,
  DISCOUNT_THRESHOLDS,
  approvalBandFor,
  formatIdr,
  trackForOwnerRole,
} from '@/types/quotation'
import { hasBrandContact, mergeBrandContact } from '@/utils/brandContact'
import { ownerLabel } from '@/utils/ownerOptions'
import { DEFAULT_VAT_PERCENT, vatPercentToRate, vatRateToPercent } from '@/utils/vat'
import {
  DEFAULT_PAYMENT_TERMS,
  PAYMENT_TERMS_MAX_LENGTH,
  brandPaymentTerms,
  normalizePaymentTerms,
  paymentTermLines,
  sameTerms,
} from '@/utils/paymentTerms'
import {
  DEFAULT_TERMS_CONDITIONS,
  TERMS_CONDITIONS_MAX_LENGTH,
  brandTermsConditions,
  normalizeTermsConditions,
  termsConditionLines,
} from '@/utils/termsConditions'
import { launchDeadlineNote } from '@/config/quotationDocument'
import {
  SPOTS_DROPDOWN_ITEMS,
  SPOTS_OPTIONS,
  TVC_DURATION_OPTIONS,
  durationLabel,
  parseSpotsChoice,
  rateMultiplier,
  spotsChoiceKey,
  spotsLabel,
  toCampaignNumber,
} from '@/utils/campaignUnits'
import {
  WIZARD_STEPS,
  campaignYearOptions,
  defaultValidUntil,
  isStepReachable,
  selectedBuildings,
  toCalendarDate,
  weeklyBaseTotal,
} from '@/utils/quotationWizard'
import { formatCalendarDate } from '@/utils/date'
import {
  MAX_LINES_PER_SIDE,
  SIDE_LABELS,
  emptyLineIndex,
  formatPercent,
  lineDiscountError,
  lineName,
  newLine,
  sidePayload,
  storedSide,
} from '@/utils/quotationLines'
import type { ApprovalTrack, QuotationPayload, SelectionKind, SelectionPayload } from '@/types/quotation'
import { extractApiError } from '@/utils/apiError'

const route = useRoute()
const router = useRouter()
const { mdAndUp } = useDisplay()
const store = useQuotationStore()
const authStore = useAuthStore()
const brandStore = useAdvertiserBrandStore()
const salesPackageStore = useSalesPackageStore()

const isEdit = computed(() => !!route.params.id)
const quotationId = computed(() => (isEdit.value ? Number(route.params.id) : null))

const STEPS = WIZARD_STEPS
const STEP = { client: 0, placement: 1, bonus: 2, campaign: 3, terms: 4, review: 5 } as const

const step = ref<number>(STEP.client)

// The furthest step a new quotation has reached; every step up to it stays open.
const furthest = ref<number>(STEP.client)

// Set by a Next that was refused, so the step shows what is missing in place rather
// than in a toast that disappears. Cleared whenever the step changes.
const showErrors = ref(false)

watch(step, value => {
  furthest.value = Math.max(furthest.value, value)
  showErrors.value = false
})

const canReach = (index: number) => isStepReachable(index, furthest.value, isEdit.value)

const goTo = (index: number) => {
  if (canReach(index))
    step.value = index
}

// The stepper numbers its steps by their value, so it counts from 1 while the
// steps themselves are indexed from 0.
const stepperValue = computed({
  get: () => step.value + 1,
  set: (value: number) => goTo(value - 1),
})

const snackbar = ref(false)
const snackbarMessage = ref('')
const snackbarColor = ref<'success' | 'error'>('success')
const errorMessage = ref('')

const pricingSheet = ref(false)

const today = toCalendarDate(new Date())

const form = ref({
  customer_id: null as number | null,
  brand_id: null as number | null,
  attention_to: '',
  job_title: '',
  contact_phone: '',
  contact_email: '',
  discount: 0,
  tax_rate: DEFAULT_VAT_PERCENT / 100,
  valid_until: defaultValidUntil(),
  campaign_year: new Date().getFullYear(),
  payment_terms: DEFAULT_PAYMENT_TERMS,
  terms_conditions: DEFAULT_TERMS_CONDITIONS,
})

/**
 * Terms of payment come from the brand's (2026-11-27; the customer's at first): its
 * own, or the standard wording when it has none. Read-only in the form since
 * 2026-12-01: to change them, edit the brand. A saved draft whose terms differ from
 * its brand's keeps them, with "Use the brand's terms" to replace them.
 *
 * brandTerms is what the chosen brand has; prefilledTerms is what was last put in the
 * field automatically. Choosing another brand replaces the field only while it still
 * holds what was prefilled, so terms the seller typed are never overwritten.
 */
const brandTerms = ref(DEFAULT_PAYMENT_TERMS)
const prefilledTerms = ref(DEFAULT_PAYMENT_TERMS)
const brandTermsName = ref('')
const brandHasOwnTerms = ref(false)

// Terms & conditions come from the brand the same way (2026-12-23), and are
// read-only here too: prefilled from the brand, kept on a saved draft.
const brandConditions = ref(DEFAULT_TERMS_CONDITIONS)
const prefilledConditions = ref(DEFAULT_TERMS_CONDITIONS)
const brandHasOwnConditions = ref(false)

// Loading a saved quotation sets its brand; its stored terms must stay as they are.
let keepTermsOnNextBrand = false
let termsRequest = 0

const loadBrandTerms = async (brandId: number | null) => {
  const request = ++termsRequest
  const keep = keepTermsOnNextBrand

  keepTermsOnNextBrand = false

  let own = ''
  let ownConditions = ''
  let name = ''
  if (brandId) {
    try {
      const response = await getBrandById(brandId)

      own = response.data?.payment_terms ?? ''
      ownConditions = response.data?.terms_conditions ?? ''
      name = response.data?.name ?? ''
    }
    catch {
      // Unreadable: keep the standard wording as the reference.
    }
  }
  if (request !== termsRequest)
    return

  const terms = brandPaymentTerms(own)
  const conditions = brandTermsConditions(ownConditions)

  brandTerms.value = terms
  brandTermsName.value = name
  brandHasOwnTerms.value = !!normalizePaymentTerms(own)
  brandConditions.value = conditions
  brandHasOwnConditions.value = !!normalizeTermsConditions(ownConditions)

  if (keep) {
    prefilledTerms.value = form.value.payment_terms
    prefilledConditions.value = form.value.terms_conditions

    return
  }
  if (sameTerms(form.value.payment_terms, prefilledTerms.value)) {
    form.value.payment_terms = terms
    prefilledTerms.value = terms
  }
  if (sameTerms(form.value.terms_conditions, prefilledConditions.value)) {
    form.value.terms_conditions = conditions
    prefilledConditions.value = conditions
  }
}

watch(() => form.value.brand_id, id => loadBrandTerms(id))

// Differs from the brand's terms: changed for this quotation only.
const paymentTermsCustom = computed(() => !sameTerms(form.value.payment_terms, brandTerms.value))

const paymentTermsSource = computed(() => {
  if (!form.value.brand_id)
    return 'Choose a brand first: the terms come from that brand.'
  if (paymentTermsCustom.value)
    return `Saved earlier and different from ${brandTermsName.value || 'this brand'}'s terms. Use the brand's terms to replace them.`
  if (brandHasOwnTerms.value)
    return `Taken from the terms set on ${brandTermsName.value || 'this brand'}. To change them, edit the brand.`

  return `${brandTermsName.value || 'This brand'} has no terms of its own, so this is the standard wording. To change them, edit the brand.`
})

const paymentTermsError = computed(() => {
  if (!normalizePaymentTerms(form.value.payment_terms))
    return 'No payment terms. Use the brand\'s terms'
  if (form.value.payment_terms.length > PAYMENT_TERMS_MAX_LENGTH)
    return `Keep the payment terms under ${PAYMENT_TERMS_MAX_LENGTH} characters`

  return ''
})

const resetPaymentTerms = () => {
  form.value.payment_terms = brandTerms.value
}

// Terms & conditions: the same source, error and reset as the payment terms.
const conditionsCustom = computed(() => !sameTerms(form.value.terms_conditions, brandConditions.value))

const conditionsSource = computed(() => {
  if (!form.value.brand_id)
    return 'Choose a brand first: the terms & conditions come from that brand.'
  if (conditionsCustom.value)
    return `Saved earlier and different from ${brandTermsName.value || 'this brand'}'s terms & conditions. Use the brand's to replace them.`
  if (brandHasOwnConditions.value)
    return `Taken from the terms & conditions set on ${brandTermsName.value || 'this brand'}. To change them, edit the brand.`

  return `${brandTermsName.value || 'This brand'} has no terms & conditions of its own, so this is the standard wording. To change them, edit the brand.`
})

const conditionsError = computed(() => {
  if (!normalizeTermsConditions(form.value.terms_conditions))
    return 'No terms & conditions. Use the brand\'s'
  if (form.value.terms_conditions.length > TERMS_CONDITIONS_MAX_LENGTH)
    return `Keep the terms & conditions under ${TERMS_CONDITIONS_MAX_LENGTH} characters`

  return ''
})

const resetConditions = () => {
  form.value.terms_conditions = brandConditions.value
}

/**
 * Proxy entry: an admin raising a quotation on a seller's behalf. Only admins get
 * the field. Other users may proxy only for the sellers on their allow-list, which
 * no endpoint exposes yet, so offering them a list of everyone would invite refusals.
 * The owner is fixed once saved -- the server ignores it on update -- so it is only
 * offered on a new quotation.
 */
const salesOwnerId = ref<number | null>(null)
const canChooseOwner = computed(() => authStore.isQuotationAdmin && !isEdit.value)

/** Who may own a quotation, from `GET /quotation-owners`: names only. */
const owners = ref<QuotationOwner[]>([])

const ownerOptions = computed(() => [
  { title: `Me (${authStore.currentUser?.name ?? 'you'})`, value: null as number | null },
  ...owners.value
    .filter(u => u.id !== authStore.currentUser?.id)
    .map(u => ({ title: ownerLabel(u), value: u.id as number | null })),
])

/**
 * VAT as the seller types it: 11 means 11%.
 *
 * `form.tax_rate` keeps the fraction the API expects (0.11) and only changes when
 * this holds a usable percentage, so a half-typed or cleared field never reaches the
 * server. Previously the field took the fraction directly, and clearing it sent ""
 * to a Go float64, which failed with a 500.
 */
const vatPercent = ref<number | string>(vatRateToPercent(form.value.tax_rate))

watch(vatPercent, value => {
  const rate = vatPercentToRate(value)
  if (rate !== null)
    form.value.tax_rate = rate
})

// Loading an existing quotation replaces the form; the field follows the stored rate.
watch(() => form.value.tax_rate, rate => {
  if (vatPercentToRate(vatPercent.value) !== rate)
    vatPercent.value = vatRateToPercent(rate)
})

const vatError = computed(() => (vatPercentToRate(vatPercent.value) === null
  ? 'VAT must be more than 0% and at most 100%'
  : ''))

// A quotation that is already out of date when sent cannot be accepted. An edited
// quotation whose validity has passed has to be given a new date before it goes out.
const validUntilError = computed(() => {
  if (!form.value.valid_until)
    return 'Choose the date this quotation is valid until'
  if (form.value.valid_until < today)
    return 'The validity date has passed. Choose today or later'

  return ''
})

const yearOptions = computed(() => campaignYearOptions(new Date().getFullYear(), form.value.campaign_year))

// Every Placement line has its own discount (2026-11-30), and the quotation is approved
// on the whole deal's: (total gross − total nett) / total gross, the free bonus
// included. Only the server works it out, from the preview; until it answers, the
// stored figure of an edited quotation stands in.
const approvalDiscount = computed(() =>
  store.preview?.approval?.discount
  ?? store.preview?.pricing?.effective_discount_rate
  ?? (isEdit.value ? store.currentItem?.discount ?? 0 : 0))

// Where that discount sits on the 0-100 meter.
const meterPosition = computed(() => Math.min(Math.max(approvalDiscount.value, 0), 100))

const durationOptions = TVC_DURATION_OPTIONS.map(value => ({ title: durationLabel(value), value }))

// One dropdown for spots (2026-11-15): each entry is a frequency on a base, so 180
// appears twice, as 60 × 3 and as 90 × 2.
const spotsOptions = SPOTS_DROPDOWN_ITEMS

const spotsValue = (selection: SelectionPayload) => spotsChoiceKey(selection.spots, selection.spots_base)

const setSpots = (selection: SelectionPayload, key: string) => {
  const choice = parseSpotsChoice(key)
  if (!choice)
    return
  selection.spots = choice.spots
  selection.spots_base = choice.base
}

const rateMultiplierFor = (selection: SelectionPayload) =>
  rateMultiplier(selection.tvc_duration_seconds, selection.spots, selection.spots_base)

const MODE_OPTIONS = [
  { value: 'building' as const, label: 'Individual buildings' },
  { value: 'package' as const, label: 'Sales package' },
]

// Each side is a list of lines (2026-11-27): one package, or a group of buildings,
// each with its own campaign values. Placement is required; bonus is optional and
// starts off. Each side starts with one empty line.
const placement = ref<SelectionPayload[]>([newLine()])

const wantsBonus = ref(false)

const bonus = ref<SelectionPayload[]>([newLine()])

// A Placement line whose discount the server would refuse, which also stops a save.
const lineDiscountsInvalid = computed(() => placement.value.some(line => lineDiscountError(line.discount) !== ''))

const priceableBuildings = ref<PriceableBuilding[]>([])
const buildingSearch = ref('')
const typeFilter = ref<string[]>([])
const cityFilter = ref<string[]>([])

// Which side of the quotation the picker is editing. The Placement step edits
// placement, the Bonus step edits bonus; they share one picker, which edits one line
// of that side at a time.
const activeKind = computed<SelectionKind>(() => (step.value === STEP.placement ? 'placement' : 'bonus'))

const activeLines = computed(() => (activeKind.value === 'placement' ? placement.value : bonus.value))

const activeLineIndex = ref<Record<SelectionKind, number>>({ placement: 0, bonus: 0 })

const activeIndex = computed({
  get: () => Math.min(activeLineIndex.value[activeKind.value], activeLines.value.length - 1),
  set: (index: number) => { activeLineIndex.value[activeKind.value] = index },
})

const activeSelection = computed(() => activeLines.value[activeIndex.value])

// A new line starts in the mode and with the campaign values of the line the seller
// is on: the next package usually runs the same way.
const addLine = () => {
  const lines = activeLines.value
  if (lines.length >= MAX_LINES_PER_SIDE)
    return
  lines.push(newLine(activeSelection.value))
  activeIndex.value = lines.length - 1
}

const removeLine = (index: number) => {
  const lines = activeLines.value
  if (lines.length <= 1)
    return
  lines.splice(index, 1)
  if (activeIndex.value >= index && activeIndex.value > 0)
    activeIndex.value -= 1
}

// A Set, because membership is asked once per rendered row. `includes` on the id
// array made selecting buildings quadratic.
const activeIds = computed(() => new Set(activeSelection.value.building_ids ?? []))

const catalogue = computed(() => new Map(priceableBuildings.value.map(b => [b.building_id, b])))

const typeOptions = computed(() =>
  sortedUnique(priceableBuildings.value.map(b => b.building_type)))

const cityOptions = computed(() =>
  sortedUnique(priceableBuildings.value.map(b => b.citytown)))

const hasBuildingFilter = computed(() =>
  !!buildingSearch.value?.trim() || typeFilter.value.length > 0 || cityFilter.value.length > 0)

const clearBuildingFilters = () => {
  buildingSearch.value = ''
  typeFilter.value = []
  cityFilter.value = []
}

/**
 * The seller's usable assignments: brands they are the current PIC of, active and not
 * expired. Customer and brand are chosen only from these -- the server refuses any
 * other pair on create. Loaded for the quotation's owner: the chosen sales owner when
 * an admin enters on someone's behalf, otherwise the signed-in user, and on edit the
 * quotation's own owner.
 */
const assignments = ref<SalesAssignment[]>([])
const assignmentsLoading = ref(false)

// Until the first load answers, an empty list means "not known yet", not "none".
const assignmentsLoaded = ref(false)

const assignmentOwnerId = computed<number | null>(() => {
  if (isEdit.value)
    return store.currentItem?.sales_user_id ?? null

  return salesOwnerId.value ?? authStore.currentUser?.id ?? null
})

/** On edit, the pair the draft already has stays selectable even if it has expired. */
const currentPair = computed<CurrentPair | null>(() => {
  const q = isEdit.value ? store.currentItem : null

  return q ? { customer_id: q.customer_id, customer_name: q.customer_name, brand_id: q.brand_id, brand_name: q.brand_name } : null
})

const loadAssignments = async () => {
  const ownerId = assignmentOwnerId.value
  if (!ownerId) {
    assignments.value = []

    return
  }
  assignmentsLoading.value = true
  try {
    const response = await getSalesAssignments({
      take: 1000, skip: 0, orderBy: 'customer_name', orderDirection: 'ASC', sales_user_id: ownerId, usable: true,
    })

    assignments.value = response.data || []
  }
  catch {
    assignments.value = []
  }
  finally {
    assignmentsLoading.value = false
    assignmentsLoaded.value = true
  }
}

const customerOptions = computed(() => customerOptionsFrom(assignments.value, currentPair.value))

const brandOptions = computed(() => brandOptionsFrom(assignments.value, form.value.customer_id, currentPair.value))

const noAssignmentsHint = computed(() => {
  if (!assignmentsLoaded.value || assignmentsLoading.value || customerOptions.value.length > 0)
    return ''

  return salesOwnerId.value
    ? 'This sales owner holds no active brand. Ask an admin to assign one.'
    : 'You hold no active brand. Ask an admin to assign one.'
})

// An admin switching the sales owner gets that owner's brands; a pair the new owner
// does not hold is cleared rather than left to fail on save.
watch(salesOwnerId, async () => {
  await loadAssignments()
  if (form.value.customer_id && !customerOptions.value.some(c => c.value === form.value.customer_id))
    form.value.customer_id = null
  if (form.value.brand_id && !brandOptions.value.some(b => b.value === form.value.brand_id))
    form.value.brand_id = null
})

const selectedBrand = computed(() =>
  brandStore.items.find(b => b.id === form.value.brand_id) ?? null)

/**
 * Prefill the contact from the brand when one is chosen.
 *
 * The brand holds the master contact so nobody retypes the same person for every
 * campaign, but the quotation keeps its own copy — the document prints what was
 * agreed, not whatever the brand says today.
 *
 * Only blank fields are filled. A seller who has already typed a different contact,
 * or is editing a quotation that was sent to someone else, must not have it
 * overwritten by switching brand back and forth.
 */
const applyBrandContact = (force = false) => {
  Object.assign(form.value, mergeBrandContact(form.value, selectedBrand.value, force))
}

const brandContactMissing = computed(() =>
  !!selectedBrand.value && !hasBrandContact(selectedBrand.value))

watch(() => form.value.brand_id, () => applyBrandContact())

/**
 * Drop the brand when it does not belong to the newly chosen customer.
 *
 * Without this the wizard kept a brand from the previous customer: it vanished from
 * the dropdown but stayed in the payload, and the contact stayed prefilled from it.
 * The server refuses the mismatch on save, but only after the seller has filled in
 * the rest of the quotation.
 *
 * Deliberately conditional rather than a blanket reset: loading an existing quotation
 * sets customer and brand together, and a blanket reset would wipe the brand it just
 * loaded.
 */
watch(() => form.value.customer_id, () => {
  if (!form.value.brand_id)
    return

  const stillValid = brandOptions.value.some(b => b.value === form.value.brand_id)

  if (!stillValid)
    form.value.brand_id = null
})

// Only a package that carries its own price can be quoted -- the rest would be
// refused on submit. Inactive packages are not offered either.
const packageOptions = computed(() =>
  salesPackageStore.packages
    .filter(p => p.status !== 'inactive' && p.price_idr_per_week > 0)
    .map(p => ({
      title: `${p.name} — ${formatIdr(p.price_idr_per_week)}/wk`,
      value: p.id,
    })))

const packageName = (id?: number) =>
  salesPackageStore.packages.find(p => p.id === id)?.name ?? 'No package chosen'

/**
 * Every building matching the current filters — not a truncated page of them.
 *
 * The list used to be sliced to 60, which is why "select all" has to be built on
 * this array rather than on what is rendered: selecting only the visible 60 while
 * claiming to select the match is the one behaviour worth ruling out. Rendering is
 * kept cheap by virtual scrolling instead of by truncating.
 */
const filteredBuildings = computed(() => filterBuildings(priceableBuildings.value, {
  term: buildingSearch.value,
  types: typeFilter.value,
  cities: cityFilter.value,
}))

const visibleIds = computed(() => new Set(filteredBuildings.value.map(b => b.building_id)))

// The selected-buildings panel lists every selection, including ones the filter
// hides, so a selection never goes out of sight.
const selectedList = computed(() =>
  selectedBuildings(activeSelection.value.building_ids ?? [], catalogue.value, visibleIds.value))

const selectedBaseTotal = computed(() => weeklyBaseTotal(selectedList.value))

const selectedCount = computed(() => activeSelection.value.building_ids?.length ?? 0)

const selectedInFilter = computed(() =>
  countSelected(filteredBuildings.value, activeIds.value))

const allFilteredSelected = computed(() =>
  filteredBuildings.value.length > 0 && selectedInFilter.value === filteredBuildings.value.length)

// One array rebuild per action, not one per building. Each of these assigns
// building_ids exactly once, so the deep watcher fires a single pricing preview
// however many buildings the seller just took.
const toggleBuilding = (buildingId: number, on: boolean) => {
  activeSelection.value.building_ids = toggleBuildingId(
    activeSelection.value.building_ids ?? [], buildingId, on)
}

const selectAllFiltered = () => {
  activeSelection.value.building_ids = addBuildings(
    activeSelection.value.building_ids ?? [], filteredBuildings.value)
}

const deselectAllFiltered = () => {
  activeSelection.value.building_ids = removeBuildings(
    activeSelection.value.building_ids ?? [], filteredBuildings.value)
}

const clearSelection = () => {
  activeSelection.value.building_ids = []
}

const notify = (message: string, color: 'success' | 'error' = 'success') => {
  snackbarMessage.value = message
  snackbarColor.value = color
  snackbar.value = true
}

/** What a line holds, in a few words: "42 buildings" or the package's name. */
const selectionLabel = (selection: SelectionPayload) => {
  if (selection.mode === 'package')
    return packageName(selection.sales_package_id)

  const n = selection.building_ids?.length ?? 0

  return `${n} building${n === 1 ? '' : 's'}`
}

/**
 * What is wrong with one side's campaign, named so the message can say which side.
 *
 * Bonus was previously unchecked entirely, so an empty bonus duration only failed at
 * save — as a 500.
 */
const campaignError = (selection: SelectionPayload, label: string, kind: SelectionKind): string => {
  if (kind === 'placement' && lineDiscountError(selection.discount))
    return `${label}: discount must be between 0 and 100%`

  if (toCampaignNumber(selection.weeks) < 1)
    return `${label}: campaign duration must be at least one week`

  if (rateMultiplier(selection.tvc_duration_seconds, selection.spots, selection.spots_base) === 0) {
    return `${label}: choose a TVC duration of ${TVC_DURATION_OPTIONS.join('/')}s `
      + `and ${SPOTS_OPTIONS.join('/')} spots`
  }

  return ''
}

// Ask the server to price. Debounced, because this fires on every keystroke of the
// discount field.
let previewTimeout: ReturnType<typeof setTimeout> | null = null

const refreshPreview = () => {
  if (previewTimeout)
    clearTimeout(previewTimeout)

  previewTimeout = setTimeout(async () => {
    try {
      await store.refreshPreview({
        // Every line sends its own discount; this is only what a line without one takes.
        discount: 0,
        tax_rate: form.value.tax_rate,

        // The owner's role picks the approval track (2026-11-15); ignored by the
        // server unless a quotation admin is entering it for someone else.
        sales_user_id: assignmentOwnerId.value,
        placement: sidePayload(placement.value),
        bonus: wantsBonus.value ? sidePayload(bonus.value) : [],
      })
      errorMessage.value = ''
    }
    catch (error: any) {
      errorMessage.value = extractApiError(error, 'Could not price this selection')
    }
  }, 300)
}

watch([placement, bonus, wantsBonus, () => form.value.tax_rate, assignmentOwnerId],
  refreshPreview, { deep: true })

const loadReferenceData = async () => {
  // Customers come from the seller's assignments; brands are still loaded for the
  // contact they carry.
  const [, buildings] = await Promise.all([
    brandStore.fetchList({ take: 1000, skip: 0, orderBy: 'name', orderDirection: 'ASC' }),
    getAllBuildingPrices(),
    salesPackageStore.fetchSalesPackages({ take: 1000, skip: 0 }),
    canChooseOwner.value
      ? getQuotationOwners().then(r => { owners.value = r.data || [] }).catch(() => null)
      : null,
  ])

  priceableBuildings.value = indexPriceableBuildings(buildings.data || [])
}

onMounted(async () => {
  // The seller's brands do not wait on the building prices, the slowest load here.
  await Promise.all([loadReferenceData(), isEdit.value ? null : loadAssignments()])

  if (isEdit.value && quotationId.value) {
    await store.fetchById(quotationId.value)

    // The owner is known only now; the draft's own pair is kept by currentPair.
    await loadAssignments()

    const q = store.currentItem
    if (q) {
      keepTermsOnNextBrand = true
      form.value = {
        customer_id: q.customer_id,
        brand_id: q.brand_id,
        attention_to: q.attention_to,
        job_title: q.job_title,
        contact_phone: q.contact_phone,
        contact_email: q.contact_email,
        discount: q.discount,
        tax_rate: q.tax_rate,

        // Older backends sent a timestamp; the date is the first ten characters.
        valid_until: (q.valid_until || '').slice(0, 10) || defaultValidUntil(),
        campaign_year: q.campaign_year || new Date().getFullYear(),
        payment_terms: q.payment_terms || DEFAULT_PAYMENT_TERMS,
        terms_conditions: q.terms_conditions || DEFAULT_TERMS_CONDITIONS,
      }

      const placementLines = storedSide(q.selections, 'placement')
      if (placementLines.length)
        placement.value = placementLines

      const bonusLines = storedSide(q.selections, 'bonus')
      if (bonusLines.length) {
        wantsBonus.value = true
        bonus.value = bonusLines
      }

      refreshPreview()
    }
  }
})

onUnmounted(() => store.clearCurrent())

/** What a side still lacks: the first line with nothing chosen, named when there are several. */
const sideError = (kind: SelectionKind): string => {
  const lines = kind === 'placement' ? placement.value : bonus.value
  const empty = emptyLineIndex(lines)
  if (empty < 0)
    return ''
  if (lines.length > 1)
    return `${lineName(kind, empty, lines.length)}: choose at least one building or a package, or remove the line`

  return kind === 'placement'
    ? 'Choose at least one building, or a package'
    : 'Choose a bonus selection, or turn Bonus off'
}

/** Every line whose campaign values the seller sets, in order: Placement, then Bonus if on. */
const campaignRows = computed(() => [
  ...placement.value.map((model, index) => ({
    key: `placement-${index}`,
    kind: 'placement' as SelectionKind,
    label: lineName('placement', index, placement.value.length),
    model,
  })),
  ...(wantsBonus.value
    ? bonus.value.map((model, index) => ({
      key: `bonus-${index}`,
      kind: 'bonus' as SelectionKind,
      label: lineName('bonus', index, bonus.value.length),
      model,
    }))
    : []),
])

// Each step names what must be true before moving on, so the message can say which.
const errorForStep = (index: number): string => {
  switch (index) {
    case STEP.client:
      if (!form.value.customer_id)
        return 'Choose a customer'
      if (!form.value.brand_id)
        return 'Choose a brand'

      return ''
    case STEP.placement:
      return sideError('placement')
    case STEP.bonus:
      return wantsBonus.value ? sideError('bonus') : ''
    case STEP.campaign:
      return campaignRows.value.map(row => campaignError(row.model, row.label, row.kind)).find(Boolean) ?? ''
    case STEP.terms:
      return vatError.value || validUntilError.value || paymentTermsError.value || conditionsError.value
    default:
      return ''
  }
}

const stepError = computed(() => errorForStep(step.value))

// The first step that is not ready, so Submit on Review can send the seller straight
// to it. An edited quotation can reach Review with any step open.
const firstInvalidStep = computed(() =>
  [STEP.client, STEP.placement, STEP.bonus, STEP.campaign, STEP.terms].find(i => errorForStep(i)) ?? null)

const next = () => {
  if (stepError.value) {
    showErrors.value = true

    // Open the line that is missing something, so the seller lands on it.
    if (step.value === STEP.placement || step.value === STEP.bonus) {
      const empty = emptyLineIndex(activeLines.value)
      if (empty >= 0)
        activeIndex.value = empty
    }

    return
  }
  step.value = Math.min(step.value + 1, STEPS.length - 1)
}

const previous = () => {
  if (step.value === STEP.client)
    router.push({ name: 'quotations' })
  else
    step.value -= 1
}

// A draft can be saved from any step once it has a customer and a brand, which is
// all the server requires of one; the rest is checked on submit.
const canSaveDraft = computed(() =>
  !!form.value.customer_id && !!form.value.brand_id && !lineDiscountsInvalid.value && !vatError.value)

const save = async (thenSubmit: boolean) => {
  errorMessage.value = ''

  if (thenSubmit && firstInvalidStep.value !== null) {
    step.value = firstInvalidStep.value
    await nextTick()
    showErrors.value = true

    return
  }

  try {
    // Narrow the two ids the payload requires. The wizard cannot reach save
    // without them, but the state models "not chosen yet" as null.
    const customerId = form.value.customer_id
    const brandId = form.value.brand_id
    if (!customerId || !brandId) {
      errorMessage.value = 'Choose a customer and a brand'

      return
    }

    const payload: QuotationPayload = {
      ...form.value,
      valid_until: form.value.valid_until || undefined,
      payment_terms: normalizePaymentTerms(form.value.payment_terms),
      terms_conditions: normalizeTermsConditions(form.value.terms_conditions),

      // Every line sends its own discount (2026-11-30); the server works the
      // quotation's out from them.
      discount: 0,
      customer_id: customerId,
      brand_id: brandId,
      placement: sidePayload(placement.value),
      bonus: wantsBonus.value ? sidePayload(bonus.value) : [],
      ...(canChooseOwner.value && salesOwnerId.value ? { sales_owner_user_id: salesOwnerId.value } : {}),
    }

    const response = isEdit.value && quotationId.value
      ? await store.update(quotationId.value, payload)
      : await store.create(payload)

    const id = response.data?.id
    if (!id)
      throw new Error('no id returned')

    if (thenSubmit)
      await store.submit(id)

    router.push({ name: 'quotation-detail', params: { id: String(id) } })
  }
  catch (error: any) {
    errorMessage.value = extractApiError(error, 'Failed to save the quotation')
    notify(errorMessage.value, 'error')
  }
}

const previewApproval = computed(() => store.preview?.approval ?? null)
const previewBand = computed(() => approvalBandFor(previewApproval.value))

/**
 * The owner's approval track, for the discount meter (2026-11-15). The server's
 * preview says it once something is selected; until then it follows the owner's role.
 */
const ownerTrack = computed<ApprovalTrack>(() => {
  if (previewApproval.value?.approval_track)
    return previewApproval.value.approval_track
  if (isEdit.value)
    return store.currentItem?.approval_track ?? 'sales'

  const ownerRole = salesOwnerId.value
    ? owners.value.find(o => o.id === salesOwnerId.value)?.role
    : authStore.currentUser?.role

  return trackForOwnerRole(ownerRole)
})

const customerTitle = computed(() => customerOptions.value.find(c => c.value === form.value.customer_id)?.title ?? '—')
const brandTitle = computed(() => brandOptions.value.find(b => b.value === form.value.brand_id)?.title ?? '—')
const ownerTitle = computed(() => ownerOptions.value.find(o => o.value === salesOwnerId.value)?.title ?? '—')

const campaignLine = (selection: SelectionPayload, kind: SelectionKind) => {
  const discount = kind === 'placement' ? `${formatPercent(Number(selection.discount) || 0)} discount` : 'free'

  return `${durationLabel(selection.tvc_duration_seconds)} · ${spotsLabel(selection.spots, selection.spots_base)} · ${selection.weeks} wk · ${discount}`
}
</script>

<template>
  <div>
    <VRow class="mb-2">
      <VCol
        cols="12"
        class="d-flex align-center flex-wrap gap-2"
      >
        <VBtn
          icon
          variant="text"
          aria-label="Back to quotations"
          @click="router.push({ name: 'quotations' })"
        >
          <VIcon icon="ri-arrow-left-s-line" />
        </VBtn>
        <span class="text-h4">{{ isEdit ? 'Edit' : 'New' }} Quotation</span>
        <VChip
          v-if="isEdit && store.currentItem"
          size="small"
          variant="outlined"
        >
          {{ store.currentItem.quote_number }}
        </VChip>
        <VChip
          v-else-if="!isEdit"
          size="small"
          variant="outlined"
        >
          Not saved yet
        </VChip>
        <VSpacer />
        <VBtn
          v-if="step !== STEP.review"
          variant="outlined"
          :disabled="!canSaveDraft"
          :loading="store.isSubmitting"
          @click="save(false)"
        >
          Save draft
        </VBtn>
      </VCol>
    </VRow>

    <VRow>
      <VCol
        cols="12"
        md="8"
      >
        <VCard>
          <!--
            Steps already reached stay clickable; on an existing quotation they all
            are. Using the stepper's header only: the step content below is ours.
          -->
          <VStepper
            v-model="stepperValue"
            flat
            hide-actions
            :mobile="!mdAndUp"
            class="wizard-stepper"
          >
            <VStepperHeader>
              <template
                v-for="(label, index) in STEPS"
                :key="label"
              >
                <VDivider v-if="index > 0" />
                <VStepperItem
                  :value="index + 1"
                  :title="label"
                  :complete="index !== step && (isEdit || index < furthest) && !errorForStep(index)"
                  :editable="index !== step && canReach(index)"
                  :error="showErrors && index === step && !!stepError"
                  color="primary"
                />
              </template>
            </VStepperHeader>
          </VStepper>
          <!-- On a phone the stepper shows numbers only, so the step is named here. -->
          <div
            v-if="!mdAndUp"
            class="text-body-2 px-4 pb-3"
          >
            Step {{ step + 1 }} of {{ STEPS.length }} · <strong>{{ STEPS[step] }}</strong>
          </div>

          <VDivider />

          <VCardText>
            <VAlert
              v-if="errorMessage"
              type="error"
              class="mb-4"
            >
              {{ errorMessage }}
            </VAlert>

            <!-- What stops this step, shown in place once Next has been tried. -->
            <VAlert
              v-if="showErrors && stepError && step !== STEP.client && step !== STEP.terms"
              type="error"
              variant="tonal"
              density="compact"
              class="mb-4"
            >
              {{ stepError }}
            </VAlert>

            <!-- 1. Client -->
            <div v-if="step === STEP.client">
              <VAutocomplete
                v-if="canChooseOwner"
                v-model="salesOwnerId"
                :items="ownerOptions"
                label="Sales owner"
                hint="Who this quotation is for. Leave it as you unless you are entering it for a seller."
                persistent-hint
                class="mb-4"
              />
              <VAutocomplete
                v-model="form.customer_id"
                :items="customerOptions"
                label="Customer"
                :loading="assignmentsLoading"
                :error-messages="showErrors && !form.customer_id ? 'Choose a customer' : ''"
                :hint="noAssignmentsHint || 'Brands the sales owner is the active PIC of'"
                persistent-hint
                class="mb-4"
                @update:model-value="form.brand_id = null"
              />
              <VAutocomplete
                v-model="form.brand_id"
                :items="brandOptions"
                label="Brand"
                :disabled="!form.customer_id"
                :hint="form.customer_id ? '' : 'Choose a customer first'"
                :error-messages="showErrors && form.customer_id && !form.brand_id ? 'Choose a brand' : ''"
                persistent-hint
                class="mb-4"
              />
              <VDivider class="mb-4" />
              <div class="d-flex align-center flex-wrap gap-2 mb-2">
                <div class="text-subtitle-2">
                  Quotation contact
                </div>
                <VSpacer />
                <!--
                  Prefilled from the brand, and still editable: the quotation keeps
                  its own copy, so this document prints what was agreed even if the
                  brand's contact changes later.
                -->
                <VBtn
                  v-if="selectedBrand && !brandContactMissing"
                  size="small"
                  variant="text"
                  @click="applyBrandContact(true)"
                >
                  <VIcon
                    icon="ri-refresh-line"
                    class="me-1"
                  />
                  Reset to brand contact
                </VBtn>
              </div>

              <VAlert
                v-if="brandContactMissing"
                type="warning"
                variant="tonal"
                density="compact"
                class="mb-3"
              >
                This brand has no contact saved yet, so nothing was prefilled. Add one
                under Brands to reuse it on every quotation.
              </VAlert>
              <div
                v-else-if="selectedBrand"
                class="text-caption text-disabled mb-3"
              >
                Prefilled from {{ selectedBrand.name }}. Edit it here to address this
                one quotation differently — the brand is left unchanged.
              </div>

              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="form.attention_to"
                    label="Attention to"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="form.job_title"
                    label="Job title"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="form.contact_phone"
                    label="Phone"
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="6"
                >
                  <VTextField
                    v-model="form.contact_email"
                    label="Email"
                    type="email"
                  />
                </VCol>
              </VRow>
            </div>

            <!-- 2 & 3. Placement and Bonus share one picker -->
            <div v-else-if="step === STEP.placement || step === STEP.bonus">
              <VSwitch
                v-if="step === STEP.bonus"
                v-model="wantsBonus"
                label="Include a bonus selection"
                hint="Bonus is always free. It still counts toward total gross, which raises the effective discount."
                persistent-hint
                class="mb-4"
              />

              <template v-if="step === STEP.placement || wantsBonus">
                <!--
                  The side's lines (2026-11-27): each is one package, or a group of
                  buildings, priced on its own campaign values. The picker below edits
                  the line that is picked here.
                -->
                <div class="text-subtitle-2 mb-2">
                  {{ SIDE_LABELS[activeKind] }} lines
                </div>
                <div
                  class="line-tabs mb-1"
                  role="tablist"
                  :aria-label="`${SIDE_LABELS[activeKind]} lines`"
                >
                  <VChip
                    v-for="(line, index) in activeLines"
                    :key="index"
                    role="tab"
                    :aria-selected="index === activeIndex"
                    :color="index === activeIndex ? 'primary' : undefined"
                    :variant="index === activeIndex ? 'flat' : 'outlined'"
                    @click="activeIndex = index"
                  >
                    <span class="text-truncate line-tabs__label">{{ index + 1 }} · {{ selectionLabel(line) }}</span>
                    <VIcon
                      v-if="activeLines.length > 1"
                      icon="ri-close-line"
                      size="16"
                      class="ms-1"
                      role="button"
                      :aria-label="`Remove line ${index + 1}`"
                      @click.stop="removeLine(index)"
                    />
                  </VChip>
                  <VBtn
                    size="small"
                    variant="text"
                    prepend-icon="ri-add-line"
                    :disabled="activeLines.length >= MAX_LINES_PER_SIDE"
                    @click="addLine"
                  >
                    Add line
                  </VBtn>
                </div>
                <div class="text-caption text-disabled mb-4">
                  One package, or a group of buildings, per line. Each line gets its own
                  TVC duration, spots and weeks on the Campaign step.
                </div>

                <!--
                  VBtnGroup, not VBtnToggle: the template's _button.scss forces
                  every .v-btn-toggle .v-btn to a 44px square with !important,
                  assuming toggles hold icons. Text labels overlap inside it.
                -->
                <VBtnGroup
                  divided
                  density="comfortable"
                  class="mb-4"
                >
                  <VBtn
                    v-for="option in MODE_OPTIONS"
                    :key="option.value"
                    :color="activeSelection.mode === option.value ? 'primary' : 'default'"
                    :variant="activeSelection.mode === option.value ? 'flat' : 'outlined'"
                    @click="activeSelection.mode = option.value"
                  >
                    {{ option.label }}
                  </VBtn>
                </VBtnGroup>

                <template v-if="activeSelection.mode === 'package'">
                  <VAutocomplete
                    v-model="activeSelection.sales_package_id"
                    :items="packageOptions"
                    label="Sales package"
                    :hint="packageOptions.length ? 'A package is priced as one resource. Add a line for each further package.' : 'No package has a price yet. Set one on the sales package.'"
                    persistent-hint
                  />
                </template>

                <template v-else>
                  <VRow dense>
                    <VCol
                      cols="12"
                      md="4"
                    >
                      <VTextField
                        v-model="buildingSearch"
                        label="Search name, IRIS code or city"
                        prepend-inner-icon="ri-search-line"
                        density="compact"
                        clearable
                        hide-details
                      />
                    </VCol>
                    <VCol
                      cols="12"
                      sm="6"
                      md="4"
                    >
                      <VAutocomplete
                        v-model="typeFilter"
                        :items="typeOptions"
                        label="Building type"
                        density="compact"
                        multiple
                        chips
                        closable-chips
                        clearable
                        hide-details
                      />
                    </VCol>
                    <VCol
                      cols="12"
                      sm="6"
                      md="4"
                    >
                      <VAutocomplete
                        v-model="cityFilter"
                        :items="cityOptions"
                        label="City"
                        density="compact"
                        multiple
                        chips
                        closable-chips
                        clearable
                        hide-details
                      />
                    </VCol>
                  </VRow>

                  <VRow class="mt-2">
                    <!-- Left: every priced building matching the filters -->
                    <VCol
                      cols="12"
                      lg="7"
                    >
                      <div class="picker-panel">
                        <!--
                          Bulk actions act on every match, not on what happens to be
                          rendered. "Select all" that quietly meant "select the visible
                          ones" would be worse than no button at all.
                        -->
                        <div class="picker-panel__head">
                          <span class="text-body-2 font-weight-medium">
                            {{ filteredBuildings.length }} of {{ priceableBuildings.length }} match
                          </span>
                          <VSpacer />
                          <VBtn
                            v-if="hasBuildingFilter"
                            size="small"
                            variant="text"
                            @click="clearBuildingFilters"
                          >
                            Reset filters
                          </VBtn>
                          <VBtn
                            size="small"
                            variant="text"
                            :disabled="!selectedInFilter"
                            @click="deselectAllFiltered"
                          >
                            Deselect shown
                          </VBtn>
                          <VBtn
                            size="small"
                            variant="tonal"
                            :disabled="!filteredBuildings.length || allFilteredSelected"
                            @click="selectAllFiltered"
                          >
                            Select all {{ filteredBuildings.length }}
                          </VBtn>
                        </div>

                        <div class="picker-row picker-row--head">
                          <span />
                          <span>Building</span>
                          <span>City</span>
                          <span>Type</span>
                          <span class="text-end">Rate / wk</span>
                        </div>

                        <!--
                          Virtual scroll rather than a 60-row cap: the whole priced list
                          is already in memory, and rendering only the visible rows keeps
                          a 1,500-building list responsive while still letting the seller
                          scroll the entire match.
                        -->
                        <VVirtualScroll
                          v-if="filteredBuildings.length"
                          :items="filteredBuildings"
                          :item-height="52"
                          height="340"
                        >
                          <template #default="{ item: b }">
                            <!--
                              The whole row toggles; the checkbox stops its own click so it
                              toggles once, and still works from the keyboard.
                            -->
                            <div
                              class="picker-row"
                              @click="toggleBuilding(b.building_id, !activeIds.has(b.building_id))"
                            >
                              <!--
                                Its own cell: Vuetify gives the control a named grid-area, which would
                                push it out of this grid.
                              -->
                              <span @click.stop>
                                <VCheckboxBtn
                                  :model-value="activeIds.has(b.building_id)"
                                  density="compact"
                                  :aria-label="`Select ${b.building_name}`"
                                  @update:model-value="(on) => toggleBuilding(b.building_id, !!on)"
                                />
                              </span>
                              <span class="picker-row__name">
                                <span class="text-body-2 text-truncate">{{ b.building_name }}</span>
                                <span class="text-caption text-disabled">{{ b.building_iris_code }}</span>
                              </span>
                              <span class="text-body-2 text-truncate">{{ b.citytown || '—' }}</span>
                              <span class="text-body-2 text-truncate">{{ b.building_type || '—' }}</span>
                              <span class="text-body-2 text-end text-no-wrap">{{ formatIdr(b.price_idr_per_week) }}</span>
                            </div>
                          </template>
                        </VVirtualScroll>
                        <div
                          v-else
                          class="text-body-2 text-disabled text-center py-8"
                        >
                          No priced building matches these filters.
                        </div>
                      </div>
                    </VCol>

                    <!-- Right: what is selected, whatever the filter shows -->
                    <VCol
                      cols="12"
                      lg="5"
                    >
                      <div class="picker-panel">
                        <div class="picker-panel__head">
                          <span class="text-body-2 font-weight-medium">Selected · {{ selectedCount }}</span>
                          <VSpacer />
                          <VBtn
                            v-if="selectedCount"
                            size="small"
                            variant="text"
                            color="error"
                            @click="clearSelection"
                          >
                            Clear
                          </VBtn>
                        </div>

                        <VVirtualScroll
                          v-if="selectedList.length"
                          :items="selectedList"
                          :item-height="44"
                          max-height="340"
                        >
                          <template #default="{ item: s }">
                            <div class="selected-row">
                              <span class="selected-row__name">
                                <span
                                  class="text-body-2 text-truncate"
                                  :class="{ 'text-disabled': s.outsideFilter }"
                                >{{ s.building_name }}</span>
                                <VChip
                                  v-if="s.unpriced"
                                  size="x-small"
                                  color="error"
                                  variant="tonal"
                                >
                                  no price
                                </VChip>
                                <VChip
                                  v-else-if="s.outsideFilter"
                                  size="x-small"
                                  variant="outlined"
                                >
                                  not in filter
                                </VChip>
                              </span>
                              <span class="text-caption text-no-wrap">{{ formatIdr(s.price_idr_per_week) }}</span>
                              <VBtn
                                icon
                                size="x-small"
                                variant="text"
                                :aria-label="`Remove ${s.building_name}`"
                                @click="toggleBuilding(s.building_id, false)"
                              >
                                <VIcon icon="ri-close-line" />
                              </VBtn>
                            </div>
                          </template>
                        </VVirtualScroll>
                        <div
                          v-else
                          class="text-body-2 text-disabled text-center py-8 px-4"
                        >
                          Nothing selected yet. Tick buildings on the left.
                        </div>

                        <div class="picker-panel__foot">
                          <span class="text-caption text-disabled">Base rate / week</span>
                          <span class="text-body-2 font-weight-medium">{{ formatIdr(selectedBaseTotal) }}</span>
                        </div>
                      </div>
                    </VCol>
                  </VRow>
                  <div class="text-caption text-disabled mt-2">
                    Only buildings with a price can be quoted. The base rate is before
                    campaign settings, weeks and discount.
                  </div>
                </template>
              </template>
            </div>

            <!-- 4. Campaign, for each line side by side -->
            <div v-else-if="step === STEP.campaign">
              <div
                v-for="row in campaignRows"
                :key="row.key"
                class="mb-6"
              >
                <div class="text-subtitle-2 mb-4">
                  {{ row.label }}
                  <span class="text-disabled font-weight-regular">· {{ selectionLabel(row.model) }}</span>
                </div>
                <VRow>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <!--
                      A dropdown, not a number field: the rate card sells 15-second
                      spots, so 20 seconds has no price and the server refuses it.
                      Offering only what can be quoted beats explaining a rejection.
                    -->
                    <VSelect
                      v-model.number="row.model.tvc_duration_seconds"
                      :items="durationOptions"
                      label="TVC duration"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <VTextField
                      v-model.number="row.model.weeks"
                      label="Campaign duration (weeks)"
                      type="number"
                      min="1"
                      hint="Rates are per week, so gross = rate × weeks."
                      persistent-hint
                      :error-messages="showErrors && toCampaignNumber(row.model.weeks) < 1 ? 'At least one week' : ''"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <VSelect
                      :model-value="spotsValue(row.model)"
                      :items="spotsOptions"
                      label="Spots / day / screen"
                      hint="60 and 90 spots both cost the base rate; more is a multiple of the base you pick."
                      persistent-hint
                      @update:model-value="setSpots(row.model, $event)"
                    />
                  </VCol>
                  <VCol
                    cols="12"
                    md="3"
                  >
                    <!--
                      Every Placement line has its own discount (2026-11-30). A Bonus
                      line is always free, so it has none to set.
                    -->
                    <VTextField
                      v-if="row.kind === 'placement'"
                      v-model.number="row.model.discount"
                      label="Discount (%)"
                      type="number"
                      min="0"
                      max="100"
                      suffix="%"
                      :error-messages="lineDiscountError(row.model.discount)"
                      hint="On this line's gross."
                      persistent-hint
                    />
                    <VTextField
                      v-else
                      model-value="Free"
                      label="Discount"
                      readonly
                      hint="Bonus is always free."
                      persistent-hint
                    />
                  </VCol>
                </VRow>

                <!--
                  The rate a building or package carries buys 15 seconds at 60 or 90
                  spots for one week (2026-11-15; it was 180). Nothing else on this
                  step says that a longer spot costs more, so it is said here, with
                  the arithmetic shown.
                -->
                <VAlert
                  :type="rateMultiplierFor(row.model) > 1 ? 'info' : 'success'"
                  variant="tonal"
                  density="compact"
                  class="mt-2"
                >
                  <span v-if="rateMultiplierFor(row.model) > 1">
                    <strong>×{{ rateMultiplierFor(row.model) }} the base rate</strong> —
                    {{ row.model.tvc_duration_seconds }}s is
                    ×{{ row.model.tvc_duration_seconds / 15 }} and
                    {{ row.model.spots }} spots is {{ row.model.spots_base }} × {{ row.model.spots / row.model.spots_base }},
                    then ×{{ row.model.weeks }} for the weeks.
                  </span>
                  <span v-else>
                    Base rate — 15s at 60 or 90 spots is what a building or package
                    price buys, then ×{{ row.model.weeks }} for the weeks.
                  </span>
                </VAlert>
              </div>
            </div>

            <!-- 5. Terms -->
            <div v-else-if="step === STEP.terms">
              <!--
                Each Placement line's discount is set on the Campaign step (2026-11-30).
                What decides the approver is the whole deal's discount, the free bonus
                included, which only the server works out.
              -->
              <div class="d-flex align-center flex-wrap gap-2">
                <span class="text-body-2 text-disabled">Discount for approval</span>
                <span class="text-h6">{{ formatPercent(approvalDiscount) }}</span>
                <VBtn
                  size="small"
                  variant="text"
                  @click="goTo(STEP.campaign)"
                >
                  Edit line discounts
                </VBtn>
              </div>
              <div class="text-caption text-disabled">
                (Total gross − total nett) ÷ total gross, the free bonus included. Each
                placement line's discount is set on the Campaign step.
              </div>

              <!--
                Where the discount sits against the approval bands, so the seller sees
                the boundary coming instead of discovering it after submitting. The
                bands are the default thresholds, for orientation; the approver named
                underneath comes from the server's preview.
              -->
              <!--
                An owner outside sales skips Head of Sales (2026-11-15): two bands,
                Business Control below the CEO's threshold, the CEO from it.
              -->
              <div
                v-if="ownerTrack === 'executive'"
                class="discount-meter my-5"
              >
                <div class="discount-meter__bar">
                  <span
                    class="bg-warning"
                    :style="{ flex: DISCOUNT_THRESHOLDS.executive }"
                  />
                  <span
                    class="bg-error"
                    :style="{ flex: 100 - DISCOUNT_THRESHOLDS.executive }"
                  />
                </div>
                <span
                  class="discount-meter__pin"
                  :style="{ insetInlineStart: `${meterPosition}%` }"
                />
                <div class="discount-meter__labels text-caption text-disabled">
                  <span :style="{ flex: DISCOUNT_THRESHOLDS.executive }">Business Control · &lt;{{ DISCOUNT_THRESHOLDS.executive }}%</span>
                  <span
                    class="text-end"
                    :style="{ flex: 100 - DISCOUNT_THRESHOLDS.executive }"
                  >CEO · ≥{{ DISCOUNT_THRESHOLDS.executive }}%</span>
                </div>
              </div>
              <div
                v-else
                class="discount-meter my-5"
              >
                <div class="discount-meter__bar">
                  <span
                    class="bg-success"
                    :style="{ flex: DISCOUNT_THRESHOLDS.standard }"
                  />
                  <span
                    class="bg-warning"
                    :style="{ flex: DISCOUNT_THRESHOLDS.executive - DISCOUNT_THRESHOLDS.standard }"
                  />
                  <span
                    class="bg-error"
                    :style="{ flex: 100 - DISCOUNT_THRESHOLDS.executive }"
                  />
                </div>
                <span
                  class="discount-meter__pin"
                  :style="{ insetInlineStart: `${meterPosition}%` }"
                />
                <div class="discount-meter__labels text-caption text-disabled">
                  <span :style="{ flex: DISCOUNT_THRESHOLDS.standard }">Head of Sales · ≤{{ DISCOUNT_THRESHOLDS.standard }}%</span>
                  <span :style="{ flex: DISCOUNT_THRESHOLDS.executive - DISCOUNT_THRESHOLDS.standard }">BC</span>
                  <span
                    class="text-end"
                    :style="{ flex: 100 - DISCOUNT_THRESHOLDS.executive }"
                  >CEO · ≥{{ DISCOUNT_THRESHOLDS.executive }}%</span>
                </div>
              </div>

              <VAlert
                v-if="previewApproval"
                :type="previewApproval.resolvable ? 'info' : 'warning'"
                :color="previewApproval.resolvable ? previewBand?.color : undefined"
                variant="tonal"
                density="compact"
                class="mb-5"
              >
                <div
                  v-if="previewBand"
                  class="text-caption"
                >
                  {{ previewBand.label }} · {{ previewBand.range }}
                </div>
                <div
                  v-if="previewApproval.auto_approved"
                  class="font-weight-medium"
                >
                  No approver needed · prints {{ previewApproval.approver_name || 'the CEO' }}'s signature
                </div>
                <div
                  v-else
                  class="font-weight-medium"
                >
                  Goes to {{ APPROVER_ROLE_LABELS[previewApproval.approver_role] ?? previewApproval.approver_role }}
                  <span v-if="previewApproval.approver_name"> · {{ previewApproval.approver_name }}</span>
                </div>
                <div
                  v-if="!previewApproval.resolvable"
                  class="text-caption mt-1"
                >
                  {{ previewApproval.reason }}
                </div>
              </VAlert>

              <VRow>
                <VCol
                  cols="12"
                  md="4"
                >
                  <VTextField
                    v-model="vatPercent"
                    label="VAT (%)"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    suffix="%"
                    :error-messages="vatError"
                    hint="Enter 11 for 11%. Charged on nett."
                    persistent-hint
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="4"
                >
                  <VTextField
                    v-model="form.valid_until"
                    label="Valid until"
                    type="date"
                    :min="today"
                    :error-messages="validUntilError"
                    hint="Printed on the document. Defaults to 30 days from today."
                    persistent-hint
                  />
                </VCol>
                <VCol
                  cols="12"
                  md="4"
                >
                  <VSelect
                    v-model="form.campaign_year"
                    :items="yearOptions"
                    label="Campaign year"
                    hint="The year the campaign runs in."
                    persistent-hint
                  />
                </VCol>
                <VCol cols="12">
                  <VTextarea
                    v-model="form.payment_terms"
                    label="Terms of payment"
                    rows="2"
                    auto-grow
                    readonly
                    class="terms-readonly"
                    prepend-inner-icon="ri-lock-line"
                    :error-messages="paymentTermsError"
                    :hint="`Printed on the document. ${paymentTermsSource}`"
                    persistent-hint
                  />
                  <div class="d-flex flex-wrap align-center justify-space-between gap-2 mt-1">
                    <span class="text-caption text-disabled">
                      Also printed, from the campaign year: “{{ launchDeadlineNote(form.campaign_year) }}”
                    </span>
                    <VBtn
                      v-if="paymentTermsCustom"
                      size="small"
                      variant="text"
                      prepend-icon="ri-arrow-go-back-line"
                      @click="resetPaymentTerms"
                    >
                      Use the brand's terms
                    </VBtn>
                  </div>
                </VCol>
                <VCol cols="12">
                  <VTextarea
                    v-model="form.terms_conditions"
                    label="Terms & conditions"
                    rows="4"
                    auto-grow
                    readonly
                    class="terms-readonly"
                    prepend-inner-icon="ri-lock-line"
                    :error-messages="conditionsError"
                    :hint="`Printed on the document, numbered. ${conditionsSource}`"
                    persistent-hint
                  />
                  <div
                    v-if="conditionsCustom"
                    class="d-flex justify-end mt-1"
                  >
                    <VBtn
                      size="small"
                      variant="text"
                      prepend-icon="ri-arrow-go-back-line"
                      @click="resetConditions"
                    >
                      Use the brand's terms &amp; conditions
                    </VBtn>
                  </div>
                </VCol>
              </VRow>
            </div>

            <!-- 6. Review: one card per step, each with a way back to it -->
            <div v-else>
              <div class="review-grid">
                <div class="review-card">
                  <div class="review-card__head">
                    <span>Client</span>
                    <VBtn
                      size="small"
                      variant="text"
                      @click="goTo(STEP.client)"
                    >
                      Edit
                    </VBtn>
                  </div>
                  <div class="text-body-2 font-weight-medium">
                    {{ customerTitle }}
                  </div>
                  <div class="text-body-2">
                    {{ brandTitle }}
                  </div>
                  <div class="text-caption text-disabled">
                    {{ form.attention_to || 'No contact' }}<span v-if="form.job_title"> · {{ form.job_title }}</span>
                  </div>
                  <div
                    v-if="canChooseOwner && salesOwnerId"
                    class="text-caption text-disabled"
                  >
                    For {{ ownerTitle }}
                  </div>
                </div>

                <div class="review-card">
                  <div class="review-card__head">
                    <span>Placement</span>
                    <VBtn
                      size="small"
                      variant="text"
                      @click="goTo(STEP.placement)"
                    >
                      Edit
                    </VBtn>
                  </div>
                  <div
                    v-for="(line, index) in placement"
                    :key="index"
                    class="text-body-2 font-weight-medium"
                  >
                    {{ selectionLabel(line) }}
                  </div>
                </div>

                <div class="review-card">
                  <div class="review-card__head">
                    <span>Bonus</span>
                    <VBtn
                      size="small"
                      variant="text"
                      @click="goTo(STEP.bonus)"
                    >
                      Edit
                    </VBtn>
                  </div>
                  <template v-if="wantsBonus">
                    <div
                      v-for="(line, index) in bonus"
                      :key="index"
                      class="text-body-2 font-weight-medium"
                    >
                      {{ selectionLabel(line) }} · free
                    </div>
                  </template>
                  <div
                    v-else
                    class="text-body-2 text-disabled"
                  >
                    No bonus
                  </div>
                </div>

                <div class="review-card">
                  <div class="review-card__head">
                    <span>Campaign</span>
                    <VBtn
                      size="small"
                      variant="text"
                      @click="goTo(STEP.campaign)"
                    >
                      Edit
                    </VBtn>
                  </div>
                  <div
                    v-for="row in campaignRows"
                    :key="row.key"
                    class="text-body-2"
                  >
                    {{ row.label }}: {{ campaignLine(row.model, row.kind) }}
                  </div>
                </div>

                <div class="review-card">
                  <div class="review-card__head">
                    <span>Terms</span>
                    <VBtn
                      size="small"
                      variant="text"
                      @click="goTo(STEP.terms)"
                    >
                      Edit
                    </VBtn>
                  </div>
                  <div class="text-body-2 font-weight-medium">
                    {{ formatPercent(approvalDiscount) }} discount for approval · VAT {{ vatPercent }}%
                  </div>
                  <div class="text-caption text-disabled">
                    Valid until {{ formatCalendarDate(form.valid_until) }} · Campaign {{ form.campaign_year }}
                  </div>
                  <div class="text-caption mt-2">
                    <span class="font-weight-medium">Payment</span>
                    <div
                      v-for="(line, index) in paymentTermLines(form.payment_terms)"
                      :key="index"
                    >
                      {{ line }}
                    </div>
                  </div>
                  <div class="text-caption mt-2">
                    <span class="font-weight-medium">Terms &amp; conditions</span>
                    <ol class="ps-4">
                      <li
                        v-for="(line, index) in termsConditionLines(form.terms_conditions)"
                        :key="index"
                      >
                        {{ line }}
                      </li>
                    </ol>
                  </div>
                </div>
              </div>

              <VAlert
                type="info"
                variant="tonal"
                class="mt-4"
              >
                <template v-if="previewApproval?.auto_approved">
                  Submitting re-prices everything at current prices and approves it straight
                  away: the owner is the CEO, the top approver.
                </template>
                <template v-else>
                  Submitting re-prices everything at current prices and sends it to
                  {{ previewApproval ? (APPROVER_ROLE_LABELS[previewApproval.approver_role] ?? 'the approver') : 'the approver' }}
                  for approval. You can still edit it if it comes back.
                </template>
              </VAlert>
            </div>
          </VCardText>

          <VCardActions
            v-if="mdAndUp"
            class="justify-space-between px-4 pb-4"
          >
            <VBtn
              variant="outlined"
              @click="previous"
            >
              {{ step === STEP.client ? 'Cancel' : 'Back' }}
            </VBtn>

            <div class="d-flex gap-2">
              <template v-if="step === STEP.review">
                <VBtn
                  variant="outlined"
                  :disabled="!canSaveDraft"
                  :loading="store.isSubmitting"
                  @click="save(false)"
                >
                  Save draft
                </VBtn>
                <VBtn
                  color="primary"
                  variant="elevated"
                  :loading="store.isSubmitting"
                  @click="save(true)"
                >
                  Submit for approval
                </VBtn>
              </template>
              <VBtn
                v-else
                color="primary"
                variant="elevated"
                @click="next"
              >
                Next: {{ STEPS[step + 1] }}
              </VBtn>
            </div>
          </VCardActions>
        </VCard>
      </VCol>

      <VCol
        v-if="mdAndUp"
        cols="12"
        md="4"
      >
        <PricingSummary
          :pricing="store.preview?.pricing ?? null"
          :discount="approvalDiscount"
          :tax-rate="form.tax_rate"
          :approval="store.preview?.approval ?? null"
          :sections="store.preview?.sections ?? []"
          :loading="store.isPreviewing"
        />
      </VCol>
    </VRow>

    <!-- Phone: the pricing card folds into a bar that stays in view, with the step's actions. -->
    <template v-if="!mdAndUp">
      <PricingBar
        :pricing="store.preview?.pricing ?? null"
        :approval="store.preview?.approval ?? null"
        :loading="store.isPreviewing"
        @open="pricingSheet = true"
      >
        <VBtn
          variant="outlined"
          @click="previous"
        >
          {{ step === STEP.client ? 'Cancel' : 'Back' }}
        </VBtn>
        <VBtn
          v-if="step === STEP.review"
          color="primary"
          :loading="store.isSubmitting"
          @click="save(true)"
        >
          Submit
        </VBtn>
        <VBtn
          v-else
          color="primary"
          @click="next"
        >
          Next
        </VBtn>
      </PricingBar>

      <VBottomSheet v-model="pricingSheet">
        <PricingSummary
          :pricing="store.preview?.pricing ?? null"
          :discount="approvalDiscount"
          :tax-rate="form.tax_rate"
          :approval="store.preview?.approval ?? null"
          :sections="store.preview?.sections ?? []"
          :loading="store.isPreviewing"
          :sticky="false"
        />
      </VBottomSheet>
    </template>

    <VSnackbar
      v-model="snackbar"
      :color="snackbarColor"
      :timeout="4000"
    >
      {{ snackbarMessage }}
    </VSnackbar>
  </div>
</template>

<style scoped>
.wizard-stepper :deep(.v-stepper-header) {
  box-shadow: none;
}

/* Terms of payment come from the brand (2026-12-01): a light grey fill marks the field as read-only, the text stays fully legible. */
.terms-readonly :deep(.v-field) {
  background-color: rgba(var(--v-theme-on-surface), 0.06);
}

.picker-panel {
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 6px;
}

.picker-panel__head,
.picker-panel__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding-block: 6px;
  padding-inline: 12px;
  gap: 4px;
}

.picker-panel__head {
  border-block-end: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.picker-panel__foot {
  justify-content: space-between;
  border-block-start: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgba(var(--v-theme-on-surface), 0.03);
}

.picker-row {
  display: grid;
  align-items: center;
  padding-inline: 4px 12px;
  block-size: 52px;
  cursor: pointer;
  gap: 8px;
  grid-template-columns: 36px minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1fr) auto;
}

.picker-row:hover {
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.picker-row--head {
  block-size: 32px;
  cursor: default;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  opacity: 0.7;
  text-transform: uppercase;
}

.picker-row--head:hover {
  background: none;
}

.picker-row__name,
.selected-row__name {
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
}

.selected-row {
  display: grid;
  align-items: center;
  padding-inline: 12px 4px;
  block-size: 44px;
  gap: 8px;
  grid-template-columns: minmax(0, 1fr) auto auto;
}

.selected-row__name {
  flex-direction: row;
  align-items: center;
  gap: 6px;
}

.discount-meter {
  position: relative;
}

.discount-meter__bar {
  display: flex;
  overflow: hidden;
  block-size: 8px;
  border-radius: 999px;
}

.discount-meter__pin {
  position: absolute;
  border-radius: 2px;
  background: rgb(var(--v-theme-on-surface));
  block-size: 20px;
  inline-size: 3px;
  inset-block-start: -6px;
  transform: translateX(-50%);
  transition: inset-inline-start 0.15s ease;
}

.discount-meter__labels {
  display: flex;
  margin-block-start: 6px;
  gap: 4px;
}

.line-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.line-tabs__label {
  max-inline-size: 220px;
}

.review-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.review-card {
  display: flex;
  flex-direction: column;
  padding-block: 10px 12px;
  padding-inline: 14px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 6px;
  gap: 2px;
}

.review-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  opacity: 0.85;
  text-transform: uppercase;
}

@media (prefers-reduced-motion: reduce) {
  .discount-meter__pin {
    transition: none;
  }
}
</style>
