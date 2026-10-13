import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Tailwind-aware className combiner. */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export const CURRENCY = 'GHS'

/** Format a number as Ghana Cedis. `GHS 12,450.00` */
export function formatMoney(value, { currency = CURRENCY, decimals = 2, sign = false } = {}) {
  const n = Number(value) || 0
  const body = n.toLocaleString('en-GH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const prefix = sign && n > 0 ? '+' : sign && n < 0 ? '−' : ''
  const abs = sign ? body.replace('-', '') : body
  return `${prefix}${currency} ${abs}`
}

/** Compact money for charts: 12.4k */
export function formatCompact(value) {
  const n = Number(value) || 0
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(Math.round(n))
}

export function formatDate(value, opts = { day: '2-digit', month: 'short', year: 'numeric' }) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', opts)
}

export function formatTime(value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function relativeTime(value) {
  const d = value instanceof Date ? value : new Date(value)
  const diff = Date.now() - d.getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(d)
}

export function startOfDay(value) {
  const d = value instanceof Date ? new Date(value) : new Date(value)
  d.setHours(0, 0, 0, 0)
  return d
}

/** "Today" / "Yesterday" / "12 Mar 2026" — used for sticky transaction groups. */
export function dayLabel(value) {
  const d = startOfDay(value)
  const today = startOfDay(new Date())
  const diff = Math.round((today - d) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' })
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function maskAccount(account, visibleLast = 4) {
  const s = String(account ?? '')
  if (s.length <= visibleLast) return s
  return `${'•'.repeat(Math.max(4, s.length - visibleLast))}${s.slice(-visibleLast)}`
}

export function maskPhone(phone) {
  const s = String(phone ?? '').replace(/\D/g, '')
  if (s.length < 6) return s
  return `${s.slice(0, 4)}${'•'.repeat(s.length - 6)}${s.slice(-2)}`
}

export function maskEmail(email) {
  const [name, domain] = String(email ?? '').split('@')
  if (!domain) return email
  const head = name.slice(0, 2)
  return `${head}${'•'.repeat(Math.max(3, name.length - 2))}@${domain}`
}

export function maskCardNumber(pan) {
  const s = String(pan ?? '').replace(/\s/g, '')
  return `•••• •••• •••• ${s.slice(-4)}`
}

export function formatCardNumber(pan) {
  return String(pan ?? '')
    .replace(/\s/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim()
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export function pluralize(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n))
}

export function sum(list) {
  return list.reduce((a, b) => a + (Number(b) || 0), 0)
}

export function groupBy(list, keyFn) {
  return list.reduce((acc, item) => {
    const key = keyFn(item)
    ;(acc[key] ||= []).push(item)
    return acc
  }, {})
}

export function sortBy(list, keyFn, dir = 'desc') {
  return [...list].sort((a, b) => {
    const av = keyFn(a)
    const bv = keyFn(b)
    if (av === bv) return 0
    const cmp = av > bv ? 1 : -1
    return dir === 'desc' ? -cmp : cmp
  })
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** Deterministic 32-bit hash → used for stable avatar colours. */
export function hashString(str = '') {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

const AVATAR_HUES = [209, 45, 152, 0, 280, 190, 25, 330]

/** Stable gradient pair for a given identity string. */
export function avatarGradient(seed = '') {
  const h = AVATAR_HUES[hashString(seed) % AVATAR_HUES.length]
  return `linear-gradient(135deg, hsl(${h} 62% 42%), hsl(${(h + 40) % 360} 68% 26%))`
}

export function percent(part, total) {
  if (!total) return 0
  return Math.round((part / total) * 100)
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function toCsv(rows, columns) {
  const head = columns.map((c) => c.label).join(',')
  const body = rows
    .map((row) =>
      columns
        .map((c) => {
          const raw = c.value(row)
          const val = raw === null || raw === undefined ? '' : String(raw)
          return /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val
        })
        .join(','),
    )
    .join('\n')
  return new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8;' })
}

export function copyToClipboard(text) {
  if (navigator?.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  document.execCommand('copy')
  ta.remove()
  return Promise.resolve()
}
