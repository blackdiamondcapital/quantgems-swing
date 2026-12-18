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
  const res = await fetch(path, {
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
    ...options,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = String(json?.error || json?.message || '').trim()
    const err = new Error(detail || `HTTP ${res.status}`)
    err.status = res.status
    err.payload = json
    throw err
  }
  return json
}

export const api = {
  meta: () => request('/api/swing-engine/meta'),
  scan: (params = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return
      qs.set(k, String(v))
    })
    const q = qs.toString()
    return request(`/api/swing-engine${q ? `?${q}` : ''}`)
  },
}
