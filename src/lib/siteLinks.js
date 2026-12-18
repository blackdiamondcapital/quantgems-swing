export const MAIN_SITE_URL = 'https://www.quantgems.com/'
export const PRICING_URL = 'https://www.quantgems.com/pricing'
export const SWING_SITE_URL = 'https://swing.quantgems.com/'
export const FINENGINE_URL = 'https://fs.quantgems.com/'
export const WARRANT_URL = 'https://warrant.quantgems.com/'

export function stockPublicUrl(symbol) {
  const code = String(symbol || '').trim()
  return `${MAIN_SITE_URL}stock/${encodeURIComponent(code)}`
}
