<script setup>
import { computed, defineAsyncComponent, onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import { useAuth } from '../lib/auth'
import { canUseScreener } from '../utils/planAccess'
import { PRICING_URL } from '../lib/siteLinks'
import { buildOAuthStartUrl } from '../lib/oauthStart'

const ChartFullscreen = defineAsyncComponent(() => import('./ChartFullscreen.vue'))

const STORE = 'qg.swing.bull.v8'
const PERIODS = [
  { id: '1D', label: '日' },
  { id: '1W', label: '週' },
  { id: '1M', label: '月' },
]
const DIF_POSITIONS = [
  { id: 'any', label: '不限' },
  { id: 'gt0', label: '大於 0' },
  { id: 'lt0', label: '小於 0' },
]
const BOOL_KEYS = [
  'useOrc',
  'useHma18Cross',
  'useHma77Cross',
  'useHmaGolden',
  'usePtrDifUp',
  'useMagicK',
  'useFib',
]
const NUM_KEYS = [
  'orcPeriod',
  'orcLevel',
  'hma18Period',
  'hma77Period',
  'ptrFastPeriod',
  'ptrSlowPeriod',
  'fibBars',
  'fibLoPct',
  'fibHiPct',
]

const { isAuthenticated, user } = useAuth()
const allowed = computed(() => canUseScreener(user.value))

const defaults = ref({})
const params = reactive({
  date: '',
  market: 'listed_otc',
  period: '1D',
  useOrc: true,
  useHma18Cross: true,
  useHma77Cross: true,
  useHmaGolden: true,
  usePtrDifUp: true,
  ptrDifPos: 'any',
  useMagicK: true,
  useFib: true,
  orcPeriod: 100,
  orcLevel: 100,
  hma18Period: 18,
  hma77Period: 77,
  ptrFastPeriod: 130,
  ptrSlowPeriod: 140,
  fibBars: 120,
  fibLoPct: 62,
  fibHiPct: 100,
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
const checkedCount = computed(() => BOOL_KEYS.filter((key) => Boolean(params[key])).length)

function tunable() {
  const out = { ptrDifPos: params.ptrDifPos }
  for (const key of BOOL_KEYS) out[key] = Boolean(params[key])
  for (const key of NUM_KEYS) out[key] = params[key]
  return out
}

function persist(period = params.period) {
  try {
    localStorage.setItem(`${STORE}.${period}`, JSON.stringify(tunable()))
  } catch {}
}

function applySaved(period) {
  const base = {
    useOrc: defaults.value.useOrc ?? true,
    useHma18Cross: defaults.value.useHma18Cross ?? true,
    useHma77Cross: defaults.value.useHma77Cross ?? true,
    useHmaGolden: defaults.value.useHmaGolden ?? true,
    usePtrDifUp: defaults.value.usePtrDifUp ?? true,
    ptrDifPos: defaults.value.ptrDifPos ?? 'any',
    useMagicK: defaults.value.useMagicK ?? true,
    useFib: defaults.value.useFib ?? true,
    orcPeriod: defaults.value.orcPeriod ?? 100,
    orcLevel: defaults.value.orcLevel ?? 100,
    hma18Period: defaults.value.hma18Period ?? 18,
    hma77Period: defaults.value.hma77Period ?? 77,
    ptrFastPeriod: defaults.value.ptrFastPeriod ?? 130,
    ptrSlowPeriod: defaults.value.ptrSlowPeriod ?? 140,
    fibBars: defaults.value.fibBars ?? 120,
    fibLoPct: defaults.value.fibLoPct ?? 62,
    fibHiPct: defaults.value.fibHiPct ?? 100,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(`${STORE}.${period}`) || 'null')
    if (saved && typeof saved === 'object') {
      for (const key of BOOL_KEYS) {
        if (typeof saved[key] === 'boolean') base[key] = saved[key]
      }
      if (saved.ptrDifPos === 'any' || saved.ptrDifPos === 'gt0' || saved.ptrDifPos === 'lt0') {
        base.ptrDifPos = saved.ptrDifPos
      }
      for (const key of NUM_KEYS) {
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

function setAllConditions(checked) {
  for (const key of BOOL_KEYS) params[key] = checked
  persist()
}

function setPeriod(period) {
  if (period === params.period) return
  persist(params.period)
  applySaved(period)
  result.value = null
  error.value = ''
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
  if (!checkedCount.value) {
    error.value = '請至少勾選一項選股條件'
    return
  }
  loading.value = true
  error.value = ''
  notice.value = ''
  try {
    persist()
    result.value = await api.scan({
      ...tunable(),
      date: params.date,
      market: params.market,
      period: params.period,
    })
    selected.value = new Set((result.value?.data || []).map((row) => row.symbol))
  } catch (err) {
    result.value = null
    error.value = err?.status === 401
      ? '請先登入'
      : err?.status === 403
        ? '波段起漲引擎需 Pro 方案'
        : (err?.status === 502 || err?.status === 504 || err?.status === 524)
          ? '掃描逾時：全市場掃描第一次較久，請再按一次「一鍵選股」'
          : (err?.message || '選股失敗')
  } finally {
    loading.value = false
  }
}

function openChart(row, event, autoPlay = false) {
  event?.preventDefault?.()
  event?.stopPropagation?.()
  if (!row?.symbol) return
  const list = rows.value
  const index = list.findIndex((item) => item.symbol === row.symbol)
  chartState.value = {
    index: Math.max(0, index),
    period: params.period,
    autoPlay,
    rows: list.map((item) => ({
      symbol: item.symbol,
      name: item.name,
    })),
  }
}

function startCarousel() {
  if (!rows.value.length) return
  openChart(rows.value[0], null, true)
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
  <section class="workspace">
    <div v-if="!isAuthenticated" class="gate">
      <p>請用與主站相同的 Google 帳號登入後使用。</p>
      <button type="button" class="cta" @click="runScan">Google 登入</button>
    </div>
    <div v-else-if="!allowed" class="gate">
      <p>波段起漲引擎與選股策略相同，需 Pro 試用或訂閱。</p>
      <a class="cta-link" :href="PRICING_URL" target="_blank" rel="noopener noreferrer">查看方案</a>
    </div>

    <div class="top-controls">
      <div class="period-block">
        <span class="block-label">選股週期</span>
        <div class="periods" role="tablist" aria-label="選股週期">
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
      </div>

      <label class="field">
        <span>基準日（空白＝最近交易日）</span>
        <input v-model="params.date" type="date" />
      </label>

      <label class="field">
        <span>市場</span>
        <select v-model="params.market">
          <option value="listed_otc">上市＋上櫃</option>
          <option value="listed">上市</option>
          <option value="otc">上櫃</option>
        </select>
      </label>
    </div>

    <div class="conditions-card">
      <div class="conditions-head">
        <div>
          <span class="block-label">選股條件</span>
          <span class="cond-meta">已勾選 {{ checkedCount }} / {{ BOOL_KEYS.length }} 項 · 已勾選條件須全部成立</span>
        </div>
        <div class="cond-quick">
          <button type="button" class="mini-btn" @click="setAllConditions(true)">全選</button>
          <button type="button" class="mini-btn" @click="setAllConditions(false)">全部取消</button>
        </div>
      </div>

      <div class="conditions-grid">
        <label class="cond-item" :class="{ active: params.useOrc }">
          <input v-model="params.useOrc" type="checkbox" @change="persist()" />
          <span>ORC 大於 {{ params.orcLevel }}</span>
        </label>

        <label class="cond-item" :class="{ active: params.useHma18Cross }">
          <input v-model="params.useHma18Cross" type="checkbox" @change="persist()" />
          <span>股價剛站上多空{{ params.hma18Period }}</span>
        </label>

        <label class="cond-item" :class="{ active: params.useHma77Cross }">
          <input v-model="params.useHma77Cross" type="checkbox" @change="persist()" />
          <span>股價剛站上多空{{ params.hma77Period }}</span>
        </label>

        <label class="cond-item" :class="{ active: params.useHmaGolden }">
          <input v-model="params.useHmaGolden" type="checkbox" @change="persist()" />
          <span>多空趨勢黃金交叉</span>
        </label>

        <div class="cond-item cond-item--dif" :class="{ active: params.usePtrDifUp }">
          <label class="cond-check-row">
            <input v-model="params.usePtrDifUp" type="checkbox" @change="persist()" />
            <span>小不點 DIF 向上</span>
          </label>
          <div class="dif-pos" :class="{ muted: !params.usePtrDifUp }">
            <span class="dif-pos-label">DIF 位置</span>
            <div class="dif-seg" role="radiogroup" aria-label="DIF 位置">
              <button
                v-for="opt in DIF_POSITIONS"
                :key="opt.id"
                type="button"
                role="radio"
                :disabled="!params.usePtrDifUp"
                :aria-checked="params.ptrDifPos === opt.id"
                :class="{ on: params.ptrDifPos === opt.id }"
                @click="params.ptrDifPos = opt.id; persist()"
              >{{ opt.label }}</button>
            </div>
          </div>
        </div>

        <label class="cond-item" :class="{ active: params.useMagicK }">
          <input v-model="params.useMagicK" type="checkbox" @change="persist()" />
          <span>神奇K線剛翻紅</span>
        </label>

        <label class="cond-item" :class="{ active: params.useFib }">
          <input v-model="params.useFib" type="checkbox" @change="persist()" />
          <span>黃金切割 {{ params.fibHiPct }}%～{{ params.fibLoPct }}%</span>
        </label>
      </div>
    </div>

    <div class="actions">
      <button
        type="button"
        class="cta cta-scan"
        :disabled="loading || !checkedCount"
        @click="runScan"
      >
        {{ loading ? '選股中…' : '一鍵選股' }}
      </button>
      <button type="button" class="ghost" @click="extraOpen = !extraOpen">
        {{ extraOpen ? '收合指標參數' : '調整指標參數' }}
      </button>
      <button type="button" class="ghost" @click="restoreDefaults">恢復預設值</button>
      <button
        v-if="rows.length"
        type="button"
        class="ghost"
        @click="startCarousel"
      >圖表輪播（{{ rows.length }}）</button>
      <button
        type="button"
        class="ghost"
        :disabled="adding || !rows.length"
        @click="addChecked"
      >勾選加入自選</button>
    </div>

    <div v-if="extraOpen" class="params">
      <label class="field">
        <span>ORC 週期</span>
        <input v-model.number="params.orcPeriod" type="number" min="2" max="300" @change="persist()" />
      </label>
      <label class="field">
        <span>ORC 門檻</span>
        <input v-model.number="params.orcLevel" type="number" min="-500" max="500" @change="persist()" />
      </label>
      <label class="field">
        <span>多空短線週期</span>
        <input v-model.number="params.hma18Period" type="number" min="2" max="200" @change="persist()" />
      </label>
      <label class="field">
        <span>多空長線週期</span>
        <input v-model.number="params.hma77Period" type="number" min="2" max="200" @change="persist()" />
      </label>
      <label class="field">
        <span>小不點快線週期</span>
        <input v-model.number="params.ptrFastPeriod" type="number" min="2" max="300" @change="persist()" />
      </label>
      <label class="field">
        <span>小不點慢線週期</span>
        <input v-model.number="params.ptrSlowPeriod" type="number" min="3" max="400" @change="persist()" />
      </label>
      <label class="field">
        <span>黃金切割根數</span>
        <input v-model.number="params.fibBars" type="number" min="12" max="500" @change="persist()" />
      </label>
      <label class="field">
        <span>黃金切割下限 %</span>
        <input v-model.number="params.fibLoPct" type="number" min="0" max="100" @change="persist()" />
      </label>
      <label class="field">
        <span>黃金切割上限 %</span>
        <input v-model.number="params.fibHiPct" type="number" min="0" max="100" @change="persist()" />
      </label>
    </div>

    <p v-if="error" class="err">{{ error }}</p>
    <p v-else-if="notice" class="hint">{{ notice }}</p>
    <p v-else-if="loading" class="hint">正在執行所選週期選股，請稍候…</p>
    <p v-else-if="!checkedCount" class="hint">請至少勾選一項選股條件。</p>
    <p v-else-if="result" class="hint">
      基準日 {{ result.asOfDate }} · 掃描 {{ result.scanned }} 檔 · 符合 {{ result.count }} 檔
      <template v-if="result.emptyReason"> · {{ result.emptyReason }}</template>
    </p>
    <p v-else class="hint">勾選條件後，點擊「一鍵選股」立即篩選全市場。</p>

    <div class="table-wrap">
      <table v-if="rows.length">
        <thead>
          <tr>
            <th class="pick">
              <input type="checkbox" :checked="rows.length > 0 && selected.size === rows.length" @change="toggleAll" />
            </th>
            <th>股票代號</th>
            <th>股票名稱</th>
            <th class="act-col">技術分析</th>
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
            <td class="act-col">
              <button type="button" class="row-chart-btn" @click="openChart(row, $event)">看圖表</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="result && !loading" class="hint">
        {{ result.emptyReason || '沒有同時符合已勾選條件的股票，可取消部分條件或調整參數後再執行「一鍵選股」。' }}
      </p>
    </div>

    <Teleport to="body">
      <ChartFullscreen
        v-if="chartState"
        :rows="chartState.rows"
        :start-index="chartState.index"
        :period="chartState.period"
        :auto-play="chartState.autoPlay"
        @close="chartState = null"
      />
    </Teleport>
  </section>
</template>

<style scoped>
.workspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.gate {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(30, 41, 59, 0.55), rgba(8, 15, 30, 0.98));
}

.block-label {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--brass);
}

.top-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  align-items: end;
}

.period-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.periods {
  display: inline-flex;
  gap: 6px;
}

.periods button {
  min-height: 40px;
  min-width: 60px;
  padding: 0 16px;
}

.periods button.on {
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  border-color: transparent;
  font-weight: 700;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--brass);
}

.field input,
.field select {
  min-height: 40px;
  min-width: 8.5rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(8, 15, 28, 0.78);
  color: var(--ivory);
  padding: 0 10px;
  font-size: 14px;
}

.conditions-card {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(18, 28, 46, 0.78), rgba(8, 15, 28, 0.92));
}

.conditions-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-bottom: 12px;
}

.cond-meta {
  margin-left: 10px;
  font-size: 12px;
  color: var(--muted);
}

.cond-quick {
  display: inline-flex;
  gap: 8px;
}

.mini-btn {
  padding: 4px 12px;
  min-height: 30px;
  font-size: 12px;
  color: var(--paper-dim);
  border-color: var(--line);
}

.conditions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 10px;
}

