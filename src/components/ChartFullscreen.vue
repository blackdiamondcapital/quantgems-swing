<script setup>
import { computed, onUnmounted, ref } from 'vue'
import { MAIN_SITE_URL } from '../lib/siteLinks'

const props = defineProps({
  rows: { type: Array, default: () => [] },
  startIndex: { type: Number, default: 0 },
  period: { type: String, default: '1D' },
  autoPlay: { type: Boolean, default: false },
})

const emit = defineEmits(['close'])

const frameRef = ref(null)
const embedReady = ref(false)

const mainOrigin = (() => {
  try {
    return new URL(MAIN_SITE_URL).origin
  } catch {
    return 'https://www.quantgems.com'
  }
})()

const initialIndex = computed(() => {
  const n = props.rows.length
  if (!n) return 0
  return Math.min(Math.max(0, Number(props.startIndex) || 0), n - 1)
})

const initialRow = computed(() => props.rows[initialIndex.value] || null)

function getStoredToken() {
  try {
    return localStorage.getItem('quantgem_auth_token') || ''
  } catch {
    return ''
  }
}

const src = computed(() => {
  const row = initialRow.value
  if (!row?.symbol) return ''
  const u = new URL('/', MAIN_SITE_URL)
  u.searchParams.set('symbol', String(row.symbol))
  if (row.name) u.searchParams.set('name', String(row.name))
  const period = String(props.period || '1D').toUpperCase()
  if (period === '1W' || period === '1M') u.searchParams.set('period', period)
  u.searchParams.set('embed', '1')
  const token = getStoredToken()
  if (token) {
    const hash = new URLSearchParams()
    hash.set('token', token)
    u.hash = hash.toString()
  }
  return u.toString()
})

function sendOpenChartToFrame() {
  const win = frameRef.value?.contentWindow
  const row = initialRow.value
  if (!win || !row?.symbol) return
  try {
    win.postMessage(
      {
        type: 'qg-embed-open-chart',
        symbol: String(row.symbol),
        name: row.name ? String(row.name) : '',
        period: String(props.period || '1D').toUpperCase(),
        carouselItems: props.rows.map((item) => ({
          symbol: String(item.symbol || ''),
          name: item.name ? String(item.name) : '',
        })),
        carouselIndex: initialIndex.value,
        carouselEnabled: props.rows.length > 1,
        carouselPlaying: Boolean(props.autoPlay && props.rows.length > 1),
        carouselContext: 'screener',
        carouselIntervalSeconds: 5,
        token: getStoredToken(),
      },
      mainOrigin,
    )
  } catch {}
}

function onFrameLoad() {
  sendOpenChartToFrame()
}

function onMessage(event) {
  if (event?.origin !== mainOrigin) return
  const type = event?.data?.type
  if (type === 'qg-embed-ready') {
    embedReady.value = true
    sendOpenChartToFrame()
  } else if (type === 'qg-embed-close') {
    emit('close')
  }
}

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}

document.body.style.overflow = 'hidden'
window.addEventListener('message', onMessage)
window.addEventListener('keydown', onKey)
onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('message', onMessage)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="fs" role="dialog" aria-modal="true" aria-label="技術分析全螢幕">
    <button
      v-if="!embedReady"
      type="button"
      class="fallback-close"
      @click="emit('close')"
    >返回選股</button>
    <iframe
      v-if="src"
      ref="frameRef"
      class="frame"
      :src="src"
      title="QuantGems 技術分析"
      referrerpolicy="no-referrer"
      allow="fullscreen"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals"
      @load="onFrameLoad"
    />
  </div>
</template>

<style scoped>
.fs {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  background: #080f1c;
}
.fallback-close {
  position: fixed;
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: 12px;
  z-index: 90;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(232, 201, 138, 0.35);
  background: rgba(8, 15, 28, 0.88);
  color: #f4e6c4;
  font-size: 13px;
  cursor: pointer;
}
.frame {
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  border: 0;
  background: #080f1c;
}
</style>
