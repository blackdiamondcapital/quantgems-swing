<script setup>
import { onMounted, ref } from 'vue'
import { useAuth } from './lib/auth'
import { MAIN_SITE_URL } from './lib/siteLinks'
import AuthBar from './components/AuthBar.vue'
import Workspace from './components/Workspace.vue'

const {
  isAuthenticated,
  user,
  setToken,
  fetchCurrentUser,
  consumeOAuthCallbackFromUrl,
} = useAuth()

const authStatus = ref('')

onMounted(async () => {
  const oauth = consumeOAuthCallbackFromUrl()
  if (oauth.error) {
    authStatus.value = `登入失敗：${oauth.error}`
  } else if (oauth.token) {
    setToken(oauth.token)
    const me = await fetchCurrentUser()
    authStatus.value = me.success ? '已用 Google 登入' : (me.error || '登入狀態同步失敗')
  } else if (isAuthenticated.value && !user.value) {
    await fetchCurrentUser()
  }
})
</script>

<template>
  <div class="page">
    <header class="top">
      <a class="brand" :href="MAIN_SITE_URL" target="_blank" rel="noopener noreferrer">
        <span class="kicker">QuantGems®</span>
        <strong>多頭波段起漲選股</strong>
      </a>
      <nav class="top-links">
        <a :href="MAIN_SITE_URL" target="_blank" rel="noopener noreferrer">QuantGems® 主站</a>
        <AuthBar />
      </nav>
    </header>
    <p v-if="authStatus" class="auth-status">{{ authStatus }}</p>
    <Workspace />
    <footer class="foot">
      評分代表技術條件符合程度，不代表上漲機率。僅供研究參考，非投資建議。
    </footer>
  </div>
</template>

<style scoped>
.page {
  max-width: 1180px;
  margin: 0 auto;
  padding: 16px 16px 48px;
}
.top {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}
.brand {
  text-decoration: none;
  color: inherit;
}
.kicker {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.22em;
  color: var(--brass);
}
.brand strong {
  font-size: 20px;
  letter-spacing: 0.08em;
  color: var(--ivory-bright);
}
.top-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.top-links > a {
  color: var(--paper-dim);
  text-decoration: none;
  font-size: 13px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
.auth-status {
  color: var(--paper-dim);
  font-size: 13px;
}
.foot {
  margin-top: 28px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.6;
}
</style>
