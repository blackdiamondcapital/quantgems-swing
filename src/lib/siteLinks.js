export const MAIN_SITE_URL = 'https://www.quantgems.com/'
export const PRICING_URL = 'https://www.quantgems.com/pricing'
export const SWING_SITE_URL = 'https://swing.quantgems.com/'
export const FINENGINE_URL = 'https://fs.quantgems.com/'
export const WARRANT_URL = 'https://warrant.quantgems.com/'

export function stockPublicUrl(symbol) {
  const code = String(symbol || '').trim()
  return `${MAIN_SITE_URL}stock/${encodeURIComponent(code)}`
}

/** 主站技術分析全螢幕 K 線（/technical-analysis?symbol=） */
export function technicalAnalysisFullscreenUrl(symbol, name = '') {
  const code = String(symbol || '').trim()
  const qs = new URLSearchParams()
  if (code) qs.set('symbol', code)
  const label = String(name || '').trim()
  if (label) qs.set('name', label)
  const q = qs.toString()
  return `${MAIN_SITE_URL}technical-analysis${q ? `?${q}` : ''}`
}
