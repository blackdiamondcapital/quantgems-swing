<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'
import { computeHmaBaseSeries, computeOrcSeries } from '../lib/indicators'

const props = defineProps({
  symbol: { type: String, default: '' },
  name: { type: String, default: '' },
})

const emit = defineEmits(['close'])

const root = ref(null)
const period = ref('1D')
const loading = ref(false)
const error = ref('')
const lastClose = ref(null)
const lastChange = ref(null)

let chart = null

function toIso(raw) {
  const s = String(raw || '')
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/)
  if (m) return m[1]
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

function paint(bars) {
  if (!chart) return
  const cats = bars.map((b) => b.date)
  const ohlc = bars.map((b) => [b.open, b.close, b.low, b.high])
  const vols = bars.map((b) => b.volume)
  const volColors = bars.map((b) => (b.close >= b.open ? '#f87171' : '#4ade80'))
  const closes = bars.map((b) => b.close)
  const h18 = computeHmaBaseSeries(closes, 18)
  const h77 = computeHmaBaseSeries(closes, 77)
  const orc = computeOrcSeries(bars, 100)
  const last = bars[bars.length - 1]
  lastClose.value = last?.close ?? null
  if (bars.length >= 2 && Number.isFinite(bars[bars.length - 2].close) && last?.close) {
    lastChange.value = ((last.close / bars[bars.length - 2].close) - 1) * 100
  } else {
    lastChange.value = null
  }

  chart.setOption({
    animation: false,
    backgroundColor: 'transparent',
    legend: {
      top: 4,
      right: 12,
      textStyle: { color: '#e8c98a', fontSize: 11 },
      data: ['多空18', '多空77', 'ORC'],
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      backgroundColor: 'rgba(8,15,28,0.94)',
      borderColor: 'rgba(232,201,138,0.28)',
      textStyle: { color: '#f4e6c4', fontSize: 12 },
    },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    grid: [
      { left: 56, right: 16, top: 36, height: '52%' },
      { left: 56, right: 16, top: '66%', height: '12%' },
      { left: 56, right: 16, top: '82%', height: '12%' },
    ],
    xAxis: [
      { type: 'category', data: cats, gridIndex: 0, axisLine: { lineStyle: { color: 'rgba(232,201,138,0.25)' } }, axisLabel: { show: false }, axisTick: { show: false } },
      { type: 'category', data: cats, gridIndex: 1, axisLine: { lineStyle: { color: 'rgba(232,201,138,0.25)' } }, axisLabel: { show: false }, axisTick: { show: false } },
      { type: 'category', data: cats, gridIndex: 2, axisLine: { lineStyle: { color: 'rgba(232,201,138,0.25)' } }, axisLabel: { color: 'rgba(232,201,138,0.55)', fontSize: 10 }, axisTick: { show: false } },
    ],
    yAxis: [
      { scale: true, gridIndex: 0, splitLine: { lineStyle: { color: 'rgba(232,201,138,0.08)' } }, axisLabel: { color: 'rgba(232,201,138,0.7)', fontSize: 10 } },
      { scale: true, gridIndex: 1, splitLine: { show: false }, axisLabel: { show: false } },
      { scale: true, gridIndex: 2, splitLine: { lineStyle: { color: 'rgba(232,201,138,0.08)' } }, axisLabel: { color: 'rgba(232,201,138,0.7)', fontSize: 10 } },
    ],
    dataZoom: [
      { type: 'inside', xAxisIndex: [0, 1, 2], start: 55, end: 100 },
    ],
    series: [
      {
        type: 'candlestick',
        name: 'K線',
        data: ohlc,
        xAxisIndex: 0,
        yAxisIndex: 0,
        itemStyle: {
          color: '#f87171',
          color0: '#4ade80',
          borderColor: '#ef4444',
          borderColor0: '#22c55e',
        },
      },
      {
        type: 'line',
        name: '多空18',
        data: h18,
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 1.4, color: '#fbbf24' },
      },
      {
        type: 'line',
        name: '多空77',
        data: h77,
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 1.4, color: '#38bdf8' },
      },
      {
        type: 'bar',
        name: '成交量',
        data: vols,
        xAxisIndex: 1,
        yAxisIndex: 1,
        itemStyle: { color: (p) => volColors[p.dataIndex] || '#94a3b8' },
      },
      {
        type: 'line',
        name: 'ORC',
        data: orc,
        xAxisIndex: 2,
        yAxisIndex: 2,
        showSymbol: false,
        lineStyle: { width: 1.2, color: '#e8c98a' },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: 'rgba(232,201,138,0.45)', type: 'dashed' },
          data: [{ yAxis: 100 }],
          label: { color: 'rgba(232,201,138,0.7)', fontSize: 10, formatter: '100' },
        },
      },
    ],
  }, true)
}