.cond-item {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: rgba(8, 15, 28, 0.52);
  color: var(--muted);
  font-size: 14px;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s, color 0.2s;
}

.cond-item.active {
  border-color: var(--line-strong);
  background: rgba(212, 175, 110, 0.09);
  color: var(--ivory-bright);
}

.cond-item input[type='checkbox'] {
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
  margin: 0;
  padding: 0;
  accent-color: #d4af6e;
  cursor: pointer;
}

.cond-item--dif {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  cursor: default;
}

.cond-check-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 14px;
  color: inherit;
}

.dif-pos {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-left: 28px;
  font-size: 12px;
}

.dif-pos.muted {
  opacity: 0.45;
}

.dif-pos-label {
  color: var(--brass);
  white-space: nowrap;
}

.dif-seg {
  display: inline-flex;
  gap: 4px;
}

.dif-seg button {
  min-height: 28px;
  padding: 2px 9px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--paper-dim);
  border-color: var(--line);
}

.dif-seg button.on {
  background: rgba(232, 201, 138, 0.22);
  border-color: var(--gold);
  color: var(--ivory-bright);
  font-weight: 700;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.cta-scan {
  min-height: 44px;
  min-width: 132px;
  padding: 0 22px;
  font-size: 15px;
}

.params {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px 12px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: rgba(8, 15, 28, 0.55);
}

.params .field input {
  min-width: 0;
  width: 100%;
}

.err {
  margin: 0;
  color: var(--up);
  font-size: 13px;
}

.hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.table-wrap {
  overflow-x: auto;
}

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

th {
  color: var(--brass);
  font-size: 11px;
  letter-spacing: 0.12em;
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

.sym {
  background: none;
  border: 0;
  padding: 0;
  color: var(--ivory-bright);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
  min-height: 44px;
}

.act-col {
  width: 96px;
  text-align: right;
}

.row-chart-btn {
  padding: 4px 12px;
  min-height: 32px;
  font-size: 12px;
  color: var(--gold);
  border-color: var(--line-strong);
}

tbody tr {
  cursor: pointer;
}

tbody tr:hover td {
  background: rgba(212, 175, 110, 0.05);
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

@media (max-width: 640px) {
  .conditions-grid {
    grid-template-columns: 1fr;
  }

  .dif-pos {
    padding-left: 0;
  }

  .cta-scan {
    width: 100%;
  }
}
</style>
