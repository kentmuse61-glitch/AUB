import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { seedAccounts, seedDevices, seedSecurityEvents } from '../services/mockData.js'
import { fetchAccounts, fetchDevices, fetchSecurityEvents, fetchCreditScore, logSecurityEvent, revokeDevice } from '../services/api.js'

/**
 * Profile + account portfolio state.
 * Balances are the single source of truth for the UI; every money movement in
 * txStore goes through `applyLedgerEntry` so the ledger and balances can never
 * drift apart (integrity control).
 */
export const useUserStore = create(
  persist(
    (set, get) => ({
      accounts: [],
      accountsLoaded: false,
      activeAccountId: null,
      devices: [],
      securityEvents: [],
      credit: null,
      kycTier: 2,
      kycStatus: 'pending',

      /** TODO: real API — hydrate from GET /v1/accounts */
      async loadAccounts(userId, { force = false } = {}) {
        if (!userId) return []
        if (get().accountsLoaded && !force && get().accounts.every((a) => a.userId === userId)) return get().accounts
        try {
          const remote = await fetchAccounts(userId)
          const accounts = remote.length ? remote : seedAccounts.filter((a) => a.userId === userId)
          const activeAccountId = get().activeAccountId || accounts.find((a) => a.isPrimary)?.id || accounts[0]?.id || null
          set({ accounts, accountsLoaded: true, activeAccountId })
          return accounts
        } catch {
          const accounts = seedAccounts.filter((a) => a.userId === userId)
          set({ accounts, accountsLoaded: true, activeAccountId: accounts[0]?.id || null })
          return accounts
        }
      },

      setActiveAccount: (id) => set({ activeAccountId: id }),

      activeAccount: () => {
        const { accounts, activeAccountId } = get()
        return accounts.find((a) => a.id === activeAccountId) || accounts.find((a) => a.isPrimary) || accounts[0] || null
      },

      /**
       * Apply a signed ledger entry (positive = credit, negative = debit) and
       * recompute `available`. This is the only place balances may change.
       */
      applyLedgerEntry(accountId, delta) {
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === accountId
              ? {
                  ...a,
                  balance: Number((a.balance + delta).toFixed(2)),
                  available: Number((a.available + delta).toFixed(2)),
                }
              : a,
          ),
        }))
      },

      /** Reverse a previously applied entry — used when an optimistic write fails. */
      revertLedgerEntry(accountId, delta) {
        get().applyLedgerEntry(accountId, -delta)
      },

      addAccount(account) {
        set((s) => ({ accounts: [...s.accounts, account], accountsLoaded: true }))
      },

      async loadDevices(userId) {
        try {
          const devices = await fetchDevices(userId)
          set({ devices: devices.length ? devices : seedDevices.filter((d) => d.userId === userId) })
        } catch {
          set({ devices: seedDevices.filter((d) => d.userId === userId) })
        }
        return get().devices
      },

      async removeDevice(deviceId, userId) {
        const previous = get().devices
        set((s) => ({ devices: s.devices.filter((d) => d.id !== deviceId) }))
        try {
          await revokeDevice(deviceId)
          await get().recordEvent(userId, { type: 'device', label: 'Device access revoked', result: 'success' })
        } catch {
          set({ devices: previous })
          throw new Error('Could not revoke that device. Try again.')
        }
      },

      async loadSecurityEvents(userId) {
        try {
          const events = await fetchSecurityEvents(userId)
          set({ securityEvents: events.length ? events : seedSecurityEvents.filter((e) => e.userId === userId) })
        } catch {
          set({ securityEvents: seedSecurityEvents.filter((e) => e.userId === userId) })
        }
        return get().securityEvents
      },

      async recordEvent(userId, event) {
        const at = new Date().toISOString()
        const optimistic = { id: `se-tmp-${Date.now()}`, userId, at, device: 'This device', ip: '—', ...event }
        set((s) => ({ securityEvents: [optimistic, ...s.securityEvents] }))
        try {
          const saved = await logSecurityEvent(userId, event)
          set((s) => ({ securityEvents: s.securityEvents.map((e) => (e.id === optimistic.id ? { ...optimistic, ...saved } : e)) }))
          return saved
        } catch {
          return optimistic
        }
      },

      async loadCreditScore(userId) {
        try {
          const credit = await fetchCreditScore(userId)
          set({ credit })
          return credit
        } catch {
          return null
        }
      },

      setKyc: (kycTier, kycStatus = 'verified') => set({ kycTier, kycStatus }),

      /** Total across every GHS account. */
      totalBalanceGHS: () =>
        Number(
          get()
            .accounts.filter((a) => a.currency === 'GHS')
            .reduce((sum, a) => sum + a.balance, 0)
            .toFixed(2),
        ),

      reset: () =>
        set({
          accounts: [],
          accountsLoaded: false,
          activeAccountId: null,
          devices: [],
          securityEvents: [],
          credit: null,
        }),
    }),
    {
      name: 'aub.user',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        accounts: s.accounts,
        activeAccountId: s.activeAccountId,
        kycTier: s.kycTier,
        kycStatus: s.kycStatus,
      }),
    },
  ),
)
