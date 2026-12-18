<script setup>
import { computed, defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue'
import { api } from '../api'
import { useAuth } from '../lib/auth'
import { canUseScreener } from '../utils/planAccess'
import { PRICING_URL } from '../lib/siteLinks'
import { buildOAuthStartUrl } from '../lib/oauthStart'

const ChartFullscreen = defineAsyncComponent(() => import('./ChartFullscreen.vue'))

const STORE = 'qg.swing.bull.v1'
const PERIODS = [
  { id: '1D', label: '日線' },
  { id: '1W', label: '週線' },
  { id: '1M', label: '月線' },
]

const { isAuthenticated, user } = useAuth()
const allowed = computed(() => canUseScreener(user.value))

const defaults = ref({})
const items = ref([])
const params = reactive({
  date: '',
  market: 'listed_otc',
  period: '1D',
  sort: 'score',
  minScore: 60,
  fibBars: 120,
  fibRatioPct: 79,
  fibBandPct: 3,
  orcPeriod: 100,
  orcLevel: 100,
  orcJustCross: 0,
  orcCrossBars: 1,
  volAvgBars: 20,
  scoreHma18Turn: 25,
  scoreOrc: 25,
  scorePtr: 25,
  scoreVolume: 15,
  scoreHma77: 10,
})
const extraOpen = ref(false)
const loading = ref(false)
const error = ref('')
const result = ref(null)
const openRow = ref('')
const chartRow = ref(null)

const rows = computed(() => {
  const list = [...(result.value?.data || [])]
  if (params.sort === 'fib') {
    list.sort((a, b) => Math.abs(Number(a.metrics?.fibDistPct)) - Math.abs(Number(b.metrics?.fibDistPct)))
  } else {
    list.sort((a, b) => b.score - a.score || String(a.symbol).localeCompare(String(b.symbol)))
  }
  return list
})

function tunable() {
  const {
    minScore, fibBars, fibRatioPct, fibBandPct, orcPeriod, orcLevel, orcJustCross, orcCrossBars,
    volAvgBars, scoreHma18Turn, scoreOrc, scorePtr, scoreVolume, scoreHma77,
  } = params
  return {
    minScore, fibBars, fibRatioPct, fibBandPct, orcPeriod, orcLevel, orcJustCross, orcCrossBars,
    volAvgBars, scoreHma18Turn, scoreOrc, scorePtr, scoreVolume, scoreHma77,
  }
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
    fibRatioPct: defaults.value.fibRatioPct ?? 79,
    fibBandPct: defaults.value.fibBandPct ?? 3,
    orcPeriod: defaults.value.orcPeriod ?? 100,
    orcLevel: defaults.value.orcLevel ?? 100,
    orcJustCross: defaults.value.orcJustCross ?? 0,
    orcCrossBars: defaults.value.orcCrossBars ?? 1,
    volAvgBars: defaults.value.volAvgBars ?? 20,
    scoreHma18Turn: defaults.value.scoreHma18Turn ?? 25,
    scoreOrc: defaults.value.scoreOrc ?? 25,
    scorePtr: defaults.value.scorePtr ?? 25,
    scoreVolume: defaults.value.scoreVolume ?? 15,
    scoreHma77: defaults.value.scoreHma77 ?? 10,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORE}.${period}`) || 'null')
    if (saved && typeof saved === 'object') Object.assign(base, saved)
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
    items.value = json?.items || []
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
    result.value = await api.scan({ ...tunable(), date: params.date, market: params.market, period: params.period })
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

function pctClass(v) {
  const n = Number(v)
  if (!Number.isFinite(n) || n === 0) return ''
  return n > 0 ? 'is-up' : 'is-down'
}

function fmtPct(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}%`
}

function openChart(row, event) {
  event?.preventDefault?.()
  event?.stopPropagation?.()
  if (!row?.symbol) return
  chartRow.value = { symbol: String(row.symbol), name: String(row.name || ''), period: params.period }
}

function fmtNum(v, digits = 2) {
  const n = Number(v)
  return Number.isFinite(n) ? n.toFixed(digits) : '—'
}

onMounted(async () => {
  await loadMeta()
})

watch(
  () => [isAuthenticated.value, allowed.value],
  ([okAuth, okPlan]) => {
    if (okAuth && okPlan && !result.value && !loading.value) runScan()
  },
  { immediate: true },
)
</script>

