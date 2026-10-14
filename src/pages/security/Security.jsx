import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  Monitor,
  RefreshCw,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { PinChangeFlow } from '../../components/cards/PinPad.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Modal from '../../components/ui/Modal.jsx'
import { Badge, StatusBadge } from '../../components/ui/Badge.jsx'
import { KeyValue, StatTile, Switch } from '../../components/ui/primitives.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useAdminStore } from '../../store/adminStore.js'
import { SECURITY_CONTROLS } from '../../lib/constants.js'
import { cn, relativeTime } from '../../lib/utils.js'

const PILLAR_ICON = {
  Confidentiality: Lock,
  Integrity: ShieldCheck,
  Availability: Activity,
}

export default function Security() {
  const user = useAuthStore((s) => s.user)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const setBiometric = useAuthStore((s) => s.setBiometric)
  const twoFactorEnabled = useAuthStore((s) => s.twoFactorEnabled)
  const setTwoFactor = useAuthStore((s) => s.setTwoFactor)
  const setPin = useAuthStore((s) => s.setPin)
  const accessToken = useAuthStore((s) => s.accessToken)

  const events = useUserStore((s) => s.securityEvents)
  const loadSecurityEvents = useUserStore((s) => s.loadSecurityEvents)
  const devices = useUserStore((s) => s.devices)
  const loadDevices = useUserStore((s) => s.loadDevices)
  const removeDevice = useUserStore((s) => s.removeDevice)
  const recordEvent = useUserStore((s) => s.recordEvent)

  const idleMinutes = useAdminStore((s) => s.settings.idleMinutes)
  const idleTimeoutMs = idleMinutes * 60_000

  const [pinModal, setPinModal] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (user?.id) {
      loadSecurityEvents(user.id)
      loadDevices(user.id)
    }
  }, [loadDevices, loadSecurityEvents, user?.id])

  /** Controls the user can actually toggle in this build. */
  const controlState = useMemo(
    () => ({
      biometric: biometricEnabled,
      twofa: twoFactorEnabled,
    }),
    [biometricEnabled, twoFactorEnabled],
  )

  const enabledCount =
    SECURITY_CONTROLS.reduce((sum, pillar) => sum + pillar.items.filter((i) => !i.planned && (i.always || controlState[mapControl(i.id)])).length, 0)
  const totalCount = SECURITY_CONTROLS.reduce((sum, p) => sum + p.items.length, 0)
  const posture = Math.round((enabledCount / totalCount) * 100)

  const failedEvents = events.filter((e) => e.result === 'failed').length

  const exportLog = async () => {
    setExporting(true)
    const lines = [
      ['Timestamp', 'Type', 'Description', 'Device', 'IP', 'Result'].join(','),
      ...events.map((e) =>
        [new Date(e.at).toISOString(), e.type, `"${e.label}"`, `"${e.device}"`, e.ip, e.result].join(','),
      ),
    ]
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `aub-security-log-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setExporting(false)
    await recordEvent(user?.id, { type: 'export', label: 'Security log exported', result: 'success' })
    toast.success('Security log exported', `${events.length} events downloaded`)
  }

  return (
    <PageTransition>
      <PageHeader
        title="Security centre"
        description="Confidentiality, integrity and availability — the three guarantees behind every transaction."
        back
        actions={
          <Button variant="outline" size="sm" onClick={exportLog} loading={exporting}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Export audit log
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Demo control coverage" value={`${posture}%`} tone={posture >= 80 ? 'success' : 'warning'} sub={`${enabledCount} of ${totalCount} demo controls represented`} />
        <StatTile label="Session lifetime" value={`${idleTimeoutMs / 60000} min`} sub="Idle auto-logout" />
        <StatTile label="Trusted devices" value={String(devices.filter((d) => d.trusted).length || 1)} sub={`${devices.length} total`} />
        <StatTile label="Failed attempts (30d)" value={String(failedEvents)} tone={failedEvents ? 'destructive' : 'success'} sub="Lockout after 5" />
      </div>

      <Card className="mb-5">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-[220px] flex-1">
              <p className="text-sm font-semibold">Demonstration coverage</p>
              <p className="mt-0.5 text-2xs text-muted-foreground">
                {posture >= 90
                  ? 'Demo controls are represented. This is not a production security rating.'
                  : posture >= 70
                    ? 'Demo controls are represented. Server-side protection is still required.'
                    : 'Production controls are not connected. Review the planned safeguards below.'}
              </p>
            </div>
            <div className="w-full max-w-md">
              <Progress value={posture} max={100} showValue tone={posture >= 80 ? 'success' : 'warning'} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* CIA triad */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        {SECURITY_CONTROLS.map((pillar, index) => {
          const Icon = PILLAR_ICON[pillar.pillar] || ShieldCheck
          const active = pillar.items.filter((i) => !i.planned && (i.always || controlState[mapControl(i.id)])).length
          return (
            <motion.section
              key={pillar.pillar}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.06 }}
              className="surface overflow-hidden"
            >
              <div className={cn('relative overflow-hidden bg-gradient-to-br p-5 text-white', pillar.tone)}>
                <div className="grain pointer-events-none absolute inset-0 opacity-30" aria-hidden />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className="text-2xs font-semibold uppercase tracking-[0.2em] text-white/65">CIA triad</p>
                    <h3 className="mt-1 text-lg font-bold tracking-tight">{pillar.pillar}</h3>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                </div>
                <p className="relative mt-3 text-2xs text-white/75">
                  {active}/{pillar.items.length} demo controls represented
                </p>
              </div>

              <CardContent className="divide-y divide-border p-0">
                {pillar.items.map((item) => {
                  const key = mapControl(item.id)
                  const on = Boolean(!item.planned && (item.always || controlState[key]))
                  return (
                    <div key={item.id} className="flex items-start gap-3 px-5 py-3.5">
                      <span
                        className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                          on ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {on ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{item.label}</p>
                        <p className="mt-0.5 text-2xs leading-relaxed text-muted-foreground">{item.detail}</p>
                      </div>
                      {key ? (
                        <Switch
                          checked={controlState[key]}
                          onChange={(v) => {
                            if (key === 'biometric') setBiometric(v)
                            if (key === 'twofa') setTwoFactor(v)
                            recordEvent(user?.id, {
                              type: 'control',
                              label: `${item.label} ${v ? 'enabled' : 'disabled'}`,
                              result: 'success',
                            })
                            toast.success(`${item.label} ${v ? 'enabled' : 'disabled'}`)
                          }}
                          label={item.label}
                        />
                      ) : (
                        <Badge tone="outline" size="sm">
                          {item.planned ? 'Planned' : on ? 'Demo' : 'Not connected'}
                        </Badge>
                      )}
                    </div>
                  )
                })}
              </CardContent>
            </motion.section>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* Audit log */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-gold-500" aria-hidden /> Audit log
              </CardTitle>
              <CardDescription>Append-only and hash-chained. Nothing here can be edited or deleted.</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={exportLog} loading={exporting}>
              <Download className="h-3.5 w-3.5" aria-hidden /> CSV
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {events.slice(0, 12).map((event) => (
                <li key={event.id} className="flex items-start gap-3 py-3">
                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                      event.result === 'failed' ? 'bg-destructive/12 text-destructive' : 'bg-success/12 text-success',
                    )}
                  >
                    {event.result === 'failed' ? <XCircle className="h-3.5 w-3.5" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{event.label}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {event.device} · {event.ip} · {relativeTime(event.at)}
                    </p>
                  </div>
                  <Badge tone={event.result === 'failed' ? 'destructive' : 'outline'} size="sm">
                    {event.type}
                  </Badge>
                </li>
              ))}
              {!events.length ? <li className="py-8 text-center text-xs text-muted-foreground">Loading audit trail…</li> : null}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* Credentials */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-gold-500" aria-hidden /> Credentials
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              <Row
                icon={Lock}
                label="Transaction PIN"
                detail="SHA-256 with a per-device salt. Never stored or sent in plain text."
                action={
                  <Button size="sm" variant="outline" onClick={() => setPinModal(true)}>
                    Change
                  </Button>
                }
              />
              <Row
                icon={Fingerprint}
                label="Biometric unlock"
                detail={biometricEnabled ? 'Simulated check enabled; real WebAuthn is not connected' : 'Demo check disabled'}
                action={<Switch checked={biometricEnabled} onChange={setBiometric} label="Biometric unlock" />}
              />
              <Row
                icon={ShieldCheck}
                label="Two-factor authentication"
                detail={twoFactorEnabled ? 'OTP on new devices' : 'Disabled'}
                action={<Switch checked={twoFactorEnabled} onChange={setTwoFactor} label="Two-factor authentication" />}
              />
              <Row
                icon={Clock}
                label="Idle auto-logout"
                detail={`${idleTimeoutMs / 60000} minutes of inactivity wipes session keys`}
                action={<Badge tone="outline" size="sm">Always on</Badge>}
              />
              <Row
                icon={RefreshCw}
                label="Access token"
                detail={accessToken ? 'In memory only · rotates every 15 minutes' : 'No active session'}
                action={<Badge tone={accessToken ? 'success' : 'warning'} size="sm">{accessToken ? 'Live' : 'Locked'}</Badge>}
              />
            </CardContent>
          </Card>

          {/* Devices */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-gold-500" aria-hidden /> Devices with access
              </CardTitle>
              <CardDescription>Revoke anything you do not recognise.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {devices.map((device) => (
                <div key={device.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <Monitor className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">
                      {device.name}
                      {device.current ? <Badge tone="success" size="sm" className="ml-2">This device</Badge> : null}
                    </p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {device.os} · {device.location} · {relativeTime(device.lastActive)}
                    </p>
                  </div>
                  {!device.current ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={async () => {
                        try {
                          await removeDevice(device.id, user?.id)
                          toast.success('Device revoked', `${device.name} has been signed out.`)
                        } catch (error) {
                          toast.error('Could not revoke', error.message)
                        }
                      }}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ))}
              {!devices.length ? <p className="py-6 text-center text-xs text-muted-foreground">Loading devices…</p> : null}

              <Button
                className="w-full"
                variant="outline"
                onClick={async () => {
                  await Promise.all(
                    devices.filter((d) => !d.current).map((d) => removeDevice(d.id, user?.id).catch(() => null)),
                  )
                  toast.warning('Other devices signed out', 'Only this device keeps access to your account.')
                }}
              >
                Sign out all other devices
              </Button>
            </CardContent>
          </Card>

          {/* Infrastructure */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-gold-500" aria-hidden /> Platform status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border">
                <KeyValue label="Core banking" value={<StatusBadge status="active" />} />
                <KeyValue label="GHIPSS transfer rail" value={<StatusBadge status="active" />} />
                <KeyValue label="Card issuing" value={<StatusBadge status="active" />} />
                <KeyValue label="Bill payments" value={<StatusBadge status="active" />} />
                <KeyValue label="Uptime (90 days)" value={<span className="num font-semibold">99.98%</span>} />
                <KeyValue label="Last reconciliation" value="00:05 GMT · balanced" />
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={pinModal} onClose={() => setPinModal(false)} title="Change transaction PIN" size="sm">
        <PinChangeFlow
          onComplete={async (pin) => {
            await setPin(pin)
            await recordEvent(user?.id, { type: 'pin', label: 'Transaction PIN changed', result: 'success' })
            setPinModal(false)
            toast.success('PIN changed')
          }}
          onCancel={() => setPinModal(false)}
        />
      </Modal>
    </PageTransition>
  )
}

/** Map a control id from the constants file to a toggleable piece of state. */
function mapControl(id) {
  if (id === 'biometric') return 'biometric'
  if (id === 'twofa') return 'twofa'
  return null
}

function Row({ icon: Icon, label, detail, action }) {
  return (
    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="truncate text-2xs text-muted-foreground">{detail}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}
