import { useState } from 'react'
import { Modal } from '../../components/ui/Modal.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Input } from '../../components/ui/Input.jsx'

export const adminCard = 'min-w-0 rounded-2xl border border-border bg-card p-4 shadow-soft'

/** Adverse actions require an explicit reason and a second confirmation. */
export function ReasonDialog({ request, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  return (
    <Modal open onClose={busy ? undefined : onClose} title={request.title} description={request.description} size="sm">
      <p className="text-xs font-semibold">{request.target}</p>
      <Input className="mt-3" label="Decision reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} maxLength={500} placeholder="Explain the reason for this action" hint="Required. Saved with the staff action in local demo history." autoFocus />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button variant={request.tone || 'destructive'} size="sm" disabled={reason.trim().length < 5 || busy} loading={busy} onClick={() => onConfirm(reason.trim())}>
          {request.confirmLabel || 'Confirm decision'}
        </Button>
      </div>
    </Modal>
  )
}
