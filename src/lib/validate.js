/**
 * Input validation & domain rules.
 * Kept dependency-free so it can be unit tested and reused server-side later.
 * TODO: mirror these rules in the real backend validator.
 */

export const RE = {
  email: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i,
  /** Ghana mobile numbers, local or +233 form. */
  ghPhone: /^(?:\+233|0)(2[0345678]|5[03456789]|6[67])[0-9]{7}$/,
  /** Ghana Card personal ID: GHA-123456789-0 */
  ghanaCard: /^GHA-\d{9}-\d$/,
  pin: /^\d{4}$/,
  otp: /^\d{6}$/,
  /** 13-digit AUB account number starting with the 1440 bank code. */
  account: /^1440\d{9}$/,
  url: /^https?:\/\/.+/i,
}

export function normalizePhone(input = '') {
  const digits = String(input).replace(/[^\d+]/g, '')
  if (digits.startsWith('+233')) return digits.slice(0, 13)
  if (digits.startsWith('233')) return `+${digits.slice(0, 12)}`
  if (digits.startsWith('0') && digits.length === 10) return `+233${digits.slice(1)}`
  return digits
}

export function localPhone(intl = '') {
  const s = normalizePhone(intl)
  return s.startsWith('+233') ? `0${s.slice(4)}` : s
}

export function isEmail(v = '') {
  return RE.email.test(v.trim())
}

export function isPhone(v = '') {
  return RE.ghPhone.test(normalizePhone(v))
}

export function isGhanaCard(v = '') {
  return RE.ghanaCard.test(v.trim().toUpperCase())
}

export function detectNetwork(phone = '') {
  const p = normalizePhone(phone).replace('+233', '0')
  const prefix = p.slice(0, 3)
  if (['024', '054', '055', '059'].includes(prefix)) return 'mtn'
  if (['020', '050'].includes(prefix)) return 'vodafone'
  if (['027', '057', '026', '056'].includes(prefix)) return 'airteltigo'
  return null
}

/** Age in whole years — used for KYC eligibility (18+ retail, 13+ starter). */
export function ageFromDob(dob) {
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return null
  const diff = Date.now() - d.getTime()
  return Math.floor(diff / (365.2425 * 24 * 3600 * 1000))
}

export function isPastDate(v) {
  const d = new Date(v)
  return !Number.isNaN(d.getTime()) && d.getTime() < Date.now()
}

export function luhnValid(pan = '') {
  const s = String(pan).replace(/\D/g, '')
  if (s.length < 13 || s.length > 19) return false
  let sum = 0
  let alt = false
  for (let i = s.length - 1; i >= 0; i--) {
    let n = Number(s[i])
    if (alt) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alt = !alt
  }
  return sum % 10 === 0
}

export function cardBrand(pan = '') {
  const s = String(pan).replace(/\D/g, '')
  if (/^4/.test(s)) return 'Visa'
  if (/^(5[1-5]|2[2-7])/.test(s)) return 'Mastercard'
  if (/^3[47]/.test(s)) return 'American Express'
  if (/^6/.test(s)) return 'Discover'
  return 'Card'
}

export function expiryValid(exp = '') {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(exp).trim())
  if (!m) return false
  const month = Number(m[1])
  const year = 2000 + Number(m[2])
  if (month < 1 || month > 12) return false
  const end = new Date(year, month, 1)
  return end.getTime() > Date.now()
}

/** Field-level validators return an error string or '' when valid. */
export const validators = {
  required: (label) => (v) => (!String(v ?? '').trim() ? `${label} is required` : ''),
  email: (v) => (!v ? '' : isEmail(v) ? '' : 'Enter a valid email address'),
  phone: (v) => (!v ? '' : isPhone(v) ? '' : 'Enter a valid Ghana mobile number'),
  ghanaCard: (v) => (!v ? '' : isGhanaCard(v) ? '' : 'Format must be GHA-123456789-0'),
  pin: (v) => (!v ? '' : RE.pin.test(v) ? '' : 'PIN must be exactly 4 digits'),
  notSequentialPin: (v) => {
    if (!RE.pin.test(v)) return ''
    const s = String(v)
    const seqs = ['0123', '1234', '2345', '3456', '4567', '5678', '6789', '9876', '8765', '7654', '6543', '5432', '4321', '3210', '2109', '1098']
    if (seqs.includes(s)) return 'Avoid sequential PINs'
    if (/^(\d)\1{3}$/.test(s)) return 'Avoid repeated digits'
    return ''
  },
  dob: (v) => {
    if (!v) return ''
    if (!isPastDate(v)) return 'Date of birth must be in the past'
    const age = ageFromDob(v)
    if (age === null) return 'Enter a valid date'
    if (age < 13) return 'You must be at least 13 to open an account'
    if (age > 120) return 'Enter a valid date of birth'
    return ''
  },
  amount: (min = 0.01) => (v) => {
    const n = Number(v)
    if (!v && v !== 0) return ''
    if (Number.isNaN(n)) return 'Enter a valid amount'
    if (n < min) return `Minimum is GHS ${min.toFixed(2)}`
    return ''
  },
  maxLength: (label, max) => (v) => (String(v ?? '').length > max ? `${label} must be ${max} characters or fewer` : ''),
}

export function runValidators(value, fns = []) {
  for (const fn of fns) {
    const err = fn(value)
    if (err) return err
  }
  return ''
}

/** Ghana Tax Identification Number — 11 digits (or Ghana Card as TIN). */
export function isTin(v = '') {
  const s = String(v).replace(/\D/g, '')
  return s.length === 11 || RE.ghanaCard.test(String(v).trim().toUpperCase())
}
