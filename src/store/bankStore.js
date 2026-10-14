import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import {
  seedUsers, seedAccounts, seedTransactions, seedCards,
  seedCreditApplications, seedSecurityEvents,
} from '../services/mockData.js'

/**
 * Shared demonstration database for customer and staff journeys on THIS browser.
 * TODO: replace with real API — localStorage is not a banking database, a secrets
 * vault or an authorization boundary. Never put real customer data in this demo.
 */
const mergeById = (base, updates) => {
  const map = new Map(base.map((row) => [row.id, row]))
  for (const row of updates) map.set(row.id, { ...map.get(row.id), ...row })
  return [...map.values()]
}
const different = (a, b) => JSON.stringify(a) !== JSON.stringify(b)
const safeCustomer = (user) => {
  const { pin, pinHash, pinSalt, password, accessToken, refreshToken, ...profile } = user
  void pin; void pinHash; void pinSalt; void password; void accessToken; void refreshToken
  return { ...profile, role: user.id === 'u-admin' ? 'admin' : 'customer' }
}

export const useBankStore = create(
  persist(
    (set, get) => ({
      revision: 0,
      customers: seedUsers.map(safeCustomer),
      accounts: seedAccounts,
      ledgers: seedTransactions,
      cards: seedCards,
      applications: seedCreditApplications,
      securityEvents: seedSecurityEvents,
      credentials: {}, // demo-only salted hashes for newly registered identities

      captureCustomer(user) {
        if (!user?.id) return
        const customers = mergeById(get().customers, [safeCustomer(user)])
        if (different(customers, get().customers)) set((s) => ({ customers, revision: s.revision + 1 }))
      },
      captureAccounts(rows) {
        if (!rows.length) return
        const accounts = mergeById(get().accounts, rows)
        if (different(accounts, get().accounts)) set((s) => ({ accounts, revision: s.revision + 1 }))
      },
      captureLedgers(byUser) {
        if (!Object.keys(byUser).length) return
        const ledgers = { ...get().ledgers, ...byUser }
        if (different(ledgers, get().ledgers)) set((s) => ({ ledgers, revision: s.revision + 1 }))
      },
      captureCards(rows) {
        if (!rows.length) return
        const cards = mergeById(get().cards, rows)
        if (different(cards, get().cards)) set((s) => ({ cards, revision: s.revision + 1 }))
      },
      captureEvents(rows) {
        if (!rows.length) return
        const securityEvents = mergeById(get().securityEvents, rows).slice(-500)
        if (different(securityEvents, get().securityEvents)) set((s) => ({ securityEvents, revision: s.revision + 1 }))
      },
      registerCustomer(user, accounts, credential) {
        set((s) => ({
          customers: mergeById(s.customers, [safeCustomer(user)]),
          accounts: mergeById(s.accounts, accounts),
          ledgers: { ...s.ledgers, [user.id]: [] },
          credentials: { ...s.credentials, [user.id]: credential },
          revision: s.revision + 1,
        }))
      },
      addApplication(application) {
        set((s) => ({ applications: mergeById(s.applications, [application]), revision: s.revision + 1 }))
      },
    }),
    {
      name: 'aub.bank',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      merge: (saved, current) => ({
        ...current,
        ...saved,
        customers: mergeById(current.customers, saved?.customers || []).map(safeCustomer),
        accounts: mergeById(current.accounts, saved?.accounts || []),
        cards: mergeById(current.cards, saved?.cards || []),
        applications: mergeById(current.applications, saved?.applications || []),
        ledgers: { ...current.ledgers, ...saved?.ledgers },
      }),
    },
  ),
)
