import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const DEFAULT_SITE_URL = 'https://swing.quantgems.com'

function siteUrlPlugin(siteUrl) {
  return {
    name: 'inject-site-url',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('%VITE_SITE_URL%')) return html
        return html.split('%VITE_SITE_URL%').join(siteUrl)
      },
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const siteUrl = String(env.VITE_SITE_URL || process.env.VITE_SITE_URL || DEFAULT_SITE_URL)
    .trim()
    .replace(/\/$/, '') || DEFAULT_SITE_URL
  const apiTarget = String(env.VITE_BACKEND_URL || 'http://127.0.0.1:3002').replace(/\/$/, '')

  return {
    plugins: [vue(), siteUrlPlugin(siteUrl)],
    server: {
      port: 5190,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
