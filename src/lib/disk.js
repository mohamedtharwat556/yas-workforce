// تفكيك بيانات القرص الجاية من أداة الفحص: الماركة/الموديل/النوع/السعة/الحالة
// الأداة بتبعت النص كله ملزوق في حقل model، وبتسيب brand/type/sizeGB فاضيين.

const MARKETING_GB = [32, 60, 64, 120, 128, 160, 180, 240, 250, 256, 320, 400, 480, 500, 512, 600, 750, 800, 960, 1000, 1024, 1500, 1600, 2000, 2048, 3000, 4000, 4096, 8000, 8192]

const BRANDS = [
  'WESTERN DIGITAL', 'SK HYNIX', 'SILICON POWER', 'LITE-ON', 'SAMSUNG', 'KINGSTON', 'CRUCIAL',
  'SEAGATE', 'TOSHIBA', 'SANDISK', 'MICRON', 'KIOXIA', 'HYNIX', 'INTEL', 'HGST', 'LEXAR',
  'ADATA', 'TRANSCEND', 'PHISON', 'HIKVISION', 'TEAMGROUP', 'CORSAIR', 'PATRIOT', 'GIGABYTE',
  'APACER', 'PLEXTOR', 'MEMBLAZE', 'NETAC', 'KINGFAST', 'COLORFUL', 'RAMAXEL', 'BIWIN', 'YMTC',
  'UNITY', 'FANXIANG', 'MAXIO', 'SPCC', 'HFS', 'WDC', 'WD', 'PNY', 'APPLE', 'LENOVO', 'DELL', 'HP',
]

const HEALTH_AR = {
  healthy: 'سليمة',
  good: 'سليمة',
  ok: 'سليمة',
  passed: 'سليمة',
  normal: 'سليمة',
  warning: 'تحذير',
  warn: 'تحذير',
  caution: 'تحذير',
  unhealthy: 'تالفة',
  bad: 'تالفة',
  failing: 'تالفة',
  fail: 'تالفة',
  unknown: 'غير معروفة',
}

function escapeRe(s) {
  return s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
}

function healthArabic(h) {
  if (h == null || h === '') return ''
  const key = String(h).trim().toLowerCase()
  if (HEALTH_AR[key]) return HEALTH_AR[key]
  const first = key.split(/[\s(]/)[0]
  return HEALTH_AR[first] || String(h)
}

function detectType(text) {
  const s = String(text || '').toLowerCase()
  if (/hdd|hard disk|hard drive/.test(s)) return 'HDD'
  if (/emmc/.test(s)) return 'eMMC'
  const nvme = /nvme/.test(s)
  const ssd = /ssd|solid state/.test(s)
  if (nvme && ssd) return 'NVMe SSD'
  if (nvme) return 'NVMe'
  if (ssd) return 'SSD'
  return ''
}

// 238GiB -> 256GB (سعة التسويق اللي مكتوبة على العلبة)
function marketingCapacity(gib) {
  let best = null
  for (const c of MARKETING_GB) {
    const eq = (c * 1e9) / 2 ** 30
    const diff = Math.abs(eq - gib) / eq
    if (diff <= 0.08 && (best == null || diff < best.diff)) best = { c, diff }
  }
  return best ? best.c : Math.round((gib * 2 ** 30) / 1e9)
}

function sizeLabel(model, sizeGB) {
  let gib = null
  const m = String(model || '').match(/(\d+(?:[.,]\d+)?)\s*(tib|tb|gib|gb)\b/i)
  if (m) {
    const v = parseFloat(m[1].replace(',', '.'))
    gib = /^t/i.test(m[2]) ? v * 1024 : v
  } else if (sizeGB != null && sizeGB !== '') {
    const v = parseFloat(String(sizeGB).replace(',', '.'))
    if (!Number.isNaN(v)) gib = v
  }
  if (gib == null || Number.isNaN(gib) || gib <= 0) return ''
  const gb = marketingCapacity(gib)
  if (gb >= 1000) {
    const tb = gb / 1000
    return `${tb % 1 === 0 ? tb : tb.toFixed(1)} TB`
  }
  return `${gb} GB`
}

export function parseDisk(disk) {
  const d = disk || {}
  let text = String(d.model || '')
  const type = d.type || detectType(text)
  const size = sizeLabel(text, d.sizeGB)

  let brand = String(d.brand || '').trim()
  const upper = text.toUpperCase()
  if (!brand) {
    for (const b of BRANDS) {
      const re = new RegExp(`(^|[^A-Z0-9])${escapeRe(b)}([^A-Z0-9]|$)`)
      if (re.test(upper)) {
        brand = b === 'WDC' ? 'WD' : b
        text = text.replace(new RegExp(escapeRe(b), 'i'), ' ')
        break
      }
    }
  } else {
    text = text.replace(new RegExp(escapeRe(brand), 'i'), ' ')
  }

  let model = text
    .replace(/\[[^\]]*\]/g, ' ')            // [Healthy] وأي أقواس
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(tib|tb|gib|gb|mb)\b/gi, ' ') // السعة مش جزء من الموديل
    .replace(/\b(nvme|ssd|hdd|sata|pcie|emmc|m\.2|solid|state|drive|disk)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!model) model = String(d.model || '').replace(/\s+/g, ' ').trim()

  return {
    brand,
    model,
    type,
    size,
    health: healthArabic(d.health),
    healthRaw: d.health || '',
    hours: d.hours,
    written: d.writtenGB,
    wear: d.wear,
    temp: d.temp,
  }
}

export default parseDisk
