<script setup>
import { computed, defineAsyncComponent, onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import { useAuth } from '../lib/auth'
import { canUseScreener } from '../utils/planAccess'
import { PRICING_URL } from '../lib/siteLinks'
import { buildOAuthStartUrl } from '../lib/oauthStart'

const ChartFullscreen = defineAsyncComponent(() => import('./ChartFullscreen.vue'))

const STORE = 'qg.swing.bull.v6'
const PERIODS = [
  { id: '1D', label: '日線' },
  { id: '1W', label: '週線' },
  { id: '1M', label: '月線' },
]
const PARAM_KEYS = [
  'minScore',
  'fibBars',
  'fibLoPct',
  'fibHiPct',
  'hma18Period',
  'hma77Period',
  'orcPeriod',
  'orcLevel',
  'scoreHma18Cross',
  'scoreHma77Cross',
  'scoreHmaGolden',
  'scorePtrDifGt0',
  'scoreMagicK',
  'scoreFib',
  'scoreOrc',
]

const { isAuthenticated, user } = useAuth()
const allowed = computed(() => canUseScreener(user.value))

const defaults = ref({})
const params = reactive({
  date: '',
  market: 'listed_otc',
  period: '1D',
  minScore: 60,
  fibBars: 120,
  fibLoPct: 62,
  fibHiPct: 100,
  hma18Period: 18,
  hma77Period: 77,
  orcPeriod: 100,
  orcLevel: 100,
  scoreHma18Cross: 15,
  scoreHma77Cross: 15,
  scoreHmaGolden: 20,
  scorePtrDifGt0: 10,
  scoreMagicK: 10,
  scoreFib: 15,
  scoreOrc: 15,
})
const extraOpen = ref(false)
const loading = ref(false)
const error = ref('')
const notice = ref('')
const result = ref(null)
const chartState = ref(null)
const selected = ref(new Set())
const adding = ref(false)

const rows = computed(() => [...(result.value?.data || [])])

function tunable() {
  const out = {}
  for (const key of PARAM_KEYS) out[key] = params[key]
  return out
}

function persist(period = params.period) {
  try {
    localStorage.setItem(`${STORE}.${period}`, JSON.stringify(tunable()))
  } catch {}
}

function applySaved(period) {
  const base = {
    minScore: defaults.value.minScore ?? 60,
    fibBars: defaults.value.fibBars ?? 120,
    fibLoPct: defaults.value.fibLoPct ?? 62,
    fibHiPct: defaults.value.fibHiPct ?? 100,
    hma18Period: defaults.value.hma18Period ?? 18,
    hma77Period: defaults.value.hma77Period ?? 77,
    orcPeriod: defaults.value.orcPeriod ?? 100,
    orcLevel: defaults.value.orcLevel ?? 100,
    scoreHma18Cross: defaults.value.scoreHma18Cross ?? 15,
    scoreHma77Cross: defaults.value.scoreHma77Cross ?? 15,
    scoreHmaGolden: defaults.value.scoreHmaGolden ?? 20,
    scorePtrDifGt0: defaults.value.scorePtrDifGt0 ?? 10,
    scoreMagicK: defaults.value.scoreMagicK ?? 10,
    scoreFib: defaults.value.scoreFib ?? 15,
    scoreOrc: defaults.value.scoreOrc ?? 15,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORE}.${period}`) || 'null')
    if (saved && typeof saved === 'object') {
      for (const key of PARAM_KEYS) {
        if (!Number.isFinite(Number(saved[key]))) continue
        base[key] = Math.round(Number(saved[key]))
      }
    }
  } catch {}
  Object.assign(params, base, { period })
}

function restoreDefaults() {
  try { localStorage.removeItem(`${STORE}.${params.period}`) } catch {}
  applySaved(params.period)
}

function setPeriod(period) {
  if (period === params.period) return
  persist(params.period)
  applySaved(period)
  result.value = null
}

async function loadMeta() {
  try {
    const json = await api.meta()
    defaults.value = json?.defaults || {}
    applySaved(params.period)
  } catch {
    applySaved(params.period)
  }
}

async function runScan() {
  if (!isAuthenticated.value) {
    window.location.href = buildOAuthStartUrl('google')
    return
  }
  if (!allowed.value) {
    window.open(PRICING_URL, '_blank', 'noopener,noreferrer')
    return
  }
  loading.value = true
  error.value = ''
  try {
    persist()
    result.value = await api.scan({
      ...tunable(),
      date: params.date,
      market: params.market,
      period: params.period,
    })
    selected.value = new Set((result.value?.data || []).map((row) => row.symbol))
    notice.value = ''
  } catch (err) {
    result.value = null
    error.value = err?.status === 401
      ? '請先登入'
      : err?.status === 403
        ? '波段起漲引擎需 Pro 方案'
        : (err?.status === 502 || err?.status === 504 || err?.status === 524)
          ? '掃描逾時：全市場評分第一次較久，請再按一次「一鍵評分選股」'
          : (err?.message || '掃描失敗')
  } finally {
    loading.value = false
  }
}

function openChart(row, event) {
  event?.preventDefault?.()
  event?.stopPropagation?.()
  if (!row?.symbol) return
  const list = rows.value
  const index = list.findIndex((item) => item.symbol === row.symbol)
  chartState.value = {
    index: Math.max(0, index),
    period: params.period,
    rows: list.map((item) => ({
      symbol: item.symbol,
      name: item.name,
      score: item.score,
    })),
  }
}

function toggleRow(symbol) {
  const next = new Set(selected.value)
  if (next.has(symbol)) next.delete(symbol)
  else next.add(symbol)
  selected.value = next
}

function toggleAll() {
  if (selected.value.size === rows.value.length) selected.value = new Set()
  else selected.value = new Set(rows.value.map((row) => row.symbol))
}

async function addChecked() {
  const symbols = [...selected.value]
  if (!symbols.length) {
    error.value = '請先勾選要加入的股票'
    return
  }
  adding.value = true
  notice.value = ''
  error.value = ''
  try {
    const json = await api.addWatchlist(symbols)
    notice.value = json?.success === false ? '加入自選失敗' : `已加入 ${symbols.length} 檔至自選股`
  } catch (err) {
    error.value = err?.status === 403 ? '批次加入自選需 Pro 方案' : (err?.message || '加入自選失敗')
  } finally {
    adding.value = false
  }
}

onMounted(async () => {
  await loadMeta()
})
</script>

<template>
  <section>
    <header class="hero">
      <p class="lead">
        以所選週期的多空線、小不點、神奇 K 線、黃金切割與 ORC &gt; 100 綜合評分，條件獨立計分，預設 60 分入選。僅供研究參考。
      </p>
    </header>

    <div v-if="!isAuthenticated" class="gate">
      <p>請用與主站相同的 Google 帳號登入後掃描。</p>
      <button type="button" class="cta" @click="runScan">Google 登入</button>
    </div>
    <div v-else-if="!allowed" class="gate">
      <p>波段起漲引擎與選股策略相同，需 Pro 試用或訂閱。</p>
      <a class="cta-link" :href="PRICING_URL" target="_blank" rel="noopener noreferrer">查看方案</a>
    </div>

    <div class="periods" role="tablist" aria-label="週期">
      <button
        v-for="item in PERIODS"
        :key="item.id"
        type="button"
        role="tab"
        :aria-selected="params.period === item.id"
        :class="{ on: params.period === item.id }"
        @click="setPeriod(item.id)"
      >{{ item.label }}</button>
    </div>

    <div class="toolbar">
      <label>
        基準日（空白＝最近交易日）
        <input v-model="params.date" type="date" />
      </label>
      <label>
        市場
        <select v-model="params.market">
          <option value="listed_otc">上市＋上櫃</option>
          <option value="listed">上市</option>
          <option value="otc">上櫃</option>
        </select>
      </label>
      <label>
        最低分數
        <input v-model.number="params.minScore" type="number" min="0" max="100" />
      </label>
      <button type="button" class="cta" :disabled="loading" @click="runScan">
        {{ loading ? '掃描中…' : '一鍵評分選股' }}
      </button>
      <button type="button" class="ghost" @click="restoreDefaults">恢復預設值</button>
      <button type="button" class="ghost" @click="extraOpen = !extraOpen">
        {{ extraOpen ? '收合參數' : '調整參數' }}
      </button>
      <button type="button" class="ghost" :disabled="adding || !rows.length" @click="addChecked">勾選加入自選</button>
    </div>

    <div v-if="extraOpen" class="params">
      <label>黃金切割根數 <input v-model.number="params.fibBars" type="number" min="12" max="500" /></label>
      <label>切割下限 % <input v-model.number="params.fibLoPct" type="number" min="0" max="100" /></label>
      <label>切割上限 % <input v-model.number="params.fibHiPct" type="number" min="0" max="100" /></label>
      <label>多空 18 週期 <input v-model.number="params.hma18Period" type="number" min="2" max="200" /></label>
      <label>多空 77 週期 <input v-model.number="params.hma77Period" type="number" min="2" max="200" /></label>
      <label>ORC 週期 <input v-model.number="params.orcPeriod" type="number" min="2" max="300" /></label>
      <label>ORC 門檻 <input v-model.number="params.orcLevel" type="number" min="-500" max="500" /></label>
      <label>站上 18 分數 <input v-model.number="params.scoreHma18Cross" type="number" min="0" max="100" /></label>
      <label>站上 77 分數 <input v-model.number="params.scoreHma77Cross" type="number" min="0" max="100" /></label>
      <label>多空金叉分數 <input v-model.number="params.scoreHmaGolden" type="number" min="0" max="100" /></label>
      <label>小不點分數 <input v-model.number="params.scorePtrDifGt0" type="number" min="0" max="100" /></label>
      <label>神奇 K 分數 <input v-model.number="params.scoreMagicK" type="number" min="0" max="100" /></label>
      <label>黃金切割分數 <input v-model.number="params.scoreFib" type="number" min="0" max="100" /></label>
      <label>ORC 分數 <input v-model.number="params.scoreOrc" type="number" min="0" max="100" /></label>
    </div>

    <p v-if="error" class="err">{{ error }}</p>
    <p v-else-if="notice" class="hint">{{ notice }}</p>
    <p v-else-if="loading" class="hint">正在掃描所選週期，約需數十秒…</p>
    <p v-else-if="result" class="hint">
      基準日 {{ result.asOfDate }} · 掃描 {{ result.scanned }} 檔 · 入選 {{ result.count }} 檔
      <template v-if="result.emptyReason"> · {{ result.emptyReason }}</template>
    </p>
    <p v-else class="hint">請按「一鍵評分選股」掃描全市場。</p>

    <div class="table-wrap">
      <table v-if="rows.length">
        <thead>
          <tr>
            <th class="pick">
              <input type="checkbox" :checked="rows.length > 0 && selected.size === rows.length" @change="toggleAll" />
            </th>
            <th>股票代號</th>
            <th>股票名稱</th>
            <th>選股總分</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.symbol" @click="openChart(row, $event)">
            <td class="pick" @click.stop>
              <input type="checkbox" :checked="selected.has(row.symbol)" @change="toggleRow(row.symbol)" />
            </td>
            <td>
              <button type="button" class="sym" @click="openChart(row, $event)">{{ row.symbol }}</button>
            </td>
            <td>{{ row.name }}</td>
            <td class="num score">{{ row.score }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="result && !loading" class="hint">{{ result.emptyReason || '沒有達到最低分數的股票。週線／月線可把最低分數調低再掃一次。' }}</p>
    </div>
    <Teleport to="body">
      <ChartFullscreen
        v-if="chartState"
        :rows="chartState.rows"
        :start-index="chartState.index"
        :period="chartState.period"
        @close="chartState = null"
      />
    </Teleport>
  </section>
</template>

<style scoped>
.periods {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0 0;
}
.periods button {
  min-height: 44px;
  min-width: 72px;
}
.periods button.on {
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  border-color: transparent;
  font-weight: 700;
}
.check {
  justify-content: flex-end;
}
.check input {
  min-height: 22px;
  min-width: 22px;
  width: 22px;
}
.lead {
  max-width: 46rem;
  color: var(--paper-dim);
  line-height: 1.7;
  font-size: 15px;
}
.gate {
  margin: 16px 0;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(30, 41, 59, 0.55), rgba(8, 15, 30, 0.98));
}
.toolbar,
.params {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: end;
  margin: 14px 0;
}
label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--brass);
}
.toolbar input,
.toolbar select,
.params input {
  min-height: 40px;
  min-width: 7.5rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(8, 15, 28, 0.7);
  color: var(--ivory);
  padding: 0 10px;
}
.pick {
  width: 40px;
  text-align: center;
  vertical-align: middle;
}
.pick input {
  width: 16px;
  height: 16px;
  min-width: 16px;
  min-height: 16px;
  margin: 0;
  padding: 0;
  accent-color: #d4af6e;
  cursor: pointer;
}
.err { color: var(--up); }
.hint { color: var(--muted); font-size: 13px; }
.table-wrap { overflow-x: auto; }
table {
  width: 100%;
  border-collapse: collapse;
  min-width: 0;
}
th, td {
  text-align: left;
  padding: 10px 8px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}
th { color: var(--brass); font-size: 11px; letter-spacing: 0.12em; }
.num { font-variant-numeric: tabular-nums; }
.score { color: var(--ivory-bright); font-weight: 700; }
.is-up { color: var(--up); }
.is-down { color: var(--down); }
a { color: var(--ivory-bright); }
.sym {
  background: none;
  border: 0;
  padding: 0;
  color: var(--ivory-bright);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
  min-height: 44px;
}
tbody tr { cursor: pointer; }
.detail td { background: rgba(232, 201, 138, 0.05); }
.detail ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 6px 16px;
}
.detail li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--paper-dim);
  font-size: 13px;
}
.cta-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  text-decoration: none;
  font-weight: 700;
}
.chart-link {
  display: inline-block;
  margin-top: 10px;
  color: var(--brass);
  background: none;
  border: 0;
  padding: 0;
  min-height: 44px;
  cursor: pointer;
}
</style>
