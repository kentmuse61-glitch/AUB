import { useState } from 'react'
import {ScanLine, Wallet} from 'lucide-react'
import { toast } from 'sonner'
import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import Input from '../ui/Input.jsx'
import { Select, SegmentedControl } from '../ui/primitives.jsx'
import { formatMoney, copyToClipboard } from '../../lib/utils.js'
import { normalizePhone, isPhone } from '../../lib/validate.js'
import { MOBILE_MONEY } from '../../lib/constants.js'

/* -------------------------------------------------------------------------- */
/*  Add money                                                                  */
/* -------------------------------------------------------------------------- */

export function AddMoneyModal({ open, onClose, account, onConfirm }) {
  const [method, setMethod] = useState('momo')
  const [amount, setAmount] = useState('')
  const [source, setSource] = useState('+233244556677')
  const [busy, setBusy] = useState(false)

  const value = Number(amount)
  const valid = value > 0 && (method !== 'momo' || isPhone(source))

  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    const result = await onConfirm?.({ method, amount: value, accountId: account?.id, source })
    setBusy(false)
    if (result?.ok) {
      toast.success(result.entry.status === 'completed' ? 'Money added' : 'Deposit initiated', `${formatMoney(value)} · ${method.toUpperCase()}`)
      setAmount('')
      onClose?.()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add money"
      description={account ? `Deposit into ${account.name} · ${account.number}` : undefined}
      size="sm"
      footer={
        <Button className="w-full" onClick={submit} loading={busy} disabled={!valid}>
          Add {value ? formatMoney(value) : 'money'}
        </Button>
      }
    >
      <div className="space-y-4">
        <SegmentedControl
          ariaLabel="Deposit method"
          value={method}
          onChange={setMethod}
          options={[
            { value: 'momo', label: 'Mobile money' },
            { value: 'card', label: 'Card' },
            { value: 'bank', label: 'Bank' },
          ]}
          className="w-full [&>button]:flex-1"
        />

        {method === 'momo' ? (
          <>
            <Select
              id="momo-network"
              label="Network"
              value={method}
              onChange={() => {}}
              options={MOBILE_MONEY.map((m) => ({ value: m.id, label: m.name }))}
            />
            <Input
              label="Mobile money number"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="024 455 6677"
              inputMode="tel"
              error={source && !isPhone(source) ? 'Enter a valid Ghana mobile number' : ''}
            />
          </>
        ) : method === 'card' ? (
          <Input label="Card number" placeholder="4242 4242 4242 4242" inputMode="numeric" />
        ) : (
          <p className="rounded-xl bg-secondary/40 p-3 text-xs text-muted-foreground">
            Use the account details below to transfer from another bank. Funds arrive within 10 minutes on the GHIPSS rail.
          </p>
        )}

        <div>
          <p className="mb-1.5 text-sm font-medium">Amount</p>
          <div className="flex items-center gap-2 rounded-xl border border-input bg-background px-3.5">
            <Wallet className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="num text-sm text-muted-foreground">GHS</span>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
              inputMode="decimal"
              placeholder="0.00"
              aria-label="Amount"
              className="num h-11 flex-1 bg-transparent text-lg font-semibold outline-none"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {[100, 500, 1000, 5000].map((quick) => (
              <Button key={quick} size="sm" variant="outline" onClick={() => setAmount(String(quick))}>
                GHS {quick.toLocaleString()}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/*  Request money                                                              */
/* -------------------------------------------------------------------------- */

export function RequestMoneyModal({ open, onClose, onConfirm, account }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const valid = name.trim().length > 1 && isPhone(phone) && Number(amount) > 0

  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    const result = await onConfirm?.({ fromName: name, fromPhone: normalizePhone(phone), amount: Number(amount), note })
    setBusy(false)
    if (result?.ok) {
      toast.success('Request sent', `${formatMoney(Number(amount))} requested from ${name}`)
      setName('')
      setPhone('')
      setAmount('')
      setNote('')
      onClose?.()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request money"
      description={account ? `Funds land in ${account.name}` : undefined}
      size="sm"
      footer={
        <Button className="w-full" onClick={submit} loading={busy} disabled={!valid}>
          Send request
        </Button>
      }
    >
      <div className="space-y-4">
        <Input label="Request from" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
        <Input
          label="Phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="024 455 6677"
          inputMode="tel"
          error={phone && !isPhone(phone) ? 'Enter a valid Ghana mobile number' : ''}
        />
        <Input
          label="Amount (GHS)"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          placeholder="0.00"
          inputMode="decimal"
        />
        <Input label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dinner split" maxLength={60} />
        <p className="text-2xs text-muted-foreground">
          The recipient gets a push notification and can approve in one tap. Requests expire after 7 days.
        </p>
      </div>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/*  QR                                                                         */
/* -------------------------------------------------------------------------- */

export function QrModal({ open, onClose, user, account }) {
  const payload = `AUBPAY|${user?.fullName || ''}|${account?.number || ''}|GHS`
  return (
    <Modal open={open} onClose={onClose} title="Scan & receive" description="Show this code to anyone with AUB Flash." size="sm">
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="rounded-2xl border border-border bg-white p-4">
          <QrPlaceholder value={payload} />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold">{user?.fullName}</p>
          <p className="num text-xs text-muted-foreground">{account?.number}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            copyToClipboard(payload)
            toast.success('Payment code copied')
          }}
        >
          Copy payment code
        </Button>
      </div>
    </Modal>
  )
}

export function ScanQrModal({ open, onClose }) {
  const [scanning, setScanning] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Scan a QR code" size="sm">
      <div className="flex flex-col items-center gap-4 py-4">
        <div className="relative flex h-52 w-52 items-center justify-center overflow-hidden rounded-2xl bg-navy-900">
          <ScanLine className="h-8 w-8 text-gold-400" aria-hidden />
          {scanning ? (
            <div className="absolute inset-x-6 top-6 h-0.5 animate-[float_1.6s_ease-in-out_infinite] bg-gold-400 shadow-gold" aria-hidden />
          ) : null}
          <span className="absolute bottom-3 text-2xs text-white/60">Camera preview unavailable in this environment</span>
        </div>
        <Button
          onClick={() => {
            setScanning(true)
            setTimeout(() => {
              setScanning(false)
              toast.info('No QR code detected', 'Point the camera at an AUB payment code.')
            }, 1800)
          }}
          loading={scanning}
        >
          {scanning ? 'Scanning…' : 'Start scanning'}
        </Button>
        <p className="max-w-xs text-center text-2xs text-muted-foreground">
          Camera capture requires a real device with the Permissions-Policy header allowing `camera`. This demo stubs the capture step.
        </p>
      </div>
    </Modal>
  )
}

/**
 * Deterministic faux-QR block. A real build would render an ISO/IEC 18004 QR —
 * the `qrcode` package drops straight in here.
 */
function QrPlaceholder({ value = '', size = 168 }) {
  const cells = 21
  const step = size / cells
  let hash = 7
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  const rand = () => {
    hash = (hash * 1664525 + 1013904223) >>> 0
    return hash / 4294967296
  }
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c > cells - 8) || (r > cells - 8 && c < 7)

  return (
    <svg width={size} height={size} role="img" aria-label={`Payment QR for ${value}`}>
      <rect width={size} height={size} fill="#fff" />
      {Array.from({ length: cells }).map((_, r) =>
        Array.from({ length: cells }).map((__, c) => {
          if (isFinder(r, c)) return null
          const on = rand() > 0.52
          return on ? <rect key={`${r}-${c}`} x={c * step} y={r * step} width={step} height={step} fill="#0B2A4A" /> : null
        }),
      )}
      {/* finder patterns */}
      {[
        [0, 0],
        [0, cells - 7],
        [cells - 7, 0],
      ].map(([r, c]) => (
        <g key={`${r}-${c}`}>
          <rect x={c * step} y={r * step} width={step * 7} height={step * 7} fill="#0B2A4A" />
          <rect x={(c + 1) * step} y={(r + 1) * step} width={step * 5} height={step * 5} fill="#fff" />
          <rect x={(c + 2) * step} y={(r + 2) * step} width={step * 3} height={step * 3} fill="#D4AF37" />
        </g>
      ))}
    </svg>
  )
}

export default AddMoneyModal
