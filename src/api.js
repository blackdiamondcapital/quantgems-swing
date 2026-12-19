function apiBase() {
  const backend = String(import.meta.env.VITE_BACKEND_URL || '')
    .trim()
    .replace(/\/$/, '')
  if (/^https?:\/\//i.test(backend)) return `${backend}/api`
  return '/api'
}

function authHeaders() {
  try {
    const token = localStorage.getItem('quantgem_auth_token')
    if (!token) return {}
    return { Authorization: `Bearer ${token}` }
  } catch {
    return {}
  }
}

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(`${apiBase()}${path}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...authHeaders(),
        ...(options.headers || {}),
      },
      ...options,
    })
  } catch {
    const err = new Error('掃描逾時：週線／月線第一次較久，連線被中斷，請再按一次「一鍵評分選股」')
    err.status = 524
    throw err
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = String(json?.error || json?.message || '').trim()
    const timedOut = res.status === 502 || res.status === 503 || res.status === 504 || res.status === 524
    const err = new Error(
      timedOut
        ? '掃描逾時：全市場評分第一次較久，請再按一次「一鍵評分選股」'
        : (detail || `HTTP ${res.status}`),
    )
    err.status = res.status
    err.payload = json
    throw err
  }
  return json
}

export const api = {
  meta: () => request('/swing-engine/meta'),
  scan: (params = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return
      qs.set(k, String(v))
    })
    const q = qs.toString()
    return request(`/swing-engine${q ? `?${q}` : ''}`)
  },
  addWatchlist: (symbols = [], group = 0) => {
    const list = [...new Set((symbols || []).map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))]
    const qs = new URLSearchParams({
      symbols: list.join(','),
      group: String(group || 0),
    })
    return request(`/user/watchlist/add-bulk?${qs}`)
  },
}
