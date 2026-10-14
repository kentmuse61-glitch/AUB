import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  Bell,
  ChevronRight,
  CircleUser,
  CreditCard,
  Download,
  Fingerprint,
  Globe,
  HelpCircle,
  Landmark,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { PinChangeFlow } from '../../components/cards/PinPad.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Modal from '../../components/ui/Modal.jsx'
import { Badge, StatusBadge } from '../../components/ui/Badge.jsx'
import { KeyValue, Switch } from '../../components/ui/primitives.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { useUiStore } from '../../store/uiStore.js'
import {KYC_TIERS, APP} from '../../lib/constants.js'
import { buildStatementHtml, printStatement, updateProfile, upgradeKyc } from '../../services/api.js'
import {formatDate, initials, maskAccount, maskEmail, maskPhone, relativeTime} from '../../lib/utils.js'

export default function Profile() {
  const { user, signOut } = useAuth()
  const accounts = useUserStore((s) => s.accounts)
  const kycTier = useUserStore((s) => s.kycTier)
  const setKyc = useUserStore((s) => s.setKyc)
  const devices = useUserStore((s) => s.devices)
  const loadDevices = useUserStore((s) => s.loadDevices)
  const removeDevice = useUserStore((s) => s.removeDevice)
  const credit = useUserStore((s) => s.credit)
  const loadCreditScore = useUserStore((s) => s.loadCreditScore)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])
  const cards = useTxStore((s) => s.cards)

  const setPin = useAuthStore((s) => s.setPin)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const setBiometric = useAuthStore((s) => s.setBiometric)
  const twoFactorEnabled = useAuthStore((s) => s.twoFactorEnabled)
  const setTwoFactor = useAuthStore((s) => s.setTwoFactor)

  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const pushPermission = useUiStore((s) => s.pushPermission)
  const setPushPermission = useUiStore((s) => s.setPushPermission)

  const [pinModal, setPinModal] = useState(false)
  const [kycModal, setKycModal] = useState(false)
  const [editModal, setEditModal] = useState(false)
  const [devicesLoaded, setDevicesLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    occupation: user?.occupation || '',
  })
  const [prefs, setPrefs] = useState({
    transactions: true,
    security: true,
    promotions: false,
    push: pushPermission === 'granted',
    sms: true,
    email: true,
    whatsapp: false,
  })

  const tier = KYC_TIERS[kycTier] || KYC_TIERS[2]
  const nextTier = KYC_TIERS[Math.min(3, kycTier + 1)]

  const openDevices = async () => {
    setEditModal(false)
    if (!devicesLoaded) {
      await loadDevices(user?.id)
      setDevicesLoaded(true)
    }
    setDevicesOpen(true)
  }
  const [devicesOpen, setDevicesOpen] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      await updateProfile(user.id, form)
      useAuthStore.getState().updateUser(form)
      toast.success('Profile updated')
      setEditModal(false)
    } catch (error) {
      toast.error('Could not save', error.message)
    } finally {
      setSaving(false)
    }
  }

  const requestPush = async () => {
    if (!('Notification' in window)) {
      toast.error('Not supported', 'This browser does not support push notifications.')
      return
    }
    const result = await Notification.requestPermission()
    setPushPermission(result)
    setPrefs((p) => ({ ...p, push: result === 'granted' }))
    toast[result === 'granted' ? 'success' : 'warning'](
      result === 'granted' ? 'Push notifications on' : 'Push notifications blocked',
      result === 'granted' ? 'You will be alerted on every account movement.' : 'Enable them in your browser settings to get alerts.',
    )
  }

  const upgrade = async () => {
    setSaving(true)
    try {
      const res = await upgradeKyc(user.id, kycTier + 1)
      setKyc(res.kycTier, res.kycStatus)
      useAuthStore.getState().updateUser({ pendingTier: res.pendingTier })
      toast.success('Upgrade submitted for staff review', { description: 'Your current limits remain in place until an administrator approves the request.' })
      setKycModal(false)
    } catch (error) {
      toast.error('Upgrade failed', error.message)
    } finally {
      setSaving(false)
    }
  }

  const statement = () => {
    const html = buildStatementHtml({
      user,
      account: accounts[0],
      rows: ledger,
      rangeLabel: 'Full history — all accounts',
    })
    const res = printStatement(html, 'aub-profile-statement.html')
    toast[res.printed ? 'success' : 'info'](
      res.printed ? 'Statement ready' : 'Pop-up blocked',
      res.printed ? 'Choose “Save as PDF” in the print dialog.' : 'A printable file was downloaded instead.',
    )
  }

  useEffect(() => {
    if (user?.id) {
      loadDevices(user.id).then(() => setDevicesLoaded(true))
      loadCreditScore(user.id)
    }
  }, [loadCreditScore, loadDevices, user?.id])

  return (
    <PageTransition>
      <PageHeader
        title="Profile & settings"
        description="Your identity, security preferences and account documents."
        actions={
          <Button variant="outline" size="sm" onClick={() => signOut()}>
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out
          </Button>
        }
      />

      {/* Identity */}
      <Card className="mb-5">
        <CardContent className="flex flex-wrap items-center gap-5 p-5">
          <span
            className="flex h-20 w-20 items-center justify-center rounded-3xl text-2xl font-bold text-white shadow-lift"
            style={{ background: `linear-gradient(135deg, hsl(${user?.avatarHue ?? 209} 62% 42%), hsl(${((user?.avatarHue ?? 209) + 40) % 360} 68% 26%))` }}
            aria-hidden
          >
            {initials(user?.fullName)}
          </span>
          <div className="min-w-[200px] flex-1">
            <h2 className="text-xl font-bold tracking-tight">{user?.fullName}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" aria-hidden /> {user?.phone}
              </span>
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" aria-hidden /> {user?.email}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> {user?.city}, {user?.region}
              </span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Badge tone="gold" size="lg">
                <Sparkles className="h-3.5 w-3.5" aria-hidden /> {tier.name} · {tier.label}
              </Badge>
              <StatusBadge status={user.kycStatus || 'verified'} />
              {credit ? (
                <Badge tone="outline" size="lg">
                  Credit score {credit.score} · {credit.band}
                </Badge>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button size="sm" onClick={() => setEditModal(true)}>
              <User className="h-3.5 w-3.5" aria-hidden /> Edit details
            </Button>
            <Button size="sm" variant="outline" onClick={() => setKycModal(true)}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Upgrade KYC
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Personal info */}
        <Section icon={CircleUser} title="Personal information" description="As verified against the NIA registry">
          <dl className="divide-y divide-border">
            <KeyValue label="Full name" value={user?.fullName} />
            <KeyValue label="Ghana Card" value={<span className="num text-xs">{user?.ghanaCard}</span>} />
            <KeyValue label="Date of birth" value={formatDate(user?.dob, { day: '2-digit', month: 'long', year: 'numeric' })} />
            <KeyValue label="Nationality" value={user?.nationality} />
            <KeyValue label="TIN" value={<span className="num text-xs">{user?.tin}</span>} />
            <KeyValue label="Address" value={user?.address} />
            <KeyValue label="Occupation" value={`${user?.occupation || '—'}${user?.employer ? ` · ${user.employer}` : ''}`} />
            <KeyValue label="Customer since" value={formatDate(user?.createdAt, { month: 'long', year: 'numeric' })} />
          </dl>
        </Section>

        {/* KYC */}
        <Section icon={ShieldCheck} title="KYC tier" description="Higher tiers unlock larger transaction limits">
          <div className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">{tier.name} — {tier.label}</p>
                <p className="num text-xs text-muted-foreground">Level {kycTier} of 3</p>
              </div>
              <Progress value={kycTier} max={3} className="mt-2" tone="gold" />
            </div>
            <dl className="divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1">
              <KeyValue label="Single transaction limit" value={`GHS ${tier.limit.toLocaleString()}`} />
              <KeyValue label="Daily limit" value={`GHS ${tier.dailyLimit.toLocaleString()}`} />
              <KeyValue label="Documents held" value={tier.docs} />
              <KeyValue label="Status" value={<StatusBadge status="verified" />} />
            </dl>
            {nextTier && kycTier < 3 ? (
              <Button className="w-full" variant="outline" disabled={Boolean(user.pendingTier)} onClick={() => setKycModal(true)}>
                {user.pendingTier ? `Tier ${user.pendingTier} upgrade awaiting staff review` : `Upgrade to ${nextTier.name} — GHS ${nextTier.limit.toLocaleString()} limit`}
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            ) : (
              <p className="flex items-center gap-2 text-2xs text-success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> You are on the highest tier available.
              </p>
            )}
          </div>
        </Section>

        {/* Security */}
        <Section icon={Lock} title="Security" description="Protect your money and your identity">
          <div className="divide-y divide-border">
            <Row
              icon={Lock}
              label="Transaction PIN"
              detail="Change the 4-digit PIN that authorises payments"
              action={
                <Button size="sm" variant="outline" onClick={() => setPinModal(true)}>
                  Change
                </Button>
              }
            />
            <Row
              icon={Fingerprint}
              label="Biometric unlock"
              detail={biometricEnabled ? 'Enabled on this device' : 'Use Face ID or fingerprint'}
              action={<Switch checked={biometricEnabled} onChange={setBiometric} label="Biometric unlock" />}
            />
            <Row
              icon={ShieldCheck}
              label="Two-factor authentication"
              detail={twoFactorEnabled ? 'OTP required on new devices' : 'Not recommended to disable'}
              action={<Switch checked={twoFactorEnabled} onChange={setTwoFactor} label="Two-factor authentication" />}
            />
            <Row
              icon={Monitor}
              label="Trusted devices"
              detail={`${devices.length || 3} devices with access`}
              action={
                <Button size="sm" variant="outline" onClick={openDevices}>
                  Manage
                </Button>
              }
            />
            <Row
              icon={Activity}
              label="Security activity log"
              detail="Sign-ins, control changes and exports"
              action={
                <Link to="/security">
                  <Button size="sm" variant="ghost">
                    View <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </Link>
              }
            />
          </div>
        </Section>

        {/* Notifications */}
        <Section icon={Bell} title="Notifications" description="Choose what you hear about, and how">
          <div className="space-y-1">
            <Switch
              checked={prefs.transactions}
              onChange={(v) => setPrefs((p) => ({ ...p, transactions: v }))}
              label="Transaction alerts"
              description="Every debit, credit and card authorisation"
            />
            <Switch
              checked={prefs.security}
              onChange={(v) => setPrefs((p) => ({ ...p, security: v }))}
              label="Security alerts"
              description="New sign-ins, PIN changes, frozen cards"
            />
            <Switch
              checked={prefs.promotions}
              onChange={(v) => setPrefs((p) => ({ ...p, promotions: v }))}
              label="Offers and promotions"
              description="Rates, rewards and referral bonuses"
            />
            <div className="mt-3 border-t border-border pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Channels</p>
              <div className="space-y-1">
                <Switch
                  checked={prefs.push}
                  onChange={requestPush}
                  label="Push notifications"
                  description={pushPermission === 'granted' ? 'Enabled' : pushPermission === 'denied' ? 'Blocked in browser settings' : 'Tap to enable'}
                />
                <Switch checked={prefs.sms} onChange={(v) => setPrefs((p) => ({ ...p, sms: v }))} label="SMS" description={maskPhone(user?.phone)} />
                <Switch checked={prefs.email} onChange={(v) => setPrefs((p) => ({ ...p, email: v }))} label="Email" description={maskEmail(user?.email)} />
                <Switch checked={prefs.whatsapp} onChange={(v) => setPrefs((p) => ({ ...p, whatsapp: v }))} label="WhatsApp" description="Monthly statements and alerts" />
              </div>
            </div>
          </div>
        </Section>

        {/* Linked accounts */}
        <Section icon={Wallet} title="Linked accounts" description={`${accounts.length} AUB accounts on this profile`}>
          <ul className="space-y-2">
            {accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl bg-secondary/40 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{a.name}</p>
                  <p className="num text-2xs text-muted-foreground">{maskAccount(a.number, 6)}</p>
                </div>
                <Badge tone={a.currency === 'GHS' ? 'navy' : 'info'}>{a.currency}</Badge>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-2xs text-muted-foreground">{cards.length} cards issued</p>
            <Link to="/cards">
              <Button size="sm" variant="ghost">
                <CreditCard className="h-3.5 w-3.5" aria-hidden /> Manage cards
              </Button>
            </Link>
          </div>
        </Section>

        {/* Statements */}
        <Section icon={Download} title="Statements & documents" description="Download or print official statements">
          <div className="divide-y divide-border">
            <Row
              icon={Download}
              label="Full account statement"
              detail="All accounts, full history, printable PDF"
              action={
                <Button size="sm" variant="outline" onClick={statement}>
                  Generate
                </Button>
              }
            />
            <Row
              icon={Landmark}
              label="Bank reference letter"
              detail="For visa, loan and tenancy applications"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toast.info('Reference letter', 'Your letter will be emailed within one business day.')}
                >
                  Request
                </Button>
              }
            />
            <Row
              icon={Download}
              label="Tax summary"
              detail="Interest earned and withholding tax, per year"
              action={
                <Button size="sm" variant="outline" onClick={statement}>
                  Download
                </Button>
              }
            />
          </div>
        </Section>

        {/* Appearance */}
        <Section icon={Globe} title="Appearance & accessibility" description="Make AUB work the way you do">
          <div className="space-y-1">
            <Switch checked={theme === 'dark'} onChange={toggleTheme} label="Dark mode" description="Easier on the eyes at night" />
            <Switch
              checked={useUiStore.getState().balanceHidden}
              onChange={(v) => useUiStore.getState().setBalanceHidden(v)}
              label="Hide balances by default"
              description="Useful in public or when screen-sharing"
            />
            <Switch
              checked={useUiStore.getState().reducedMotion}
              onChange={(v) => useUiStore.getState().setReducedMotion(v)}
              label="Reduce motion"
              description="Removes animations and count-ups"
            />
          </div>
        </Section>

        {/* Help */}
        <Section icon={HelpCircle} title="Help & support" description="We're here 24/7">
          <div className="divide-y divide-border">
            <Row
              icon={HelpCircle}
              label="Help centre"
              detail="Guides, FAQs and how-tos"
              action={
                <Button size="sm" variant="ghost" onClick={() => toast.info('Help centre', 'Opening the AUB knowledge base.')}>
                  Open <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              }
            />
            <Row
              icon={Phone}
              label="Call us"
              detail={APP.supportPhone}
              action={
                <Button size="sm" variant="outline" onClick={() => toast.info('Calling', `${APP.supportPhone} — average wait 42 seconds.`)}>
                  Call
                </Button>
              }
            />
            <Row
              icon={Mail}
              label="Email"
              detail={APP.supportEmail}
              action={
                <Button size="sm" variant="outline" onClick={() => toast.info('Email', `Write to ${APP.supportEmail}`)}>
                  Email
                </Button>
              }
            />
            <Row
              icon={Trash2}
              label="Close my account"
              detail="Settle balances and close all products"
              action={
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => toast.warning('Account closure', 'Visit any branch with your Ghana Card to close an account.')}>
                  Start
                </Button>
              }
            />
          </div>
        </Section>
      </div>

      <div className="mt-6 flex justify-center">
        <Button variant="outline" onClick={() => signOut()}>
          <LogOut className="h-4 w-4" aria-hidden /> Sign out of AUB
        </Button>
      </div>

      {/* ---------- Modals ---------- */}
      <Modal
        open={editModal}
        onClose={() => setEditModal(false)}
        title="Edit personal details"
        description="Changes to your legal name require a fresh Ghana Card upload."
        footer={
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => setEditModal(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Save changes
            </Button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Full name" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Occupation" value={form.occupation} onChange={(e) => setForm((f) => ({ ...f, occupation: e.target.value }))} />
          <Input label="Address" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} containerClassName="sm:col-span-2" />
        </div>
      </Modal>

      <Modal open={kycModal} onClose={() => setKycModal(false)} title="Upgrade your KYC tier" size="sm" footer={null}>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Moving from <span className="font-medium text-foreground">{tier.name}</span> to{' '}
            <span className="font-medium text-foreground">{nextTier?.name}</span> raises your single transaction limit to{' '}
            GHS {nextTier?.limit.toLocaleString()}.
          </p>
          <ul className="space-y-2">
            {(nextTier?.docs || '').split(' + ').map((doc) => (
              <li key={doc} className="flex items-center gap-2 rounded-xl border border-border p-3 text-xs">
                <ShieldCheck className="h-4 w-4 text-gold-500" aria-hidden />
                {doc}
              </li>
            ))}
          </ul>
          <Button className="w-full" onClick={upgrade} loading={saving} disabled={kycTier >= 3}>
            {kycTier >= 3 ? 'Already on the highest tier' : `Upgrade to ${nextTier?.name}`}
          </Button>
        </div>
      </Modal>

      <Modal open={pinModal} onClose={() => setPinModal(false)} title="Change transaction PIN" size="sm">
        <PinChangeFlow
          onComplete={async (pin) => {
            await setPin(pin)
            setPinModal(false)
            toast.success('PIN changed', 'Use your new PIN for all future payments.')
          }}
          onCancel={() => setPinModal(false)}
        />
      </Modal>

      <Modal open={devicesOpen} onClose={() => setDevicesOpen(false)} title="Trusted devices" description="Revoke access to any device you don't recognise.">
        <ul className="space-y-2">
          {(devices.length ? devices : []).map((device) => (
            <li key={device.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
              <Monitor className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">
                  {device.name}
                  {device.current ? <Badge tone="success" size="sm" className="ml-2">This device</Badge> : null}
                </p>
                <p className="truncate text-2xs text-muted-foreground">
                  {device.os} · {device.location} · active {relativeTime(device.lastActive)}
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
                      toast.success('Device revoked', `${device.name} can no longer access your account.`)
                    } catch (error) {
                      toast.error('Could not revoke', error.message)
                    }
                  }}
                >
                  Revoke
                </Button>
              ) : null}
            </li>
          ))}
          {!devices.length ? <p className="py-6 text-center text-xs text-muted-foreground">Loading devices…</p> : null}
        </ul>
      </Modal>
    </PageTransition>
  )
}

function Section({ icon: Icon, title, description, children }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="surface">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-gold-500" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </motion.section>
  )
}

function Row({ icon: Icon, label, detail, action }) {
  return (
    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="truncate text-2xs text-muted-foreground">{detail}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}
