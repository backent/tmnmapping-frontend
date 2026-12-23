<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useQuotationStore } from '@/stores/quotation'
import {
  COMPANY,
  INVOICING_DOCUMENTS,
  launchDeadlineNote,
} from '@/config/quotationDocument'
import { formatVatPercent } from '@/utils/vat'
import { paymentTermLines } from '@/utils/paymentTerms'
import { termsConditionLines } from '@/utils/termsConditions'
import { approvalSignatureUrl } from '@/http/signature'
import { approverSigner, clientSigner } from '@/utils/approvalSignature'
import { firstColumnHead, firstColumnLines } from '@/utils/quotationDocumentLines'
import { formatPercent, lineKey, linesOf, longestWeeks } from '@/utils/quotationLines'
import tmnLetterheadLogo from '@images/quotation/tmn-letterhead-logo.webp'
import memberCompanyOf from '@images/quotation/member-company-of.webp'

const route = useRoute()
const router = useRouter()
const store = useQuotationStore()

const quotation = computed(() => store.currentItem)

// Printed under "Approved by:" (2026-11-12). The name and title show while the
// quotation waits for its approver too (2026-11-27); the signature once they approve.
const signature = computed(() => quotation.value?.approval_signature ?? null)
const approver = computed(() => approverSigner(quotation.value))

// Printed under "Accepted by:", for the client to sign by hand (2026-11-27).
const client = computed(() => clientSigner(quotation.value))

onMounted(() => store.fetchById(Number(route.params.id)).catch(() => null))
onUnmounted(() => store.clearCurrent())

// One row per line (2026-11-27): each package, or group of buildings, prints with its
// own duration, spots, weeks and gross. Since 2026-11-30 a Placement row prints its own
// discount and nett too; the Bonus rows share one FREE beside them all.
const placementLines = computed(() => linesOf(quotation.value?.selections, 'placement'))
const bonusLines = computed(() => linesOf(quotation.value?.selections, 'bonus'))

// The template writes money as a left-aligned "IDR" against a right-aligned number,
// grouped with commas. formatIdr renders "Rp 1.700.000", which is the app's
// convention, not this document's.
const amount = (value: number) => new Intl.NumberFormat('en-US').format(value ?? 0)

const formatDate = (value: string) => {
  if (!value)
    return ''

  const parsed = new Date(value)

  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })
}

// The longest line (2026-11-27). The template added placement and bonus weeks, but the
// lines run alongside each other, so with several lines a sum would overstate the
// campaign.
const totalWeeks = computed(() => longestWeeks(quotation.value?.selections ?? []))

// Pricing is computed on submit, not on save, so a draft's figures are all zero.
// Say so loudly rather than let a zero-value quotation look finished.
const isUnpriced = computed(() => quotation.value?.status === 'draft')

const print = () => window.print()
</script>