<template>
  <section>
    <header class="hero">
      <p class="lead">
        多頭波段起漲選股：先找收盤貼近黃金切割線的相對低檔，再依多空線、ORC、小不點 DIF 與成交量獨立計分。日、週、月參數分開保存。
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
      <label>
        排序
        <select v-model="params.sort">
          <option value="score">總分由高到低</option>
          <option value="fib">距離黃金切割線由近到遠</option>
        </select>
      </label>
      <button type="button" class="cta" :disabled="loading" @click="runScan">
        {{ loading ? '掃描中…' : '一鍵評分選股' }}
      </button>
      <button type="button" class="ghost" @click="restoreDefaults">恢復預設值</button>
      <button type="button" class="ghost" @click="extraOpen = !extraOpen">
        {{ extraOpen ? '收合參數' : '調整參數' }}
      </button>
    </div>

    <div v-if="extraOpen" class="params">
      <label>黃金切割根數 <input v-model.number="params.fibBars" type="number" min="12" /></label>
      <label>黃金切割比例 % <input v-model.number="params.fibRatioPct" type="number" min="0" max="100" /></label>
      <label>距離切割線 ±% <input v-model.number="params.fibBandPct" type="number" min="0" step="0.1" /></label>
      <label>ORC 週期 <input v-model.number="params.orcPeriod" type="number" min="2" /></label>
      <label>ORC 門檻 <input v-model.number="params.orcLevel" type="number" /></label>
      <label class="check">
        剛向上突破門檻
        <input
          type="checkbox"
          :checked="Number(params.orcJustCross) >= 1"
          @change="params.orcJustCross = $event.target.checked ? 1 : 0"
        />
      </label>
      <label>突破根數 <input v-model.number="params.orcCrossBars" type="number" min="1" /></label>
      <label>均量根數 <input v-model.number="params.volAvgBars" type="number" min="2" /></label>
      <label>多空18分數 <input v-model.number="params.scoreHma18Turn" type="number" min="0" /></label>
      <label>ORC 分數 <input v-model.number="params.scoreOrc" type="number" min="0" /></label>
      <label>小不點分數 <input v-model.number="params.scorePtr" type="number" min="0" /></label>
      <label>成交量分數 <input v-model.number="params.scoreVolume" type="number" min="0" /></label>
      <label>多空77分數 <input v-model.number="params.scoreHma77" type="number" min="0" /></label>
    </div>

    <p v-if="error" class="err">{{ error }}</p>
    <p v-else-if="loading" class="hint">正在掃描上市／上櫃日線，約需數十秒…</p>
    <p v-else-if="result" class="hint">
      基準日 {{ result.asOfDate }} · 掃描 {{ result.scanned }} 檔 · 入選 {{ result.count }} 檔
      <template v-if="result.emptyReason"> · {{ result.emptyReason }}</template>
    </p>
    <p v-else class="hint">請按「一鍵評分選股」掃描全市場。</p>

    <div class="table-wrap">
      <table v-if="rows.length">
        <thead>
          <tr>
            <th>代號</th>
            <th>名稱</th>
            <th>收盤</th>
            <th>黃金切割</th>
            <th>距離</th>
            <th>ORC</th>
            <th>DIF</th>
            <th>總分</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="row.symbol">
            <tr @click="openRow = openRow === row.symbol ? '' : row.symbol">
              <td>
                <button
                  type="button"
                  class="sym"
                  title="技術分析全螢幕"
                  @click="openChart(row, $event)"
                >
                  {{ row.symbol }}
                </button>
              </td>
              <td>{{ row.name }}</td>
              <td class="num">{{ fmtNum(row.close) }}</td>
              <td class="num">{{ fmtNum(row.metrics?.fibPrice) }}</td>
              <td class="num" :class="pctClass(row.metrics?.fibDistPct)">{{ fmtPct(row.metrics?.fibDistPct) }}</td>
              <td class="num">{{ fmtNum(row.metrics?.orc) }}</td>
              <td class="num">{{ fmtNum(row.metrics?.dif) }}</td>
              <td class="num score">{{ row.score }}</td>
            </tr>
            <tr v-if="openRow === row.symbol" class="detail">
              <td colspan="8">
                <ul>
                  <li v-for="item in items" :key="item.key">
                    <span>{{ item.label }}</span>
                    <b :class="row.hit?.[item.key] ? 'is-up' : ''">{{ row.points?.[item.key] || 0 }}</b>
                  </li>
                </ul>
                <button type="button" class="chart-link" @click="openChart(row, $event)">
                  開{{ params.period === '1W' ? '週線' : params.period === '1M' ? '月線' : '日線' }}技術分析全螢幕
                </button>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <p v-else-if="result && !loading" class="hint">{{ result.emptyReason || '沒有達到最低分數的股票。可把最低分數降到 60 試試。' }}</p>
    </div>
    <Teleport to="body">
      <ChartFullscreen
        v-if="chartRow"
        :symbol="chartRow.symbol"
        :name="chartRow.name"
        :period="chartRow.period"
        @close="chartRow = null"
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
input, select {
  min-height: 40px;
  min-width: 7.5rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(8, 15, 28, 0.7);
  color: var(--ivory);
  padding: 0 10px;
}
.err { color: var(--up); }
.hint { color: var(--muted); font-size: 13px; }
.table-wrap { overflow-x: auto; }
table {
  width: 100%;
  border-collapse: collapse;
  min-width: 640px;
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
