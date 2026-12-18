<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { MAIN_SITE_URL } from '../lib/siteLinks'

const props = defineProps({
  symbol: { type: String, default: '' },
  name: { type: String, default: '' },
  period: { type: String, default: '1D' },
})

const emit = defineEmits(['close'])

const src = computed(() => {
  const u = new URL('/', MAIN_SITE_URL)
  const code = String(props.symbol || '').trim()
  if (code) u.searchParams.set('symbol', code)
  const label = String(props.name || '').trim()
  if (label) u.searchParams.set('name', label)
  const period = String(props.period || '1D').toUpperCase()
  if (period === '1W' || period === '1M') u.searchParams.set('period', period)
  u.searchParams.set('embed', '1')
  let token = ''
  try {
    token = localStorage.getItem('quantgem_auth_token') || ''
  } catch {}
  if (token) {
    const hash = new URLSearchParams()
    hash.set('token', token)
    u.hash = hash.toString()
  }
  return u.toString()
})

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => {
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="fs" role="dialog" aria-modal="true" aria-label="技術分析全螢幕">
    <button type="button" class="close" @click="emit('close')">關閉</button>
    <iframe
      v-if="symbol"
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
  background: #080f1c;
  padding-top: env(safe-area-inset-top, 0px);
}
.close {
  position: absolute;
  left: max(10px, env(safe-area-inset-left, 0px));
  bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  z-index: 2;
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(180deg, #f0d9a8, #e8c98a);
  color: #1a1408;
  font-weight: 700;
  cursor: pointer;
}
.frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #0b1220;
}
</style>