<template>
  <div>
    <div class="d-print-none d-flex align-center gap-2 mb-4">
      <VBtn
        icon
        variant="text"
        @click="router.back()"
      >
        <VIcon icon="ri-arrow-left-s-line" />
      </VBtn>
      <span class="text-h5">Quotation document</span>
      <VSpacer />
      <VBtn
        color="primary"
        :disabled="!quotation"
        @click="print"
      >
        <VIcon
          icon="ri-printer-line"
          class="me-1"
        />
        Print / Save as PDF
      </VBtn>
    </div>

    <VProgressLinear
      v-if="!quotation"
      indeterminate
      class="d-print-none"
    />

    <div
      v-if="quotation"
      class="qd"
    >
      <div
        v-if="isUnpriced"
        class="qd-draft"
      >
        DRAFT — NOT YET PRICED. Figures stay zero until this quotation is submitted
        for approval. Do not send to a client.
      </div>

      <!--
        Letterhead, as in the 2026 template (2026-11-12): the TMN mark before the
        address, and the "Member company of: Focus Media Group, Sinarmas" mark on
        the right. That one image carries its own "Member company of" wording.
      -->
      <header class="qd-head">
        <div class="qd-head__brand">
          <img
            class="qd-logo"
            :src="tmnLetterheadLogo"
            alt="tmn"
          >
          <div>
            <div class="qd-company">
              {{ COMPANY.name }}
            </div>
            <div
              v-for="line in COMPANY.addressLines"
              :key="line"
            >
              {{ line }}
            </div>
            <div>{{ COMPANY.phone }} | {{ COMPANY.email }}</div>
          </div>
        </div>

        <div class="qd-head__partners">
          <img
            class="qd-partners"
            :src="memberCompanyOf"
            alt="Member company of: Focus Media Group, Sinarmas"
          >
        </div>
      </header>

      <!-- Title and both parties inside one bordered box -->
      <section class="qd-box qd-parties">
        <div class="qd-title">
          QUOTATION
        </div>

        <table class="qd-kv">
          <tbody>
            <tr>
              <td>Date Prepared:</td>
              <td>{{ formatDate(quotation.created_at) }}</td>
            </tr>
            <tr>
              <td>Validation Date :</td>
              <td>{{ formatDate(quotation.valid_until) }}</td>
            </tr>
            <tr>
              <td>Sales Person:</td>
              <td>{{ quotation.sales_name }}</td>
            </tr>
            <tr>
              <td>Team:</td>
              <td />
            </tr>
            <tr>
              <td>No. HP:</td>
              <td />
            </tr>
            <tr>
              <td>Email:</td>
              <td />
            </tr>
            <tr>
              <td class="qd-strong">
                No. Quotation:
              </td>
              <td class="qd-strong">
                {{ quotation.quote_number }}
              </td>
            </tr>
          </tbody>
        </table>

        <table class="qd-kv qd-kv--right">
          <tbody>
            <tr>
              <td>Attention To:</td>
              <td>{{ quotation.attention_to }}</td>
            </tr>
            <tr>
              <td>Job Title:</td>
              <td>{{ quotation.job_title }}</td>
            </tr>
            <tr>
              <td>Company Name:</td>
              <td>{{ quotation.customer_name }}</td>
            </tr>
            <!-- The customer's Tax ID (2026-12-23); left out when it has none on record. -->
            <tr v-if="quotation.customer_tax_id">
              <td>Tax ID (NPWP):</td>
              <td>{{ quotation.customer_tax_id }}</td>
            </tr>
            <tr>
              <td>Brand Name:</td>
              <td>{{ quotation.brand_name }}</td>
            </tr>
            <tr>
              <td>Handphone:</td>
              <td>{{ quotation.contact_phone }}</td>
            </tr>
            <tr>
              <td>Email:</td>
              <td>{{ quotation.contact_email }}</td>
            </tr>
            <tr>
              <td class="qd-strong">
                Campaign Plan :
              </td>
              <td class="qd-strong">
                {{ quotation.campaign_year }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Placement, its own table with a blue header -->
      <table
        v-if="placementLines.length"
        class="qd-lines"
      >
        <colgroup>
          <col style="inline-size: 14%">
          <col style="inline-size: 9%">
          <col style="inline-size: 11%">
          <col style="inline-size: 16%">
          <col style="inline-size: 13%">
          <col style="inline-size: 13%">
          <col style="inline-size: 8%">
          <col style="inline-size: 16%">
        </colgroup>
        <thead>
          <tr class="qd-lines__head--placement">
            <th>{{ firstColumnHead('placement', placementLines) }}</th>
            <th>TVC Duration</th>
            <th>Spot/Day/Screen</th>
            <th>Campaign Duration (Weeks)</th>
            <th>Gross Rate / Week</th>
            <th>Total Gross</th>
            <th>Discount</th>
            <th>Total Nett</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(line, index) in placementLines"
            :key="lineKey(line, index)"
          >
            <td class="qd-c">
              <div
                v-for="text in firstColumnLines(line)"
                :key="text"
              >
                {{ text }}
              </div>
            </td>
            <td class="qd-c">
              {{ line.tvc_duration_seconds }} Secs
            </td>
            <td class="qd-c">
              {{ line.spots }} Spot
            </td>
            <td class="qd-c">
              {{ line.weeks }} Weeks
            </td>
            <td class="qd-money">
              <span>IDR</span><span>{{ amount(line.gross_price_per_week) }}</span>
            </td>
            <td class="qd-money">
              <span>IDR</span><span>{{ amount(line.gross_price) }}</span>
            </td>
            <!-- The line's own discount and nett; an older backend sends neither. -->
            <td class="qd-c">
              {{ formatPercent(line.discount ?? quotation.discount) }}
            </td>
            <td class="qd-money">
              <span>IDR</span><span>{{ amount(line.net_price ?? quotation.pricing.placement_net) }}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Bonus, its own table with a peach header, then the shared TOTAL row -->
      <table class="qd-lines qd-lines--bonus">
        <colgroup>
          <col style="inline-size: 14%">
          <col style="inline-size: 9%">
          <col style="inline-size: 11%">
          <col style="inline-size: 16%">
          <col style="inline-size: 13%">
          <col style="inline-size: 13%">
          <col style="inline-size: 8%">
          <col style="inline-size: 16%">
        </colgroup>
        <thead v-if="bonusLines.length">
          <tr class="qd-lines__head--bonus">
            <th>{{ firstColumnHead('bonus', bonusLines) }}</th>
            <th>TVC Duration</th>
            <th>Spot/Day/Screen</th>
            <th>Campaign Duration (Weeks)</th>
            <th>Gross Rate / Week</th>
            <th>Total Gross</th>
            <th>Discount</th>
            <th>Total Nett</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(line, index) in bonusLines"
            :key="lineKey(line, index)"
          >
            <td class="qd-c">
              <div
                v-for="text in firstColumnLines(line)"
                :key="text"
              >
                {{ text }}
              </div>
            </td>
            <td class="qd-c">
              {{ line.tvc_duration_seconds }} Secs
            </td>
            <td class="qd-c">
              {{ line.spots }} Spot
            </td>
            <td class="qd-c">
              {{ line.weeks }} Weeks
            </td>
            <td class="qd-money">
              <span>IDR</span><span>{{ amount(line.gross_price_per_week) }}</span>
            </td>
            <td class="qd-money">
              <span>IDR</span><span>{{ amount(line.gross_price) }}</span>
            </td>
            <template v-if="index === 0">
              <td
                class="qd-c qd-italic qd-side"
                :rowspan="bonusLines.length"
              >
                FREE
              </td>
              <td
                class="qd-c qd-side"
                :rowspan="bonusLines.length"
              >
                FREE
              </td>
            </template>
          </tr>
          <tr class="qd-total">
            <td
              class="qd-c qd-strong"
              colspan="3"
            >
              TOTAL
            </td>
            <td class="qd-c qd-hl">
              <strong>{{ totalWeeks }}</strong> Weeks
            </td>
            <td />
            <td class="qd-money qd-strong">
              <span>IDR</span><span>{{ amount(quotation.pricing.total_gross) }}</span>
            </td>
            <!--
              The whole deal's discount, the free bonus included: the template's
              "Total Discount", and since 2026-11-30 the figure approval rests on.
            -->
            <td class="qd-c qd-strong">
              <template v-if="quotation.pricing.total_gross > 0">
                {{ formatPercent(quotation.pricing.effective_discount_rate) }}
              </template>
            </td>
            <td class="qd-money qd-strong">
              <span>IDR</span><span>{{ amount(quotation.pricing.total_net) }}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <section class="qd-foot">
        <!-- Terms, payment, invoicing and finance PIC inside one bordered box -->
        <div class="qd-box qd-terms">
          <div class="qd-strong">
            Terms &amp; Conditions :
          </div>
          <!-- The clauses stored on this quotation (2026-12-23); none stored prints the template's. -->
          <ol class="qd-list">
            <li
              v-for="(clause, index) in termsConditionLines(quotation.terms_conditions)"
              :key="index"
            >
              {{ clause }}
            </li>
          </ol>

          <div class="qd-terms__split">
            <div>
              <div class="qd-strong">
                Terms Of Payment :
              </div>
              <!-- The terms stored on this quotation; older ones print the template's. -->
              <div
                v-for="(term, index) in paymentTermLines(quotation.payment_terms)"
                :key="index"
              >
                {{ term }}
              </div>
              <div>{{ launchDeadlineNote(quotation.campaign_year) }}</div>
            </div>
            <div>
              <div class="qd-strong">
                Documents needed for Invoicing :
              </div>
              <div
                v-for="doc in INVOICING_DOCUMENTS"
                :key="doc"
              >
                {{ doc }}
              </div>
            </div>
          </div>

          <!--
            On the template these are blank lines for finance to complete. We do
            not store them, so they print as the template does: labelled, empty.
          -->
          <div class="qd-strong mt-1">
            PIC Finance Department :
          </div>
          <div>Name :</div>
          <div>Email :</div>
          <div>HP :</div>
        </div>

        <div class="qd-right">
          <table class="qd-totals">
            <tbody>
              <tr>
                <td class="qd-strong">
                  Total Nett
                </td>
                <td>IDR</td>
                <td class="qd-num qd-strong">
                  {{ amount(quotation.pricing.total_net) }}
                </td>
              </tr>
              <tr>
                <!--
                  The rate stored on this quotation, not today's default: an approved
                  quotation keeps the rate it was priced at.
                -->
                <td class="qd-strong">
                  VAT ({{ formatVatPercent(quotation.tax_rate) }}%)
                </td>
                <td>IDR</td>
                <td class="qd-num qd-strong">
                  {{ amount(quotation.pricing.tax) }}
                </td>
              </tr>
              <tr>
                <td class="qd-strong">
                  Total (VAT included)
                </td>
                <td>IDR</td>
                <td class="qd-num qd-strong">
                  {{ amount(quotation.pricing.total_including_tax) }}
                </td>
              </tr>
            </tbody>
          </table>

          <!--
            Two signatures side by side (2026-11-27). Left: the approver as they were
            when they approved (2026-11-12), signature above the line, name and job
            title below. While it waits (2026-11-27), the name and title of the person
            it waits on, with no signature yet; blank on a draft or returned quotation,
            and on quotations approved before signatures existed. Right: a blank line
            for the client to sign the printed copy by hand, with the quotation's
            Attention To and Job Title below it. Approver left and client right since
            2026-11-27 21:57 WIB (16:55 to 21:57 it was the other way round).
          -->
          <div class="qd-signs">
            <div class="qd-sign">
              <div class="qd-strong">
                Approved by:
              </div>
              <div class="qd-sign__space">
                <img
                  v-if="signature?.has_signature"
                  class="qd-sign__image"
                  :src="approvalSignatureUrl(quotation.id)"
                  alt="Approver signature"
                >
              </div>
              <div class="qd-sign__line" />
              <div
                v-if="approver.name"
                class="qd-strong"
              >
                {{ approver.name }}
              </div>
              <div v-if="approver.title">
                {{ approver.title }}
              </div>
            </div>

            <div class="qd-sign">
              <div class="qd-strong">
                Accepted by:
              </div>
              <div class="qd-sign__space" />
              <div class="qd-sign__line" />
              <div
                v-if="client.name"
                class="qd-strong"
              >
                {{ client.name }}
              </div>
              <div v-if="client.title">
                {{ client.title }}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* A4 landscape: 297x210mm, 12mm margins -> 273x186mm of content. */
.qd {
  background: #fff;
  color: #000;
  inline-size: 273mm;
  margin-inline: auto;
  padding: 4mm;
  font-family: Calibri, Carlito, "Segoe UI", sans-serif;
  font-size: 8.5px;
  line-height: 1.3;
}

.qd-draft {
  border: 1.5px solid #b00020;
  background: #ffe6ea;
  color: #b00020;
  font-weight: 700;
  text-align: center;
  padding: 1.5mm;
  margin-block-end: 2mm;
}

.qd-muted { color: #444; }
.qd-strong { font-weight: 700; }
.qd-italic { font-style: italic; }
.qd-c { text-align: center; }
.qd-num { text-align: end; }

/* Letterhead */
/* Two columns since the CHECKER panel was removed: letterhead, then partner marks. */
.qd-head {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6mm;
  align-items: start;
  margin-block-end: 2mm;
}

/* Mark sizes measured off the 2026 template; the image files are trimmed to the mark. */
.qd-head__brand { display: flex; gap: 6mm; align-items: center; }
.qd-logo { display: block; inline-size: 36mm; block-size: auto; }
.qd-company { font-weight: 700; }
.qd-head__partners { display: flex; justify-content: flex-end; align-items: center; align-self: center; }
.qd-partners { display: block; inline-size: 54mm; block-size: auto; }

/* Party box */
.qd-box { border: 1px solid #000; padding: 2mm; }

.qd-parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 10mm;
  align-items: start;
  margin-block-end: 3mm;
}

.qd-title { grid-column: 1 / -1; font-size: 15px; font-weight: 700; margin-block-end: 1mm; }
.qd-kv { inline-size: 100%; border-collapse: collapse; }
.qd-kv td { padding: 0.3mm 0; }
.qd-kv td:first-child { inline-size: 45%; text-align: end; padding-inline-end: 2mm; }
.qd-kv--right td:first-child { inline-size: 40%; }

/* Line items */
.qd-lines { inline-size: 100%; border-collapse: collapse; table-layout: fixed; margin-block-end: 2mm; }
.qd-lines th,
.qd-lines td { border: 1px solid #000; padding: 1mm 1.5mm; }
.qd-lines th { text-align: center; font-weight: 700; }
.qd-lines__head--placement th { background: #dae9f8; }
.qd-lines__head--bonus th { background: #fce4d6; }
.qd-lines--bonus { margin-block-end: 3mm; }

/* "IDR" left, amount right, in one cell -- the template's convention */
.qd-money { }
.qd-money > span:first-child { float: inline-start; }
.qd-money > span:last-child { float: inline-end; }
.qd-money::after { content: ""; display: block; clear: both; }

.qd-hl { background: #ff0; }
.qd-side { vertical-align: middle; }
.qd-total td { font-weight: 700; }

/* Lower half */
.qd-foot { display: grid; grid-template-columns: 1.35fr 1fr; gap: 6mm; align-items: start; }
.qd-list { margin: 0; padding-inline-start: 5mm; }
.qd-terms__split { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-block-start: 1.5mm; }

.qd-totals { inline-size: 100%; border-collapse: collapse; background: #dae9f8; }
.qd-totals td { border: 1px solid #000; padding: 1mm 1.5mm; }
.qd-totals td:first-child { text-align: end; }

.qd-signs { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-block-start: 25mm; }
.qd-sign { min-inline-size: 0; text-align: center; overflow-wrap: anywhere; }

/* The signature sits in the same 12mm the empty line always left, so the page does not grow. */
.qd-sign__space { display: flex; align-items: flex-end; justify-content: center; block-size: 12mm; }
.qd-sign__image { display: block; max-block-size: 12mm; max-inline-size: 45mm; object-fit: contain; }
.qd-sign__line { border-block-end: 1px solid #000; margin-inline: 4mm; margin-block-end: 1mm; }

@media print {
  /*
   * Keep the outermost borders 1mm inside the printable area. With every box flush
   * against the edge, Safari's print rounding dropped the last pixel column, so the
   * right border of the party box, both line tables and the totals vanished. Chrome
   * happened to keep it; this does not rely on either.
   */
  .qd { inline-size: auto; padding-block: 0; padding-inline: 1mm; }

  /*
   * Vuetify's app shell is at least 100dvh tall. Chrome resolves that against the
   * paper when printing; Safari resolves it against the browser window, so any
   * window taller than one printed page pushed the shell onto a blank second page.
   */
  :global(.v-application__wrap) { min-height: 0 !important; }

  .qd,
  .qd * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  :global(html),
  :global(body),
  :global(.v-application),
  :global(.v-application__wrap) { background: #fff !important; }

  .qd-lines tr,
  .qd-kv tr,
  .qd-list li { break-inside: avoid; }

  .qd-head,
  .qd-parties,
  .qd-totals,
  .qd-signs { break-inside: avoid; }

  @page { size: A4 landscape; margin: 12mm; }
}
</style>
