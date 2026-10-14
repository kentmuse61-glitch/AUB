import { useState } from 'react'
import { Megaphone, Save, Wrench, ShieldCheck } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { Button } from '../../components/ui/Button.jsx'
import { Input } from '../../components/ui/Input.jsx'
import { Switch } from '../../components/ui/primitives.jsx'
import { adminCard } from './AdminShared.jsx'

export default function AdminSettings() {
  const { data, execute, busy } = useAdminData()
  const [draft, setDraft] = useState(data.settings)
  const [error, setError] = useState('')
  const setField = (field, value) => setDraft((d) => ({ ...d, [field]: value }))
  const save = async (e) => {
    e.preventDefault()
    setError('')
    const result = await execute('settings.saved', draft)
    if (!result.ok) setError(result.error.message)
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <h2 className="sr-only">System settings</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={adminCard} aria-label="Customer announcement">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Megaphone className="h-4 w-4 text-gold-500" aria-hidden /> Customer announcement</h3>
          <p className="mt-1 text-2xs text-muted-foreground">Shown on authenticated pages in this browser. Clear the text to remove the banner.</p>
          <Input label="Announcement text" value={draft.announcement} onChange={(e) => setField('announcement', e.target.value)} maxLength={240} placeholder="Planned maintenance Sunday, 02:00–04:00 GMT" containerClassName="mt-4" />
          <div className="mt-5 border-t border-border pt-4"><Switch label="Maintenance mode" description="Pause customer financial demo operations. Staff access remains available so you can end maintenance." checked={draft.maintenance} onChange={(value) => setField('maintenance', value)} /></div>
        </section>
        <section className={adminCard} aria-label="Session policy">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Wrench className="h-4 w-4 text-gold-500" aria-hidden /> Session policy</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Input label="Idle lock (minutes)" type="number" min={1} max={15} step={1} required value={draft.idleMinutes} onChange={(e) => setField('idleMinutes', e.target.value)} hint="1–15. Applied to the idle watchdog." />
            <Input label="OTP expiry (seconds)" type="number" min={60} max={300} step={1} required value={draft.otpSeconds} onChange={(e) => setField('otpSeconds', e.target.value)} hint="60–300. Applied to new demo codes." />
            <Input label="OTP resend delay (seconds)" type="number" min={30} max={120} step={1} required value={draft.resendSeconds} onChange={(e) => setField('resendSeconds', e.target.value)} hint="30–120. Used by the resend countdown." />
          </div>
        </section>
      </div>
      <div className={adminCard}><h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-gold-500" aria-hidden /> Access and data scope</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Customer signup always creates a customer role. The seeded <strong className="text-foreground">admin@aub.gh</strong> profile is the staff demonstration. All demo profiles use a public PIN and simulated OTP. Roles, settings and audit history are stored locally and are not secure against browser tampering. Before private staff use, add server-side authentication, staff MFA, a shared database and immutable audit storage.</p><p className="mt-2 text-2xs text-muted-foreground">Fee policy: GHS 0 simulated transfers. No real pricing or payment rail is connected.</p></div>
      {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={busy} loading={busy}><Save className="h-4 w-4" aria-hidden /> Save policy</Button><p className="text-2xs text-muted-foreground">Validated and recorded with before/after values.</p></div>
    </form>
  )
}
