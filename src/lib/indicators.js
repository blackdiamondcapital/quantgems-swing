function isNum(v) {
  return Number.isFinite(v)
}

function wma(arr, period) {
  const p = Math.max(1, Math.floor(period))
  const out = arr.map(() => null)
  if (p === 1) return arr.map((v) => (isNum(v) ? v : null))
  const weightSum = (p * (p + 1)) / 2
  for (let i = p - 1; i < arr.length; i += 1) {
    let acc = 0
    let ok = true
    for (let j = 0; j < p; j += 1) {
      const v = arr[i - j]
      if (!isNum(v)) {
        ok = false
        break
      }
      acc += v * (p - j)
    }
    out[i] = ok ? acc / weightSum : null
  }
  return out
}

/** 與主站多空線相同：HMA base，四捨五入至小數 2 位 */
export function computeHmaBaseSeries(closes, period) {
  const xs = Array.isArray(closes) ? closes : []
  const n = Math.max(2, Math.floor(Number(period) || 77))
  const n2 = Math.max(1, Math.floor(n / 2))
  const ns = Math.max(1, Math.floor(Math.sqrt(n)))
  const wmaN = wma(xs, n)
  const wmaN2 = wma(xs, n2)
  const diff = xs.map((_, i) => {
    const a = wmaN2[i]
    const b = wmaN[i]
    return isNum(a) && isNum(b) ? 2 * a - b : null
  })
  return wma(diff, ns).map((v) => (isNum(v) ? Number(v.toFixed(2)) : null))
}

export function computeOrcSeries(bars, period = 100) {
  const n = Math.max(2, Math.floor(period))
  const list = Array.isArray(bars) ? bars : []
  const out = list.map(() => null)
  for (let end = n - 1; end < list.length; end += 1) {
    const tps = []
    let ok = true
    for (let i = end - n + 1; i <= end; i += 1) {
      const h = Number(list[i].high)
      const l = Number(list[i].low)
      const c = Number(list[i].close)
      if (![h, l, c].every(isNum)) {
        ok = false
        break
      }
      tps.push((h + l + c) / 3)
    }
    if (!ok) continue
    const tpMa = tps.reduce((a, b) => a + b, 0) / n
    const mad = tps.reduce((a, b) => a + Math.abs(b - tpMa), 0) / n
    if (!isNum(mad) || mad === 0) continue
    out[end] = Number(((tps[tps.length - 1] - tpMa) / (0.015 * mad)).toFixed(2))
  }
  return out
}
