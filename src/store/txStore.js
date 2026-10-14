import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import {
  seedTransactions,
  seedBeneficiaries,
  seedLoans,
  seedMortgages,
  seedGoals,
  seedInvestments,
  seedNotifications,
} from '../services/mockData.js'
import { useUserStore } from './userStore.js'
import { useBankStore } from './bankStore.js'
import { effectiveCard } from '../lib/access.js'
import {
  sendTransfer,
  buyAirtime,
  payBill,
  requestMoney,
  addMoney,
  issueVirtualCard,
  toggleFreeze,
  updateCard,
  contributeToGoal,
  buyInvestment,
  updateNotification,
} from '../services/api.js'
import { ApiError } from '../services/api.js'

/**
 * Ledger, cards, beneficiaries, lending, goals, investments and notifications.
 *
 * Every mutation is OPTIMISTIC: the local ledger and the account balance are
 * updated immediately, the UI paints instantly, and the entry is rolled back if
 * the (mock) network rejects. See `commit()` / `rollback()`.
 */
export const useTxStore = create(
  persist(
    (set, get) => ({
      byUser: {}, // userId -> transaction[]
      beneficiaries: [],
      cards: [],
      loans: [],
      mortgages: [],
      goals: [],
      investments: [],
      notifications: [],
      hydratedUser: null,
      pendingQueue: [], // writes attempted while offline

      /* ---------------------------------------------------------------- */
      /*  Hydration                                                        */
      /* ---------------------------------------------------------------- */

      hydrate(userId) {
        if (!userId || get().hydratedUser === userId) return
        const existing = get().byUser[userId]
        const seeded = useBankStore.getState().ledgers[userId] || seedTransactions[userId] || []
        set({
          hydratedUser: userId,
          byUser: { ...get().byUser, [userId]: existing?.length ? existing : seeded },
          beneficiaries: get().beneficiaries.some((b) => b.userId === userId)
            ? get().beneficiaries
            : seedBeneficiaries.filter((b) => b.userId === userId),
          cards: useBankStore.getState().cards.filter((c) => c.userId === userId).map(effectiveCard),
          loans: get().loans.some((row) => row.userId === userId) ? get().loans : seedLoans.filter((l) => l.userId === userId),
          mortgages: get().mortgages.some((row) => row.userId === userId) ? get().mortgages : seedMortgages.filter((m) => m.userId === userId),
          goals: get().goals.some((row) => row.userId === userId) ? get().goals : seedGoals.filter((g) => g.userId === userId),
          investments: get().investments.some((row) => row.userId === userId) ? get().investments : seedInvestments.filter((i) => i.userId === userId),
          notifications: get().notifications.some((row) => row.userId === userId)
            ? get().notifications
            : seedNotifications.filter((n) => n.userId === userId),
        })
      },

      ledger: (userId) => get().byUser[userId] || [],

      /* ---------------------------------------------------------------- */
      /*  Optimistic core                                                  */
      /* ---------------------------------------------------------------- */

      pushEntry(userId, entry) {
        set((s) => ({ byUser: { ...s.byUser, [userId]: [entry, ...(s.byUser[userId] || [])] } }))
        useUserStore.getState().applyLedgerEntry(entry.accountId, entry.amount)
      },

      removeEntry(userId, entryId) {
        const entry = (get().byUser[userId] || []).find((t) => t.id === entryId)
        set((s) => ({ byUser: { ...s.byUser, [userId]: (s.byUser[userId] || []).filter((t) => t.id !== entryId) } }))
        if (entry) useUserStore.getState().revertLedgerEntry(entry.accountId, entry.amount)
      },

      patchEntry(userId, entryId, patch) {
        set((s) => ({
          byUser: { ...s.byUser, [userId]: (s.byUser[userId] || []).map((t) => (t.id === entryId ? { ...t, ...patch } : t)) },
        }))
      },

      /* ---------------------------------------------------------------- */
      /*  Money movement                                                   */
      /* ---------------------------------------------------------------- */

      async transfer({ userId, accountId, toAccount, amount, note, beneficiary, mode = 'bank', _pinVerified }) {
        const value = Math.abs(Number(amount))
        const entry = {
          id: `tx-local-${Date.now()}`,
          userId,
          accountId,
          category: 'transfer',
          merchant: beneficiary?.name ? `Transfer to ${beneficiary.name}` : 'Transfer',
          counterparty: beneficiary?.name || String(toAccount).slice(-8),
          amount: -value,
          fee: 0,
          currency: 'GHS',
          status: 'pending',
          createdAt: new Date().toISOString(),
          reference: `AUB${Date.now().toString().slice(-10)}`,
          channel: 'Mobile app',
          note: note || '',
          receiverName: beneficiary?.name || 'Beneficiary',
          receiverAccount: toAccount,
          senderName: 'You',
          balanceAfter: 0,
          _optimistic: true,
        }
        get().pushEntry(userId, entry)

        try {
          const receipt = await sendTransfer({ fromAccount: accountId, toAccount, amount: value, note, beneficiary, mode })
          get().patchEntry(userId, entry.id, { status: 'completed', reference: receipt.reference, _optimistic: false })
          await get().notify(userId, {
            category: 'transaction',
            title: 'Transfer sent',
            body: `GHS ${value.toFixed(2)} sent to ${entry.counterparty}.`,
          })
          return { ok: true, entry: { ...entry, status: 'completed', reference: receipt.reference } }
        } catch (error) {
          get().removeEntry(userId, entry.id)
          return { ok: false, error }
        }
      },

      async airtime({ userId, accountId, network, phone, amount }) {
        const value = Math.abs(Number(amount))
        const entry = {
          id: `tx-local-${Date.now()}`,
          userId,
          accountId,
          category: 'airtime',
          merchant: `${network} Airtime`,
          counterparty: `${network} ${phone}`,
          amount: -value,
          fee: 0,
          currency: 'GHS',
          status: 'pending',
          createdAt: new Date().toISOString(),
          reference: `AIR${Date.now().toString().slice(-10)}`,
          channel: 'Mobile app',
          balanceAfter: 0,
          _optimistic: true,
        }
        get().pushEntry(userId, entry)
        try {
          const receipt = await buyAirtime({ network, phone, amount: value, accountId })
          get().patchEntry(userId, entry.id, { status: 'completed', reference: receipt.reference, _optimistic: false })
          return { ok: true, entry: { ...entry, status: 'completed' } }
        } catch (error) {
          get().removeEntry(userId, entry.id)
          return { ok: false, error }
        }
      },

      async bill({ userId, accountId, billerId, billerName, reference, amount, token: _savedToken }) {
        const value = Math.abs(Number(amount))
        const entry = {
          id: `tx-local-${Date.now()}`,
          userId,
          accountId,
          category: 'bills',
          merchant: billerName,
          counterparty: billerName,
          amount: -value,
          fee: 0,
          currency: 'GHS',
          status: 'pending',
          createdAt: new Date().toISOString(),
          reference: `BIL${Date.now().toString().slice(-10)}`,
          channel: 'Mobile app',
          billerId,
          billerReference: reference,
          balanceAfter: 0,
          _optimistic: true,
        }
        get().pushEntry(userId, entry)
        try {
          const receipt = await payBill({ billerId, billerName, reference, amount: value, accountId })
          get().patchEntry(userId, entry.id, {
            status: 'completed',
            reference: receipt.reference,
            token: receipt.token,
            _optimistic: false,
          })
          return { ok: true, entry: { ...entry, status: 'completed', token: receipt.token } }
        } catch (error) {
          get().removeEntry(userId, entry.id)
          return { ok: false, error }
        }
      },

      async request({ userId, fromName, fromPhone, amount, note }) {
        try {
          const receipt = await requestMoney({ fromName, fromPhone, amount, note })
          await get().notify(userId, {
            category: 'transaction',
            title: 'Money requested',
            body: `You asked ${fromName} for GHS ${Number(amount).toFixed(2)}.`,
          })
          return { ok: true, receipt }
        } catch (error) {
          return { ok: false, error }
        }
      },

      async deposit({ userId, accountId, method, amount }) {
        const value = Math.abs(Number(amount))
        const entry = {
          id: `tx-local-${Date.now()}`,
          userId,
          accountId,
          category: 'income',
          merchant: 'Deposit',
          counterparty: method === 'card' ? 'Debit card top-up' : method === 'momo' ? 'Mobile money deposit' : 'Bank transfer deposit',
          amount: value,
          fee: 0,
          currency: 'GHS',
          status: 'pending',
          createdAt: new Date().toISOString(),
          reference: `DEP${Date.now().toString().slice(-10)}`,
          channel: 'Mobile app',
          balanceAfter: 0,
          _optimistic: true,
        }
        get().pushEntry(userId, entry)
        try {
          const receipt = await addMoney({ method, amount: value, accountId })
          get().patchEntry(userId, entry.id, {
            status: receipt.status,
            reference: receipt.reference,
            _optimistic: false,
          })
          return { ok: true, entry: { ...entry, status: receipt.status } }
        } catch (error) {
          get().removeEntry(userId, entry.id)
          return { ok: false, error }
        }
      },

      /* ---------------------------------------------------------------- */
      /*  Cards                                                            */
      /* ---------------------------------------------------------------- */

      async issueCard({ userId, profileId, partnerId, label, holder, network }) {
        const card = await issueVirtualCard({ profileId, partnerId, label, holder, network })
        set((s) => ({ cards: [card, ...s.cards] }))
        await get().notify(userId, {
          category: 'security',
          title: 'Virtual card issued',
          body: `${card.label} •••• ${card.last4} is ready to use.`,
          important: true,
        })
        return card
      },

      async freezeCard(cardId, frozen) {
        const previous = get().cards
        set((s) => ({ cards: s.cards.map((c) => (c.id === cardId ? { ...c, frozen, status: frozen ? 'frozen' : 'active' } : c)) }))
        try {
          await toggleFreeze(cardId, frozen)
          return { ok: true }
        } catch (error) {
          set({ cards: previous })
          return { ok: false, error }
        }
      },

      async updateCardDetails(cardId, patch) {
        const previous = get().cards
        set((s) => ({ cards: s.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)) }))
        try {
          await updateCard(cardId, patch)
          return { ok: true }
        } catch (error) {
          set({ cards: previous })
          return { ok: false, error }
        }
      },

      /* ---------------------------------------------------------------- */
      /*  Beneficiaries                                                    */
      /* ---------------------------------------------------------------- */

      addBeneficiary(beneficiary) {
        set((s) => ({ beneficiaries: [beneficiary, ...s.beneficiaries] }))
      },

      removeBeneficiary(id) {
        set((s) => ({ beneficiaries: s.beneficiaries.filter((b) => b.id !== id) }))
      },

      /* ---------------------------------------------------------------- */
      /*  Goals & investments                                              */
      /* ---------------------------------------------------------------- */

      async contribute(goalId, amount, userId, accountId) {
        const value = Number(amount)
        const previous = get().goals
        set((s) => ({ goals: s.goals.map((g) => (g.id === goalId ? { ...g, saved: Number((g.saved + value).toFixed(2)) } : g)) }))
        try {
          await contributeToGoal(goalId, value)
          const goal = get().goals.find((g) => g.id === goalId)
          get().pushEntry(userId, {
            id: `tx-local-${Date.now()}`,
            userId,
            accountId,
            category: 'transfer',
            merchant: `Savings goal — ${goal?.name || ''}`,
            counterparty: goal?.name || 'Savings goal',
            amount: -value,
            currency: 'GHS',
            status: 'completed',
            createdAt: new Date().toISOString(),
            reference: `GL${Date.now().toString().slice(-10)}`,
            channel: 'Mobile app',
            balanceAfter: 0,
          })
          return { ok: true }
        } catch (error) {
          set({ goals: previous })
          return { ok: false, error }
        }
      },

      async invest({ userId, accountId, productId, name, principal, rate, termDays }) {
        try {
          const investment = await buyInvestment({ productId, name, principal, rate, termDays, accountId })
          set((s) => ({ investments: [investment, ...s.investments] }))
          get().pushEntry(userId, {
            id: `tx-local-${Date.now()}`,
            userId,
            accountId,
            category: 'transfer',
            merchant: name,
            counterparty: name,
            amount: -Number(principal),
            currency: 'GHS',
            status: 'completed',
            createdAt: new Date().toISOString(),
            reference: investment.reference,
            channel: 'Mobile app',
            balanceAfter: 0,
          })
          return { ok: true, investment }
        } catch (error) {
          return { ok: false, error }
        }
      },

      /* ---------------------------------------------------------------- */
      /*  Notifications                                                    */
      /* ---------------------------------------------------------------- */

      async notify(userId, notification) {
        const entry = {
          id: `nt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId,
          read: false,
          important: false,
          createdAt: new Date().toISOString(),
          actionLabel: 'View',
          ...notification,
        }
        set((s) => ({ notifications: [entry, ...s.notifications] }))
        return entry
      },

      async markNotification(id, read) {
        set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read } : n)) }))
        try {
          await updateNotification(id, { read })
        } catch {
          /* non-critical */
        }
      },

      markAllRead() {
        set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) }))
      },

      dismissNotification(id) {
        set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) }))
      },

      unreadCount: () => get().notifications.filter((n) => !n.read).length,

      reset: () =>
        set({
          byUser: {},
          beneficiaries: [],
          cards: [],
          loans: [],
          mortgages: [],
          goals: [],
          investments: [],
          notifications: [],
          hydratedUser: null,
        }),
    }),
    {
      name: 'aub.tx',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        byUser: s.byUser,
        beneficiaries: s.beneficiaries,
        cards: s.cards,
        loans: s.loans,
        mortgages: s.mortgages,
        goals: s.goals,
        investments: s.investments,
        notifications: s.notifications,
      }),
    },
  ),
)

export { ApiError }
