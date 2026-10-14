import { useBankStore } from '../store/bankStore.js'
import { useAuthStore } from '../store/authStore.js'
import { useUserStore } from '../store/userStore.js'
import { useTxStore } from '../store/txStore.js'

/**
 * Capture customer-side changes in the shared local demo database, so staff can
 * review actual demo signups, transfers, applications and issued cards later.
 * No network synchronization is implied: storage is per browser origin.
 */
let started = false
export function startDemoSync() {
  if (started) return
  started = true
  const bank = () => useBankStore.getState()

  const tx = useTxStore.getState()
  bank().captureLedgers(tx.byUser)
  bank().captureCards(tx.cards)
  bank().captureAccounts(useUserStore.getState().accounts)

  useAuthStore.subscribe((state, previous) => {
    if (state.user && state.user !== previous.user) bank().captureCustomer(state.user)
  })
  useUserStore.subscribe((state, previous) => {
    if (state.accounts !== previous.accounts) bank().captureAccounts(state.accounts)
    if (state.securityEvents !== previous.securityEvents) bank().captureEvents(state.securityEvents)
  })
  useTxStore.subscribe((state, previous) => {
    if (state.byUser !== previous.byUser) bank().captureLedgers(state.byUser)
    if (state.cards !== previous.cards) bank().captureCards(state.cards)
  })
}