async function load() {
  if (!props.symbol) return
  loading.value = true
  error.value = ''
  try {
    const json = await api.priceHistory(props.symbol, period.value)
    const bars = (json.data || json.bars || []).map((r) => ({
      date: toIso(r.date),
      open: Number(r.open ?? r.open_price),
      high: Number(r.high ?? r.high_price),
      low: Number(r.low ?? r.low_price),
      close: Number(r.close ?? r.close_price),
      volume: Number(r.volume || 0),
    })).filter((b) => b.date && Number.isFinite(b.close))
    if (!bars.length) {
      error.value = '沒有價格資料'
      return
    }
    await nextTick()
    paint(bars)
    chart?.resize()
  } catch (err) {
    error.value = err?.message || '載入圖表失敗'
  } finally {
    loading.value = false
  }
}

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}

function onResize() {
  chart?.resize()
}

onMounted(async () => {
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  await nextTick()
  if (root.value) chart = echarts.init(root.value, null, { renderer: 'canvas' })
  await load()
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})

watch(period, () => { void load() })
watch(() => props.symbol, () => { void load() })
</script>

<template>
  <div class="fs" role="dialog" aria-modal="true" aria-label="技術分析全螢幕">
    <header class="fs-bar">
      <div class="fs-id">
        <strong>{{ symbol }}</strong>
        <span>{{ name }}</span>
        <b v-if="lastClose != null" :class="Number(lastChange) > 0 ? 'is-up' : Number(lastChange) < 0 ? 'is-down' : ''">
          {{ Number(lastClose).toFixed(2) }}
          <template v-if="lastChange != null"> {{ lastChange > 0 ? '+' : '' }}{{ lastChange.toFixed(2) }}%</template>
        </b>
      </div>
      <div class="fs-actions">
        <button
          v-for="p in ['1D', '1W', '1M']"
          :key="p"
          type="button"
          :class="{ on: period === p }"
          @click="period = p"
        >{{ p === '1D' ? '日' : p === '1W' ? '週' : '月' }}</button>
        <button type="button" class="close" @click="emit('close')">關閉</button>
      </div>
    </header>
    <p v-if="error" class="fs-err">{{ error }}</p>
    <p v-else-if="loading" class="fs-hint">載入 K 線…</p>
    <div ref="root" class="fs-chart" />
  </div>
</template>

<style scoped>
.fs {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  flex-direction: column;
  background: #080f1c;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.fs-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid rgba(232, 201, 138, 0.18);
}
.fs-id {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: baseline;
  color: #f7edd4;
}
.fs-id strong { font-size: 20px; letter-spacing: 0.04em; }
.fs-id span { color: rgba(232, 201, 138, 0.8); }
.fs-id b { font-variant-numeric: tabular-nums; }
.fs-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.fs-actions button {
  min-height: 40px;
  padding: 0 14px;
}
.fs-actions button.on {
  border-color: rgba(232, 201, 138, 0.55);
  background: rgba(232, 201, 138, 0.16);
  color: #f7edd4;
}
.close {
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  font-weight: 700;
  border: 0;
}
.fs-chart { flex: 1; min-height: 0; width: 100%; }
.fs-err, .fs-hint {
  margin: 0;
  padding: 8px 16px;
  color: rgba(232, 201, 138, 0.7);
}
.fs-err { color: #f3b4b8; }
.is-up { color: #f87171; }
.is-down { color: #4ade80; }
</style>
