<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { MAIN_SITE_URL } from '../lib/siteLinks'

const props = defineProps({
  rows: { type: Array, default: () => [] },
  startIndex: { type: Number, default: 0 },
  period: { type: String, default: '1D' },
})

const emit = defineEmits(['close'])

const index = ref(0)
const intervalSec = ref(5)
const playing = ref(false)
const loop = ref(true)
let timer = null

const intervals = [3, 5, 10, 15]
const current = computed(() => props.rows[index.value] || null)
const periodLabel = computed(() => (props.period === '1W' ? '週線' : props.period === '1M' ? '月線' : '日線'))

const src = computed(() => {
  const row = current.value
  if (!row?.symbol) return ''
  const u = new URL('/', MAIN_SITE_URL)
  u.searchParams.set('symbol', String(row.symbol))
  if (row.name) u.searchParams.set('name', String(row.name))
  const period = String(props.period || '1D').toUpperCase()
  if (period === '1W' || period === '1M') u.searchParams.set('period', period)
  u.searchParams.set('embed', '1')
  let token = ''
  try { token = localStorage.getItem('quantgem_auth_token') || '' } catch {}
  if (token) {
    const hash = new URLSearchParams()
    hash.set('token', token)
    u.hash = hash.toString()
  }
  return u.toString()
})

function stopTimer() {
  if (timer) clearInterval(timer)
  timer = null
  playing.value = false
}

function step(dir) {
  const n = props.rows.length
  if (!n) return
  let next = index.value + dir
  if (loop.value) next = (next + n) % n
  else next = Math.min(n - 1, Math.max(0, next))
  index.value = next
  if (!loop.value && (index.value === 0 && dir < 0 || index.value === n - 1 && dir > 0)) stopTimer()
}

function play() {
  if (props.rows.length < 2) return
  stopTimer()
  playing.value = true
  timer = setInterval(() => step(1), intervalSec.value * 1000)
}

function pause() {
  if (timer) clearInterval(timer)
  timer = null
  playing.value = false
}

function stop() {
  pause()
  index.value = Math.min(Math.max(0, props.startIndex), Math.max(0, props.rows.length - 1))
}

function onKey(e) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowRight') step(1)
  else if (e.key === 'ArrowLeft') step(-1)
}

watch(() => props.startIndex, (n) => {
  index.value = Math.min(Math.max(0, n), Math.max(0, props.rows.length - 1))
}, { immediate: true })

watch(intervalSec, () => {
  if (playing.value) play()
})

document.body.style.overflow = 'hidden'
window.addEventListener('keydown', onKey)
onUnmounted(() => {
  pause()
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="fs" role="dialog" aria-modal="true" aria-label="技術分析全螢幕">
    <header class="bar">
      <div class="id" v-if="current">
        <strong>{{ current.symbol }}</strong>
        <span>{{ current.name }}</span>
        <b>{{ current.score }} 分</b>
        <em>{{ periodLabel }} · {{ index + 1 }} / {{ rows.length }}</em>
      </div>
      <div class="controls">
        <button type="button" @click="step(-1)">上一檔</button>
        <button type="button" @click="step(1)">下一檔</button>
        <button type="button" :disabled="playing" @click="play">播放</button>
        <button type="button" :disabled="!playing" @click="pause">暫停</button>
        <button type="button" @click="stop">停止</button>
        <label class="loop">
          <input v-model="loop" type="checkbox" />
          循環
        </label>
        <label>
          間隔
          <select v-model.number="intervalSec">
            <option v-for="sec in intervals" :key="sec" :value="sec">{{ sec }} 秒</option>
          </select>
        </label>
        <button type="button" class="close" @click="emit('close')">返回選股</button>
      </div>
    </header>
    <iframe
      v-if="src"
      :key="current?.symbol"
      class="frame"
      :src="src"
      title="QuantGems 技術分析"
      referrerpolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals"
    />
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
  padding-top: env(safe-area-inset-top, 0px);
}
.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(232, 201, 138, 0.2);
}
.id {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
  color: #f7edd4;
}
.id strong { font-size: 18px; }
.id span, .id em { color: rgba(232, 201, 138, 0.8); font-style: normal; }
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.controls button, .controls select {
  min-height: 40px;
}
.loop {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 40px;
  color: #f4e6c4;
}
.close {
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  font-weight: 700;
  border: 0;
}
.frame {
  flex: 1;
  width: 100%;
  min-height: 0;
  border: 0;
  background: #0b1220;
}
</style>
